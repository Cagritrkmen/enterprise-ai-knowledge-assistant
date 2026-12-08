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

### Open items
- Ollama installer download still in progress.

### Next
Milestone 3: retrieval (embed the question, top-k search, scores and source metadata).
