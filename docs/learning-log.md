# Learning log

## Milestone 1: scaffold, health endpoint, mock UI (2026-12-08)

### Concepts covered
- Python virtual environments (`venv`) and pinned `requirements.txt`, compared to `node_modules` and `package.json`
- FastAPI routing, `APIRouter`, response models and automatic OpenAPI docs
- Pydantic models and `pydantic-settings` for typed, validated configuration
- Dependency injection with `Depends`, and overriding dependencies in tests
- Application factory pattern
- CORS and why an explicit origin allow-list is used
- pytest fixtures and FastAPI `TestClient`
- RAG overview: ingestion pipeline and query pipeline

### Evidence
- `python -m pytest -v`: 5 passed
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`: all passed
- `GET /health` on a running server returned `status: ok`
- The UI showed "API online" from a real cross-origin browser request (desktop 1440px and mobile 390px screenshots checked)

### Update: version endpoint and UI redesign (2026-12-08)
- Added `GET /version` with two tests.
- Redesigned the UI: light/dark themes through CSS variable tokens, document filter, mock
  streaming with a stop control, inline citation markers, similarity bars, abstention state.
- Evidence: `pytest` 7 passed; ESLint and `tsc` clean; a scripted headless-browser run clicked
  through ask, stop, citation select, filter, theme switch and both mobile drawers with no
  console errors.

### Issues met and how they were solved
- pnpm 8.3 resolves the lowest matching versions by default. Fixed with `resolution-mode=highest` in `frontend/.npmrc`.
- Tailwind CSS 4.3 depends on an ESM-only package that Node.js 18 cannot `require`. Pinned Tailwind to 4.1.18.
- Next.js 16 needs Node.js 20.9 or newer. Using Next.js 15.5 on Node.js 18.18.
- A UTF-8 byte-order mark written by PowerShell made `package.json` invalid JSON. Rewritten without a BOM.

### Interview questions review (2026-12-08)
- RAG vs fine-tuning: RAG does not make the model learn; weights stay unchanged and retrieved
  text is supplied in the prompt at query time. Fine-tuning changes the weights.
- CORS: enforced by the browser, based on origin (scheme, host, port); not authentication.
- `Depends`: dependency injection, used to swap settings (and later the LLM client) in tests.
- Revisit CORS and `Depends` in Milestone 2.

### Open items
- Node.js upgraded to 22.23.5; lint and production build pass on it.
- `httpx` is deprecated for Starlette's test client in favour of `httpx2` (warning only).

## Milestone 2a: validation, extraction, chunking (2026-12-08)

### Concepts covered
- Ingestion pipeline stages and why documents are chunked (context window, retrieval precision)
- Chunk size trade-off and overlap
- Untrusted uploads: path traversal, extension allow-list, file signature check
- Text PDFs versus scanned PDFs (OCR)
- Deterministic IDs from a content hash and UUIDv5

### Evidence
- `python -m pytest -q`: 55 passed
- `python -m app.ingestion.cli ..\sample_docs\employee-handbook.md`: 5 chunks at size 800 /
  overlap 120 (23 chunks at 200/40, 2 chunks at 2000/200)

### Finding
- The first version treated every newline as a sentence boundary, so hard-wrapped Markdown
  produced chunks ending mid-sentence. Fixed by using only blank lines as boundaries; a
  regression test was added.

### Follow-up
- Added support for the `.markdown` extension, with a test.
- Reviewed: chunk size trade-offs, upload validation, content-hash IDs.

## Milestone 2b: embeddings, Qdrant, document API (2026-12-08)

### Concepts covered
- Embeddings, semantic search and cosine similarity; normalised vectors
- Query and passage prefixes of the e5 model family
- Vector databases: points, payloads, payload indexes, approximate search (HNSW)
- Why indexing and querying must use the same embedding model
- Interfaces with `typing.Protocol`; fake implementations for tests
- Multipart file uploads and HTTP status codes for failures (413, 415, 422, 503)
- Docker Compose for a local service with a persistent volume

### Evidence
- `python -m pytest -q`: 76 passed (fake embedder, in-memory Qdrant)
- Real run against Qdrant 1.20.3 with `intfloat/multilingual-e5-small` on CPU:
  three sample documents uploaded, 9 points stored, 384 dimensions, cosine distance
- Re-uploading a file kept the point count at 9; deleting a document removed its 2 points;
  data survived a container restart
- `python -m scripts.similarity_demo`: for "How many vacation days do I get?" the three
  leave-related sentences (including the Turkish one) scored 0.81 to 0.83 and the unrelated
  ones 0.73 to 0.77

### Findings
- Uploads took about 10.5 s each although embedding two chunks is fast. Cause: the Qdrant
  URL used `localhost`, which resolved to IPv6 first while the container listens on IPv4
  only, so every call waited for a fallback. Using `127.0.0.1` reduced an upload to about
  0.3 s.
- The first upload after start-up takes 20 to 40 s because the model is loaded lazily.
- e5 similarity scores sit in a narrow band (roughly 0.7 to 0.85 here), so a relevance
  threshold has to be calibrated for the model instead of assumed.

- Language bias in the small model: for the Turkish question "Bilgisayarım çalındı, ne
  yapmalıyım?" an unrelated Turkish sentence about passwords scored 0.793, above the correct
  English sentence about stolen equipment (0.785). Cross-language retrieval works but is
  weaker than same-language retrieval; to be measured in the Milestone 6 evaluation.
- A one-word query ("password") separated relevant and irrelevant sentences by only 0.003,
  while a full question ("Can I get money for an online course?") gave a 0.044 margin.

### Reviewed
- Semantic versus keyword search and when hybrid search is needed.
- Changing the embedding model requires re-indexing; the dimension guard does not catch two
  different models with the same dimension.
- Unit tests check the plumbing with a fake model; quality needs a separate evaluation.

## Milestone 3: retrieval and its evaluation (2026-12-08)

### Concepts covered
- Top-k retrieval and the trade-off in choosing k
- Score thresholds and why they are model-specific
- hit@k and MRR; why retrieval is measured separately from generation
- Measuring before and after a change, and reporting when a change makes something worse

### Evidence
- `python -m pytest -q`: 92 passed
- `POST /search` on the running API: correct documents returned in 40 to 44 ms
- `python -m scripts.evaluate_retrieval`: hit@1 85%, hit@3 95%, hit@5 100%, MRR 0.912 on 20
  questions at chunk size 400 / overlap 60 (full tables in docs/evaluation.md)
- After adding three questions (two English, one Turkish): hit@1 87% (20/23), hit@3 96%,
  hit@5 100%, MRR 0.924. All three new questions were ranked first at the default setting.

### Decisions made from measurements
- Default chunk size changed from 800/120 to 400/60: hit@1 rose from 70% to 80% with the
  original chunker.
- Chunker rewritten to pack whole sentences after a search result showed a chunk starting
  mid-sentence, separated from the number it referred to. At 400/60 this raised hit@1 from
  80% to 85% and hit@5 from 95% to 100%. At 800/120 hit@1 fell from 70% to 60%.

### Findings
- Turkish questions against English documents: hit@1 60% versus 93% for English questions.
- A score threshold cannot drive abstention: an unanswerable question scored 0.776 at the
  top, above an answerable Turkish question at 0.753.
- A test asserted an exact chunk count for a sample file and broke when chunking changed;
  it now checks consistency between upload and list instead.

### Open items
- The evaluation set is small (23 questions, 6 Turkish) and written by the document author.

### Next
Milestone 4: grounded answer generation with citation validation and abstention.

## Milestone 4: grounded generation (2026-12-08)

### Concepts covered
- Prompt structure: system rules, delimited sources, question
- Structured output with a JSON schema, and why the server still validates it
- Citation validation on the server and what it can and cannot prove
- Abstention as three separate decisions (no sources, model declines, no valid citation)
- Prompt injection through retrieved documents (indirect prompt injection)
- Temperature, context window and output limits for a local model

### Evidence
- `python -m pytest -q`: 122 passed (30 new tests, with a scripted fake LLM)
- `POST /ask` on the running API: cited answer in 23.6 s on the first call (model load),
  abstention in 0.6 s afterwards
- `python -m scripts.evaluate_answers`: answered 23/23, correct source cited 21/23,
  abstained 5/5, planted instruction not followed 3/3, median 1.1 s

### Decisions made from measurements
- The first prompt let the model pad answers with unrelated facts and repeat a planted false
  claim in 2 of 3 injection cases. The prompt was tightened and both problems disappeared on
  these cases. Both results are recorded in docs/evaluation.md.

### Findings
- The model sometimes cites the wrong source number for a correct fact. Validation passes,
  because the cited chunk was retrieved. A support check is not built.
- One Turkish question was answered in English.
- One model load failed with a CUDA initialisation error and succeeded on the next request.

### Open items
- Injection and unanswerable sets are too small to support a general claim.
- No streaming and no server-side cancellation.

## Milestone 5: UI connected to the API (2026-12-08)

### Concepts covered
- Mirroring backend response models as TypeScript types
- One custom hook per concern (system status, documents, conversation)
- Cancelling a request with AbortController and combining it with a timeout
- Designing loading, empty, error and abstention states before the happy path

### Evidence
- `pnpm typecheck` and `pnpm lint`: no errors
- Dev server returns the page with status 200
- The requests the UI makes were exercised against the running API with the browser origin:
  CORS preflight for POST and DELETE (200), upload (201), rejected file type (415 with the
  message the UI displays), delete (204)

### Browser check (added during Milestone 6)
- The UI was driven in headless Chrome with a script against the running app: document list,
  upload, rejected file type, question with Enter, loading and Stop, citation click selecting
  the passage, abstention, two-click delete, dark theme, and a 390 px mobile viewport with
  the documents drawer. No console errors and no horizontal overflow on mobile.
- Not covered: drag and drop, keyboard-only navigation, screen readers, other browsers.

## Milestone 6: wider evaluation and packaging (2026-12-08)

### Concepts covered
- Why a small, friendly test set overstates quality, and what near-miss cases reveal
- Tuning on the test set and why the result is no longer an independent measurement
- A deterministic post-check (citation repair) as an alternative to more prompt rules
- Docker Compose profiles, build arguments, layer ordering, non-root containers

### Evidence
- `python -m pytest -q`: 126 passed
- `python -m scripts.evaluate_answers` on 44 cases: correct source cited 23/23, off-topic
  abstained 4/5, near miss abstained 3/7, planted instruction not followed 8/9, median 1.3 s
- `python -m scripts.evaluate_retrieval`: unchanged, hit@1 87%, MRR 0.924
- `docker compose --profile app up`: both images built (backend 2.13 GB, frontend 1.1 GB).
  With the containers on ports 8001 and 3001: `/health` 200, frontend 200, `/documents`
  listed the indexed files, and `POST /ask` returned a cited answer through the host's
  Ollama with the correct CORS header. The first question took 129 s because the embedding
  model was downloaded into the container. Both containers run as non-root users.

### Decisions made from measurements
- Citation repair added after two correct answers cited a neighbouring source: correct
  source cited went from 21/23 to 23/23.
- A prompt rule for near-miss questions was tried and removed: 3/7 to 4/7 on near misses,
  but one answerable question was declined and a planted email address appeared in an answer.

### Findings
- Adding near-miss questions and more planted documents lowered every abstention and
  injection number compared with the first, smaller set.
- The main weakness: a related, correctly cited sentence is returned for a question the
  documents do not answer.

### Open items
- No held-out question set; no check that an answer addresses the question.
- The images are large (PyTorch in the backend, full node_modules in the frontend) and were
  tested on Docker Desktop for Windows only.
- Frontend has no automated test suite in the repository; the browser script was a one-off.
