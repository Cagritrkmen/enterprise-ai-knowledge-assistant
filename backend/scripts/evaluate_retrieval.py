"""Measure retrieval quality on the labelled questions in eval/retrieval_questions.json.

Usage (from the backend folder):
    python -m scripts.evaluate_retrieval
    python -m scripts.evaluate_retrieval --chunk-size 400 --overlap 60

The script indexes sample_docs/ into a temporary in-memory Qdrant with the real embedding
model, so it does not touch the running database and gives the same result on every run.
A result counts as correct when it comes from the expected file and contains the expected text.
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
from app.ingestion.pipeline import prepare_document
from app.retrieval import retrieve
from app.vector_store import RetrievedChunk, VectorStore

BACKEND = Path(__file__).resolve().parents[1]
QUESTIONS = BACKEND / "eval" / "retrieval_questions.json"
SAMPLE_DOCS = BACKEND.parent / "sample_docs"
TOP_K = 5


def squash(text: str) -> str:
    """Ignore case and line wrapping when looking for the expected text."""
    return " ".join(text.lower().split())


def rank_of_correct_chunk(results: list[RetrievedChunk], item: dict) -> int | None:
    """1-based position of the first correct result, or None if it was not retrieved."""
    for position, chunk in enumerate(results, start=1):
        if chunk.filename == item["expected_file"] and squash(item["expected_text"]) in squash(chunk.text):
            return position
    return None


def summarise(label: str, ranks: list[int | None]) -> None:
    total = len(ranks)
    hit = lambda k: sum(1 for rank in ranks if rank is not None and rank <= k)  # noqa: E731
    mrr = sum(1 / rank for rank in ranks if rank is not None) / total
    print(
        f"{label:<9} n={total:<3} hit@1={hit(1)}/{total} ({hit(1) / total:.0%})  "
        f"hit@3={hit(3)}/{total} ({hit(3) / total:.0%})  "
        f"hit@5={hit(5)}/{total} ({hit(5) / total:.0%})  MRR={mrr:.3f}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate retrieval quality.")
    parser.add_argument("--chunk-size", type=int, default=Settings.model_fields["chunk_size"].default)
    parser.add_argument("--overlap", type=int, default=Settings.model_fields["chunk_overlap"].default)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    # In-memory Qdrant ignores payload indexes and says so on every run.
    warnings.filterwarnings("ignore", message="Payload indexes have no effect")

    settings = Settings(_env_file=None, chunk_size=args.chunk_size, chunk_overlap=args.overlap)
    embedder = SentenceTransformerEmbedder(
        settings.embedding_model,
        query_prefix=settings.embedding_query_prefix,
        passage_prefix=settings.embedding_passage_prefix,
    )
    store = VectorStore(QdrantClient(":memory:"), "evaluation")

    chunk_total = 0
    for path in sorted(SAMPLE_DOCS.iterdir()):
        document = prepare_document(path.name, path.read_bytes(), settings)
        store.upsert_document(document, embedder.embed_passages([c.text for c in document.chunks]))
        chunk_total += len(document.chunks)

    items = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    ranks: list[int | None] = []
    latencies: list[float] = []
    for item in items:
        started = time.perf_counter()
        results = retrieve(item["question"], embedder, store, top_k=TOP_K, min_score=0.0)
        latencies.append((time.perf_counter() - started) * 1000)
        ranks.append(rank_of_correct_chunk(results, item))

    print(f"model      {embedder.model_name}")
    print(f"chunking   size={args.chunk_size} overlap={args.overlap} -> {chunk_total} chunks")
    print(f"questions  {len(items)}  (top_k={TOP_K})")
    print()
    summarise("all", ranks)
    for language in sorted({item["language"] for item in items}):
        summarise(language, [r for r, item in zip(ranks, items) if item["language"] == language])

    # The first query includes one-off warm-up cost, so it is reported separately.
    rest = sorted(latencies[1:])
    print()
    print(
        f"latency    first query {latencies[0]:.0f} ms, then median {rest[len(rest) // 2]:.0f} ms, "
        f"max {rest[-1]:.0f} ms (embedding + search, CPU, in-memory Qdrant)"
    )

    misses = [(item, rank) for item, rank in zip(items, ranks) if rank != 1]
    if misses:
        print()
        print("not ranked first:")
        for item, rank in misses:
            position = f"rank {rank}" if rank else f"not in top {TOP_K}"
            print(f"  {item['id']} [{item['language']}] {position}: {item['question']}")


if __name__ == "__main__":
    main()
