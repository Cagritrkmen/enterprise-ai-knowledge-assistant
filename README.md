# Enterprise AI Knowledge Assistant

A document-grounded question answering application: upload documents, ask questions, and
verify each answer against the source passages it cites.

This is a portfolio project and a local single-user demo. It is not a production-certified
enterprise system.

## Status

**Milestone 1 of 6 is complete.** The project currently has a FastAPI backend with health
and version endpoints, and a Next.js workspace UI (light and dark themes) that previews the
chat, citation and abstention flows with labelled mock data. The first half of the ingestion
pipeline (validation, text extraction and chunking) exists as tested Python modules with a
command-line inspector. Embeddings, retrieval and answer generation are not implemented yet,
and the UI is not connected to ingestion.

| Milestone | Scope | Status |
|---|---|---|
| 1 | Project scaffold, health endpoint, mock UI, architecture | Done |
| 2a | Ingestion: upload validation, text extraction, chunking | Done |
| 2b | Ingestion: embeddings, vector store, upload endpoint | Planned |
| 3 | Retrieval: top-k similarity search with source metadata | Planned |
| 4 | Generation: grounded answers with validated citations | Planned |
| 5 | UI connected to real data, document management | Planned |
| 6 | Evaluation, Docker Compose, release | Planned |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python 3.13, FastAPI, Pydantic, Uvicorn, pypdf |
| Tests | pytest with FastAPI `TestClient` |
| Planned | Qdrant, sentence-transformers, a local LLM through Ollama, Docker Compose |

See [docs/architecture.md](docs/architecture.md) for the design and its trade-offs.

## Getting started

Requirements: Python, Node.js 18.18 or newer, and pnpm. Tested with Python 3.13.0,
Node.js 22.23.5 and pnpm 8.3.1 on Windows 11.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
Copy-Item .env.example .env         # optional, the defaults work locally
uvicorn app.main:app --reload --port 8000
```

- Health check: http://localhost:8000/health
- Version info: http://localhost:8000/version
- Interactive API docs: http://localhost:8000/docs

### Frontend

```powershell
cd frontend
pnpm install
Copy-Item .env.example .env.local   # optional, the defaults work locally
pnpm dev
```

Open http://localhost:3000. The status indicator in the header shows "API online" when the
backend is running.

## Inspecting how a document is chunked

`sample_docs/` contains synthetic documents about a fictional company. To see the chunks the
pipeline produces for a file:

```powershell
cd backend
python -m app.ingestion.cli ..\sample_docs\employee-handbook.md --size 800 --overlap 120
```

Supported inputs are text PDFs, TXT and MD files up to 10 MB. Scanned PDFs are rejected with
a clear message because OCR is not implemented.

## Tests and checks

```powershell
cd backend
python -m pytest -v

cd ../frontend
pnpm lint
pnpm typecheck
pnpm build
```

## Project structure

```
backend/    FastAPI application and tests
frontend/   Next.js application
docs/       Architecture and learning log
sample_docs/ Synthetic documents for testing and evaluation
```

## Security notes

- No authentication. Run it locally only.
- Never commit `.env` files, real documents or personal data. `.gitignore` excludes them.
