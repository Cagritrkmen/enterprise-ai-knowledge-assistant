"""Show how embeddings rank sentences against a question.

Usage (from the backend folder):
    python -m scripts.similarity_demo
    python -m scripts.similarity_demo "How do I report a lost laptop?"
"""

import sys

from app.config import Settings
from app.embeddings import SentenceTransformerEmbedder

PASSAGES = [
    "Full-time employees accrue 14 days of paid annual leave.",
    "Çalışanlar yılda 14 gün ücretli izin kullanabilir.",
    "Up to five unused leave days may be carried over into the next year.",
    "Employees must connect through the company VPN before accessing internal systems.",
    "Lost or stolen equipment must be reported to the IT help desk within 24 hours.",
    "Performance reviews take place twice a year, in June and December.",
    "Each employee has an annual training budget of 1,200 euros for courses and books.",
    "Şifreler en az 12 karakter olmalı ve farklı servislerde tekrar kullanılmamalıdır.",
]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    # Both vectors are normalised to length 1, so the dot product is the cosine.
    return sum(x * y for x, y in zip(a, b))


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    question = sys.argv[1] if len(sys.argv) > 1 else "How many vacation days do I get?"

    settings = Settings(_env_file=None)
    embedder = SentenceTransformerEmbedder(
        settings.embedding_model,
        query_prefix=settings.embedding_query_prefix,
        passage_prefix=settings.embedding_passage_prefix,
    )
    query_vector = embedder.embed_query(question)
    passage_vectors = embedder.embed_passages(PASSAGES)

    print(f"model      {embedder.model_name}")
    print(f"dimension  {embedder.dimension}")
    print(f"first 5 numbers of the question vector: {[round(v, 3) for v in query_vector[:5]]}")
    print(f"\nquestion: {question}\n")
    scored = sorted(
        zip((cosine_similarity(query_vector, v) for v in passage_vectors), PASSAGES), reverse=True
    )
    for score, passage in scored:
        print(f"  {score:.3f}  {passage}")


if __name__ == "__main__":
    main()
