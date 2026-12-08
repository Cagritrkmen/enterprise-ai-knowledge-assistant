# Enterprise AI Knowledge Assistant

A document-grounded question answering application: upload documents, ask questions, and
verify each answer against the source passages it cites.

This is a portfolio project and a local single-user demo. It is not a production-certified
enterprise system.

## Status

**Milestones 1 to 3 of 6 are complete.** Documents can be uploaded through the API,
split into chunks, embedded with a local model and stored in Qdrant, then listed and deleted.
The Next.js workspace UI (light and dark themes) previews the chat, citation and abstention
flows, but still shows labelled mock data: it is not connected to the API yet. Questions can
be searched through `POST /search`, which returns the most similar chunks with scores and
source metadata. Answer generation is not implemented yet.

| Milestone | Scope | Status |
|---|---|---|
| 1 | Project scaffold, health endpoint, mock UI, architecture | Done |
| 2a | Ingestion: upload validation, text extraction, chunking | Done |
| 2b | Ingestion: local embeddings, Qdrant storage, upload / list / delete API | Done |
| 3 | Retrieval: top-k similarity search with source metadata, evaluation | Done |
| 4 | Generation: grounded answers with validated citations | Planned |
| 5 | UI connected to real data, document management | Planned |
| 6 | Evaluation, Docker Compose, release | Planned |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python 3.13, FastAPI, Pydantic, Uvicorn, pypdf |
| Embeddings | sentence-transformers with `intfloat/multilingual-e5-small`, run locally on CPU |
| Vector database | Qdrant 1.20 (Docker Compose) |
| Tests | pytest with FastAPI `TestClient`, a fake embedder and in-memory Qdrant |
| Planned | A local LLM through Ollama |

See [docs/architecture.md](docs/architecture.md) for the design and its trade-offs.

## Measured retrieval quality

On 23 labelled questions over the sample documents (17 English, 6 Turkish), with the default
settings: hit@1 87%, hit@3 96%, hit@5 100%, MRR 0.924, median search time 24 ms on CPU.
English questions reach hit@1 94%; Turkish questions against the English documents reach 67%.
The set is small, so treat these as indicative. Method, full tables and limitations are in
[docs/evaluation.md](docs/evaluation.md).

## Getting started

Requirements: Python, Node.js 18.18 or newer, pnpm and Docker. Tested with Python 3.13.0,
Node.js 22.23.5, pnpm 8.3.1 and Docker Desktop 29 on Windows 11.

### Vector database

```powershell
docker compose up -d      # starts Qdrant on localhost:6333
```

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
Copy-Item .env.example .env         # optional, the defaults work locally
uvicorn app.main:app --reload --port 8000
```

The install downloads PyTorch (CPU build). The embedding model (about 470 MB) is downloaded
from Hugging Face the first time a document is uploaded, and runs locally afterwards.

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

## Uploading documents

```powershell
curl.exe -F "file=@sample_docs/employee-handbook.md" http://localhost:8000/documents
curl.exe http://localhost:8000/documents
curl.exe -X DELETE http://localhost:8000/documents/<document_id>
```

| Endpoint | Result |
|---|---|
| `POST /documents` | 201 with document ID, page count and chunk count |
| `GET /documents` | Indexed documents |
| `DELETE /documents/{id}` | 204; removes every vector of that document |

Errors: 413 file too large, 415 unsupported type, 422 empty, scanned or unreadable file,
503 vector database unreachable. Uploading the same file again replaces its chunks.

## Searching

```powershell
curl.exe -X POST http://localhost:8000/search -H "Content-Type: application/json" -d '{\"question\": \"How many days of annual leave do new employees get?\", \"top_k\": 3}'
```

The interactive docs at http://localhost:8000/docs are easier for trying requests. To
reproduce the retrieval measurements:

```powershell
cd backend
python -m scripts.evaluate_retrieval
```

To see how embeddings rank sentences against a question:

```powershell
cd backend
python -m scripts.similarity_demo "How many vacation days do I get?"
```

## Inspecting how a document is chunked

`sample_docs/` contains synthetic documents about a fictional company. To see the chunks the
pipeline produces for a file:

```powershell
cd backend
python -m app.ingestion.cli ..\sample_docs\employee-handbook.md --size 400 --overlap 60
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
docs/       Architecture, evaluation results and learning log
sample_docs/ Synthetic documents for testing and evaluation
```

## Security notes

- No authentication. Run it locally only.
- Never commit `.env` files, real documents or personal data. `.gitignore` excludes them.
