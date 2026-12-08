from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

from app.dependencies import get_vector_store
from app.vector_store import VectorStore
from tests.fakes import FakeLLM

LEAVE = b"Annual leave: employees receive fourteen days of paid annual leave each year."
VPN = b"Remote work: employees must connect through the company VPN on public networks."
QUESTION = "How many days of paid annual leave do employees receive?"


def index_documents(client: TestClient) -> None:
    client.post("/documents", files={"file": ("leave.txt", LEAVE)})
    client.post("/documents", files={"file": ("vpn.txt", VPN)})


def ask(client: TestClient, question: str, **extra: object):
    return client.post("/ask", json={"question": question, **extra})


def test_answer_comes_back_with_verified_citation(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.answer_with("Employees receive fourteen days of paid annual leave [1].")

    response = ask(client, QUESTION)

    assert response.status_code == 200
    body = response.json()
    assert body["abstained"] is False
    assert body["abstain_reason"] is None
    assert body["answer"] == "Employees receive fourteen days of paid annual leave [1]."
    assert body["model"] == "fake-llm"
    assert body["retrieved_count"] == 2
    [citation] = body["citations"]
    assert citation["marker"] == 1
    assert citation["filename"] == "leave.txt"
    assert "fourteen days" in citation["text"]
    assert len(citation["chunk_id"]) == 36


def test_cited_chunk_is_one_that_search_returns(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.answer_with("Fourteen days [1].")

    cited = ask(client, QUESTION).json()["citations"][0]["chunk_id"]
    retrieved = client.post("/search", json={"question": QUESTION}).json()["results"]

    assert cited == retrieved[0]["chunk_id"]


def test_model_receives_the_retrieved_text_and_the_question(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)

    ask(client, QUESTION)

    _, user_prompt = llm.calls[0]
    assert "fourteen days of paid annual leave" in user_prompt
    assert f"Question: {QUESTION}" in user_prompt


def test_empty_index_abstains_without_calling_the_model(client: TestClient, llm: FakeLLM) -> None:
    llm.answer_with("Invented answer [1].")

    body = ask(client, QUESTION).json()

    assert body["abstained"] is True
    assert body["abstain_reason"] == "no_sources"
    assert body["answer"] == ""
    assert body["citations"] == []
    assert llm.calls == []


def test_model_declining_is_reported_as_abstention(client: TestClient) -> None:
    index_documents(client)

    body = ask(client, "What is the vesting schedule for stock options?").json()

    assert body["abstained"] is True
    assert body["abstain_reason"] == "model_declined"


def test_invented_citation_is_dropped_and_answer_withheld(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.answer_with("Stock options vest over four years [9].")

    body = ask(client, "What is the vesting schedule for stock options?").json()

    assert body["abstained"] is True
    assert body["abstain_reason"] == "no_valid_citations"
    assert body["answer"] == ""


def test_top_k_limits_the_sources_sent_to_the_model(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.answer_with("Fourteen days [1]. Also see [2].")

    body = ask(client, QUESTION, top_k=1).json()

    assert body["retrieved_count"] == 1
    assert body["answer"] == "Fourteen days [1]. Also see."
    assert [c["marker"] for c in body["citations"]] == [1]


def test_blank_question_is_rejected(client: TestClient, llm: FakeLLM) -> None:
    assert ask(client, "   ").status_code == 422
    assert llm.calls == []


def test_unreachable_model_returns_503_without_internal_details(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.unavailable = True

    response = ask(client, QUESTION)

    assert response.status_code == 503
    assert response.json()["detail"] == "The language model is not reachable."


def test_malformed_model_output_returns_502(client: TestClient, llm: FakeLLM) -> None:
    index_documents(client)
    llm.reply = "Sure! Here is your answer."

    assert ask(client, QUESTION).status_code == 502


def test_unreachable_vector_database_returns_503(client: TestClient) -> None:
    unreachable = VectorStore(QdrantClient(url="http://127.0.0.1:1", timeout=1), "test_chunks")
    client.app.dependency_overrides[get_vector_store] = lambda: unreachable

    assert ask(client, QUESTION).status_code == 503
