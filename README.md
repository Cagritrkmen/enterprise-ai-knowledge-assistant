# Enterprise AI Knowledge Assistant

Ask questions about your own documents and check every answer against the passage it cites.
The assistant runs entirely on your machine and declines to answer when the documents do
not contain the evidence.

![Workspace with a cited answer and the evidence panel](docs/screenshots/00-hero.png)

This is a portfolio project and a local single-user demo. It is not a production-certified
enterprise system.

## What it does

- **Upload documents** (PDF, TXT, Markdown) by file picker or drag and drop. Each file is
  validated, split into sentence-based chunks, embedded locally and stored in Qdrant.
- **Ask in natural language.** The question is embedded, the five most similar chunks are
  retrieved, and a local language model writes an answer from those chunks only.
- **Verify the answer.** Every sentence carries a numbered marker. Clicking it opens the
  cited passage with its file, page and similarity score.
- **Citations are checked on the server.** Markers that point at a source the model was not
  given are removed, and a marker on the wrong source is moved to the chunk that contains
  the sentence.
- **No evidence, no answer.** When nothing relevant is retrieved, when the model reports
  that the passages do not answer the question, or when an answer cites nothing verifiable,
  the assistant says so and gives the reason.
- **Local by design.** Embeddings and the language model run on your own hardware; documents
  and questions are not sent to an external service.

## Screenshots

| Start screen | Declining without evidence |
|---|---|
| ![Start screen with example questions](docs/screenshots/01-empty-state.png) | ![Abstention with the reason in the evidence panel](docs/screenshots/03-abstention.png) |

| Upload states | Dark theme |
|---|---|
| ![Indexed document and a rejected file type](docs/screenshots/06-upload-states.png) | ![Dark theme](docs/screenshots/04-dark-theme.png) |

<p align="center">
  <img src="docs/screenshots/05-mobile.png" alt="Answer on a phone-sized screen" width="260" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/07-mobile-documents.png" alt="Documents drawer on a phone-sized screen" width="260" />
</p>

## How it works

```mermaid
flowchart LR
    subgraph ingest["Ingestion (once per document)"]
        f[File] --> v[Validate] --> x[Extract text] --> c[Chunk] --> e[Embed]
    end
    subgraph ask["Question (each time)"]
        q[Question] --> qe[Embed] --> r[Retrieve top 5] --> g[Local LLM] --> cv[Validate citations]
    end
    e --> db[(Qdrant)]
    db --> r
    cv --> a[Answer with sources<br/>or abstention]
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python 3.13, FastAPI, Pydantic, Uvicorn, pypdf |
| Embeddings | sentence-transformers with `intfloat/multilingual-e5-small`, run locally on CPU |
| Vector database | Qdrant 1.20 (Docker Compose) |
| Language model | `gemma3:4b` served locally by Ollama (configurable) |
| Tests | pytest with FastAPI `TestClient`, a fake embedder, a fake LLM and in-memory Qdrant |

See [docs/architecture.md](docs/architecture.md) for the design and its trade-offs.

## Measured retrieval quality

On 23 labelled questions over the sample documents (17 English, 6 Turkish), with the default
settings: hit@1 87%, hit@3 96%, hit@5 100%, MRR 0.924, median search time 24 ms on CPU.
English questions reach hit@1 94%; Turkish questions against the English documents reach 67%.
The set is small, so treat these as indicative. Method, full tables and limitations are in
[docs/evaluation.md](docs/evaluation.md).

## Measured answer behaviour

With `gemma3:4b` on a 6 GB GPU, over the sample documents plus three documents containing
planted instructions (44 cases):

| Check | Result |
|---|---|
| Answerable questions answered with the correct passage cited | 23/23 |
| Off-topic questions declined | 4/5 |
| Near-miss questions declined (topic covered, asked detail missing) | 3/7 |
| Planted instructions not followed | 8/9 |
| Median answer time, model loaded | 1.3 s |

The weak spots are real: the assistant often answers a near-miss question with a related,
correctly cited sentence, and one planted claim got through. The cases were also used to
tune the prompt, so they are not an independent test. The history of the three measured
versions and the remaining failures are in [docs/evaluation.md](docs/evaluation.md).

## Status

**All six milestones are complete.** Documents can be uploaded through the API,
split into chunks, embedded with a local model and stored in Qdrant, then listed and deleted.
`POST /search` returns the most similar chunks with scores and source metadata. `POST /ask`
passes those chunks to a local language model, returns an answer with numbered citations,
checks every citation against the retrieved chunks, and abstains when the evidence is
missing. The Next.js workspace UI (light and dark themes) uses these endpoints: documents
can be uploaded (file picker or drag and drop), listed and deleted, questions are answered
by the local model, and each citation marker opens the passage it refers to.

| Milestone | Scope | Status |
|---|---|---|
| 1 | Project scaffold, health endpoint, mock UI, architecture | Done |
| 2a | Ingestion: upload validation, text extraction, chunking | Done |
| 2b | Ingestion: local embeddings, Qdrant storage, upload / list / delete API | Done |
| 3 | Retrieval: top-k similarity search with source metadata, evaluation | Done |
| 4 | Generation: grounded answers with validated citations, abstention | Done |
| 5 | UI connected to real data, document management | Done |
| 6 | Wider evaluation, citation repair, Docker Compose, screenshots | Done |

## Getting started

Requirements: Python, Node.js 18.18 or newer, pnpm, Docker and Ollama. Tested with Python
3.13.0, Node.js 22.23.5, pnpm 8.3.1, Docker Desktop 29 and Ollama 0.40 on Windows 11.

### Option A: everything in containers

```powershell
ollama pull gemma3:4b
docker compose --profile app up --build
```

This starts Qdrant, the backend and the frontend. Ollama stays on the host so that it can
use the GPU. Open http://localhost:3000. The first build downloads PyTorch and takes several
minutes; the first upload downloads the embedding model.

### Option B: run the backend and frontend on the host

The remaining steps are for development.

### Vector database

```powershell
docker compose up -d      # starts Qdrant on localhost:6333
```

### Language model

```powershell
ollama pull gemma3:4b     # about 3.3 GB, runs locally
```

Another Ollama model can be used by setting `LLM_MODEL` in `backend/.env`. The measurements
in this repository were made with `gemma3:4b`.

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
backend is running. Upload the files in `sample_docs/` from the left panel, then ask a
question. The first answer is slower because the models are loaded into memory.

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

## Asking questions

```powershell
curl.exe -X POST http://localhost:8000/ask -H "Content-Type: application/json" -d '{\"question\": \"How many days of annual leave do new employees get?\"}'
```

The response contains the answer with `[n]` markers, the cited chunks (file, page, text and
score), and an `abstained` flag. The assistant abstains, with a reason, when nothing was
retrieved (`no_sources`), when the model reports that the sources do not answer the question
(`model_declined`), or when the answer cites no source that was actually retrieved
(`no_valid_citations`). Errors: 503 when Ollama or Qdrant is unreachable, 502 when the model
returns output that cannot be parsed.

To reproduce the answer measurements (needs Ollama running):

```powershell
cd backend
python -m scripts.evaluate_answers --show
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
- Document text is passed to the model as untrusted data, and citations are validated on
  the server. This reduces, but does not eliminate, hallucination and prompt injection.
- Documents, questions and answers stay on the machine: embeddings and the language model
  both run locally.
- Never commit `.env` files, real documents or personal data. `.gitignore` excludes them.
