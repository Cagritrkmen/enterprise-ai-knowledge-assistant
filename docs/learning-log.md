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

### Next
Milestone 2: ingestion (text extraction, chunking, embeddings, Qdrant).
