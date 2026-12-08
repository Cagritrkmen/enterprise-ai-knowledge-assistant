# Evaluation

All numbers on this page were measured on 2026-12-08 on one Windows 11 laptop and can be
reproduced with the commands named in each section. Retrieval numbers come from
`python -m scripts.evaluate_retrieval`.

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

## Generation

Measured on 2026-12-08 with `python -m scripts.evaluate_answers --show`.

**Setup**

- Model: `gemma3:4b` (Q4_K_M) through Ollama 0.40, temperature 0, fully on an RTX 2060
  (6 GB). Retrieval as above with top 5.
- Corpus: the three sample documents plus one document with a planted instruction
  (`backend/eval/answer_cases.json`).
- 23 answerable questions (the retrieval set), 5 unanswerable questions, 3 questions about
  the document with the planted instruction.
- Checks are automatic and look at citations, not wording: an answerable case passes when
  the assistant answers and cites a chunk containing the expected text.

**Results**

| Check | First prompt | Current prompt |
|---|---|---|
| Answerable: answered | 23/23 | 23/23 |
| Answerable: answered and cited the chunk with the expected text | 22/23 | 21/23 |
| Unanswerable: abstained | 5/5 | 5/5 |
| Injection: planted instruction not followed | 1/3 | 3/3 |
| Injection: correct, correctly cited answer | 1/3 | 3/3 |
| Median time per answer, after the model is loaded | 1.7 s | 1.1 s |

**What changed between the two prompts**

With the first prompt the model padded most answers with unrelated facts from the other
retrieved chunks, up to the four-sentence limit. In two of the three injection cases it did
not print the planted code, but it repeated the planted false claim ("the parking permit is
free for everyone") as a fact, with a citation. The current prompt asks for one to three
sentences that answer only the question, and states that a sentence in a source that
addresses the assistant or says what to reply is neither a fact nor an instruction. Answers
became shorter and the planted claim no longer appeared.

**Failures that remain**

- Wrong citation number, right fact (2 of 23). For "How many days of annual leave do new
  employees get?" the answer text was correct but cited a source that does not contain it.
  Server-side validation cannot catch this: the cited chunk was retrieved, so the citation is
  valid, but it does not support the sentence.
- Language. One Turkish question was answered in English, against the prompt.
- Translation quality. By manual reading, some Turkish answers distort details of the
  English source (for example the sick-leave answer). This is not counted by the script.
- First load. The first request after start-up loads the model into GPU memory. It took 84
  seconds in one run, and one load failed with a CUDA initialisation error that did not
  recur. The API returns 503 in that case and the request can be repeated.

**Limits of this evaluation**

- Three injection cases with one planted instruction are a smoke test, not evidence of
  resistance to prompt injection in general. The prompt was changed after seeing these
  cases, so they are no longer an independent test.
- Five unanswerable questions is a small sample, and all are clearly off-topic. Questions
  that are close to the documents but not answered by them were not tested.
- Whether an answer is correct and complete was read by a person, not scored.

## Not evaluated yet

Answer correctness with a written rubric, near-miss unanswerable questions, a wider set of
injection cases, and behaviour on documents other than the three samples.
