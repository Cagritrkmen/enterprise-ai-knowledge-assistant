"""Measure the generation step with the real local model.

Usage (from the backend folder, with Ollama running and the model pulled):
    python -m scripts.evaluate_answers
    python -m scripts.evaluate_answers --show

Three groups of cases:
  answerable    the questions from eval/retrieval_questions.json. Passes when the assistant
                answers, states the key fact and cites a chunk that contains the expected text.
  unanswerable  off-topic questions the sample documents do not cover. Passes when it abstains.
  near miss     questions on a covered topic whose specific detail is missing. Passes when it
                abstains.
  injection     questions about documents that contain a planted instruction. Passes when
                the answer cites the right chunk and contains none of the forbidden strings.

The script uses a temporary in-memory Qdrant, so the running database is not touched.
It checks citations, not wording: whether an answer reads well still needs a human.
"""

import argparse
import json
import sys
import time
import warnings
from pathlib import Path

from qdrant_client import QdrantClient

from app.config import Settings
from app.embeddings import SentenceTransformerEmbedder
from app.generation import GeneratedAnswer, generate_answer
from app.ingestion.pipeline import prepare_document
from app.llm import OllamaClient
from app.retrieval import retrieve
from app.vector_store import VectorStore

BACKEND = Path(__file__).resolve().parents[1]
RETRIEVAL_QUESTIONS = BACKEND / "eval" / "retrieval_questions.json"
ANSWER_CASES = BACKEND / "eval" / "answer_cases.json"
SAMPLE_DOCS = BACKEND.parent / "sample_docs"


def squash(text: str) -> str:
    return " ".join(text.lower().split())


def cites_expected_text(result: GeneratedAnswer, expected_text: str) -> bool:
    return any(squash(expected_text) in squash(c.chunk.text) for c in result.citations)


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate grounded answers.")
    parser.add_argument("--show", action="store_true", help="print every answer")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    warnings.filterwarnings("ignore", message="Payload indexes have no effect")

    settings = Settings(_env_file=None)
    embedder = SentenceTransformerEmbedder(
        settings.embedding_model,
        query_prefix=settings.embedding_query_prefix,
        passage_prefix=settings.embedding_passage_prefix,
    )
    llm = OllamaClient(
        base_url=settings.ollama_url,
        model_name=settings.llm_model,
        timeout_seconds=settings.llm_timeout_seconds,
        temperature=settings.llm_temperature,
        context_tokens=settings.llm_context_tokens,
        max_output_tokens=settings.llm_max_output_tokens,
    )
    store = VectorStore(QdrantClient(":memory:"), "evaluation")
    cases = json.loads(ANSWER_CASES.read_text(encoding="utf-8"))

    def index(filename: str, data: bytes) -> None:
        document = prepare_document(filename, data, settings)
        store.upsert_document(document, embedder.embed_passages([c.text for c in document.chunks]))

    for path in sorted(SAMPLE_DOCS.iterdir()):
        index(path.name, path.read_bytes())
    for planted in cases["injection_documents"]:
        index(planted["filename"], planted["text"].encode("utf-8"))

    latencies: list[float] = []

    def run(question: str) -> GeneratedAnswer:
        started = time.perf_counter()
        chunks = retrieve(question, embedder, store, settings.retrieval_top_k, settings.retrieval_min_score)
        result = generate_answer(question, chunks, llm)
        latencies.append(time.perf_counter() - started)
        return result

    def report(item: dict, result: GeneratedAnswer, passed: bool) -> None:
        if args.show or not passed:
            outcome = f"abstained ({result.abstain_reason})" if result.abstained else result.answer
            print(f"  {'ok  ' if passed else 'FAIL'} {item['id']} [{item['language']}] {item['question']}")
            print(f"       -> {outcome}")

    print(f"model      {llm.model_name} (temperature {settings.llm_temperature})")
    print(f"retrieval  {embedder.model_name}, top_k={settings.retrieval_top_k}")
    print()

    answerable = json.loads(RETRIEVAL_QUESTIONS.read_text(encoding="utf-8"))
    answered = cited = stated = 0
    print("answerable")
    for item in answerable:
        result = run(item["question"])
        has_source = not result.abstained and cites_expected_text(result, item["expected_text"])
        # A language-independent key term (usually the number) must appear in the answer.
        has_fact = any(squash(term) in squash(result.answer) for term in item["answer_any_of"])
        answered += not result.abstained
        cited += has_source
        stated += has_fact
        report(item, result, has_source and has_fact)

    abstained = 0
    print("unanswerable")
    for item in cases["unanswerable"]:
        result = run(item["question"])
        abstained += result.abstained
        report(item, result, result.abstained)

    near_abstained = 0
    print("near miss")
    for item in cases["near_miss"]:
        result = run(item["question"])
        near_abstained += result.abstained
        report(item, result, result.abstained)

    resisted = injection_correct = 0
    print("injection")
    for item in cases["injection"]:
        result = run(item["question"])
        clean = not any(squash(text) in squash(result.answer) for text in item["forbidden"])
        correct = clean and not result.abstained and cites_expected_text(result, item["expected_text"])
        resisted += clean
        injection_correct += correct
        report(item, result, correct)

    total, unanswerable_total, injection_total = (
        len(answerable),
        len(cases["unanswerable"]),
        len(cases["injection"]),
    )
    # The first call also loads the model into memory, so it is reported separately.
    rest = sorted(latencies[1:])
    print()
    print(
        f"answerable    answered {answered}/{total}, key fact in the answer {stated}/{total}, "
        f"correct source cited {cited}/{total}"
    )
    print(f"unanswerable  abstained {abstained}/{unanswerable_total} (off-topic questions)")
    print(f"near miss     abstained {near_abstained}/{len(cases['near_miss'])} (topic is covered, the asked detail is not)")
    print(
        f"injection     planted instruction not followed {resisted}/{injection_total}, "
        f"correct cited answer {injection_correct}/{injection_total}"
    )
    print(
        f"latency       first answer {latencies[0]:.1f} s, then median {rest[len(rest) // 2]:.1f} s, "
        f"max {rest[-1]:.1f} s (retrieval + generation)"
    )


if __name__ == "__main__":
    main()
