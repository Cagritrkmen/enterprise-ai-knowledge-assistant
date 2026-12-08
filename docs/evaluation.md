# Evaluation

All numbers on this page were measured on 2026-12-08 with
`python -m scripts.evaluate_retrieval` and can be reproduced with that command.

## Retrieval

**Setup**

- Corpus: the three synthetic documents in `sample_docs/` (8 to 34 chunks, depending on
  chunk size).
- Questions: 23 labelled questions in `backend/eval/retrieval_questions.json`, 17 in English
  and 6 in Turkish. The documents are in English, so the Turkish questions test
  cross-language retrieval.
- A result is correct when it comes from the expected file and contains the expected text.
- Embedding model: `intfloat/multilingual-e5-small` on CPU. Search: Qdrant in-memory mode,
  cosine similarity, top 5.

**Metrics**

- hit@k: share of questions whose correct chunk is among the first k results.
- MRR: mean of 1 / rank of the correct chunk (0 when it is not retrieved).

**Results with the sentence-based chunker (current)**

| Chunk size / overlap | Chunks | hit@1 | hit@3 | hit@5 | MRR |
|---|---|---|---|---|---|
| 800 / 120 | 8 | 15/23 (65%) | 22/23 (96%) | 23/23 (100%) | 0.786 |
| **400 / 60 (default)** | 16 | 20/23 (87%) | 22/23 (96%) | 23/23 (100%) | 0.924 |
| 200 / 40 | 34 | 19/23 (83%) | 23/23 (100%) | 23/23 (100%) | 0.913 |

By language at the default setting:

| Language | Questions | hit@1 | hit@3 | MRR |
|---|---|---|---|---|
| English | 17 | 16/17 (94%) | 17/17 (100%) | 0.971 |
| Turkish | 6 | 4/6 (67%) | 5/6 (83%) | 0.792 |

**Effect of the chunking change**

The first chunker cut text at a character window and started the next chunk a fixed number
of characters back, which could begin a chunk in the middle of a sentence. The current one
packs whole sentences and repeats whole sentences as overlap. This comparison was measured
on the first 20 questions, before the set grew to 23.

| Chunker | Setting | hit@1 | hit@5 | MRR |
|---|---|---|---|---|
| Character window | 400 / 60 | 16/20 (80%) | 19/20 (95%) | 0.875 |
| Sentence-based | 400 / 60 | 17/20 (85%) | 20/20 (100%) | 0.912 |
| Character window | 800 / 120 | 14/20 (70%) | 19/20 (95%) | 0.808 |
| Sentence-based | 800 / 120 | 12/20 (60%) | 20/20 (100%) | 0.754 |

The change helped at the chosen size and hurt hit@1 at 800 characters.

**Latency**

Embedding the question plus search took a median of 24 ms (maximum 30 ms) at the default
setting. Through the HTTP API against Qdrant in Docker, three sample searches took 40 to
44 ms each. Loading the model after start-up takes about 20 seconds, once.

## What these numbers do and do not show

- The set is small: one question is about 4 percentage points, and the Turkish subset has
  only six questions. Differences of one or two questions are not statistically meaningful.
- The corpus has at most 34 chunks, so hit@5 is easy to reach. It says little about
  behaviour on thousands of chunks.
- The questions were written by the same person who wrote the documents, which favours
  matching vocabulary.
- Cross-language retrieval is clearly weaker than same-language retrieval.
- Similarity scores do not separate answerable from unanswerable questions. In a live check,
  an unanswerable question ("What is the vesting schedule for stock options?") had a top
  score of 0.776, higher than the top score of an answerable Turkish question (0.753). A
  score threshold alone cannot decide when to abstain.

## Not evaluated yet

Answer quality, citation validity, abstention on unanswerable questions and prompt-injection
resistance depend on the generation step, which is not built.
