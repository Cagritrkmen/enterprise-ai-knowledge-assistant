# Architecture

This document describes the target architecture and marks what exists today.
Status as of Milestone 1: only the parts marked **built** are implemented.

## System overview

```mermaid
flowchart LR
    user([User]) --> ui

    subgraph frontend["Frontend: Next.js + TypeScript + Tailwind CSS"]
        ui["Workspace UI<br/>documents / chat / evidence"]
        client["Typed API client"]
        ui --> client
    end

    subgraph backend["Backend: Python + FastAPI"]
        health["GET /health"]
        ingest["Ingestion pipeline<br/>extract, chunk, embed"]
        retrieve["Retrieval<br/>embed question, top-k search"]
        generate["Generation<br/>grounded answer, citation validation"]
    end

    client -- "HTTP / JSON" --> health
    client -. planned .-> ingest
    client -. planned .-> retrieve
    retrieve --> qdrant
    retrieve -.-> generate
    ingest --> qdrant[("Qdrant<br/>vector database")]
    generate -. planned .-> llm["LLM provider<br/>local Ollama by default"]
```

Solid arrows are implemented. Dashed arrows are planned.

| Component | Status | Milestone |
|---|---|---|
| FastAPI app, typed settings, CORS, `GET /health`, `GET /version` | built | 1 |
| Next.js workspace with labelled mock conversation, light and dark themes | built | 1 |
| Typed API client and live system status (API, Python version, environment) | built | 1 |
| Ingestion: upload validation, PDF/TXT/MD extraction, chunking (library and CLI, no HTTP endpoint yet) | built | 2a |
| Ingestion: local embeddings, Qdrant storage, upload / list / delete endpoints | built | 2b |
| Retrieval: `POST /search` with top-k, scores and source metadata; labelled evaluation | built | 3 |
| Generation: grounded answers, abstention, citation validation | planned | 4 |
| UI wired to real data, document list and delete | planned | 5 |
| Evaluation set, metrics, Docker Compose | planned | 6 |

## The two pipelines

**Ingestion (once per document).** A file is validated, its text is extracted with page
numbers, the text is split into overlapping chunks, each chunk is converted to an embedding
vector, and the vectors are stored in Qdrant together with their source metadata.

**Query (once per question).** The question is embedded with the same model, the most similar
chunks are retrieved, and the LLM is asked to answer using only those chunks and to cite them.
The backend then checks that every cited ID belongs to a chunk that was actually retrieved.

## Backend layout

```
backend/
  app/
    main.py        application factory, CORS middleware, router registration
    config.py      typed settings loaded from environment variables / .env
    schemas.py     Pydantic response models
    api/health.py  GET /health
    api/version.py GET /version (API version and Python runtime)
  tests/           pytest suite, runs in-process without a server
```

Design decisions:

- **Application factory** (`create_app`). Tests build their own app instance and override
  settings through FastAPI dependency injection, so they never read a developer's `.env`.
- **Typed settings.** Configuration is validated at start-up. An invalid value fails fast
  instead of causing an error on some later request.
- **Explicit CORS allow-list.** Only configured origins may call the API from a browser.
  A wildcard is avoided on purpose.
- **Response models.** Every endpoint declares a Pydantic model, which validates the output
  and generates the OpenAPI schema at `/docs`.

## Ingestion design (Milestone 2a)

```
backend/app/ingestion/
  validation.py  safe filename, extension allow-list, size limit, PDF signature, content-hash ID
  extraction.py  page-numbered text from PDF (pypdf) and UTF-8 TXT/MD; rejects scanned PDFs
  chunking.py    overlapping character windows that end at sentence boundaries
  pipeline.py    runs the steps in order and returns a PreparedDocument
  cli.py         prints the chunks for a file
```

- **Untrusted input.** The filename is reduced to a base name with safe characters, the
  extension must be on an allow-list, and a `.pdf` must start with the PDF signature.
- **pypdf instead of PyMuPDF.** PyMuPDF extracts text more accurately but is AGPL-licensed.
  pypdf is BSD-licensed and sufficient for text PDFs.
- **Scanned PDFs are rejected.** A PDF averaging under 20 extracted characters per page is
  treated as image-only. OCR is out of scope.
- **Chunking per page.** Each chunk belongs to exactly one page, which keeps citations exact.
  The cost is that a sentence spanning two pages is split.
- **Character-based sizes** (default 400 with 60 overlap, chosen from the retrieval
  evaluation). Simple and model-independent, but only an approximation of the embedding
  model's token limit.
- **Sentence-based packing.** Text is split after sentence ends and blank lines, and whole
  sentences are packed into a chunk until the size limit. The next chunk repeats the last
  sentences that fit into the overlap. Chunks therefore start and end at sentence
  boundaries; only a single sentence longer than the limit is cut, at a space.
- **Deterministic IDs.** `document_id` is a SHA-256 prefix of the file content and `chunk_id`
  is a UUIDv5 of document ID and chunk index, so re-ingesting a file overwrites its vectors
  instead of duplicating them.

## Embeddings and vector storage (Milestone 2b)

```
backend/app/
  embeddings.py     Embedder protocol and the local sentence-transformers implementation
  vector_store.py   Qdrant collection management, upsert, list and delete
  dependencies.py   shared embedder and Qdrant client, provided through Depends
  api/documents.py  POST /documents, GET /documents, DELETE /documents/{id}
docker-compose.yml  Qdrant, bound to localhost
```

- **Local embedding model.** `intfloat/multilingual-e5-small` (MIT licence, 384 dimensions,
  512-token input limit, multilingual). Document text is never sent to an external service.
  The model expects `passage: ` and `query: ` prefixes, which are configuration values.
- **Embedder protocol.** The API depends on an interface, not on sentence-transformers.
  Tests inject a deterministic bag-of-words embedder, so the suite needs no model download.
- **Normalised vectors, cosine distance.** Vectors are scaled to length 1 at encoding time.
- **One point per chunk.** The payload holds document ID, filename, kind, page count, chunk
  index, page number and the chunk text, so a search result can be cited without a second
  lookup. `document_id` has a payload index because deletion filters on it.
- **Dimension guard.** A collection created for one embedding size refuses vectors of another
  size with a clear error, because vectors from different models are not comparable.
- **Replace on re-ingest.** Existing chunks of a document are deleted before the new ones are
  written, so changing chunk settings cannot leave stale chunks behind.
- **Qdrant as the only store.** The document list is derived from chunk payloads. This avoids
  a second database but reads every point's metadata, which would not scale to large corpora.
- **Failure handling.** Ingestion errors map to 413, 415 or 422 with a user-safe message; an
  unreachable vector database gives 503.
- **Tests use Qdrant's in-memory mode**, which runs the client's local engine without a server.

## Retrieval (Milestone 3)

```
backend/app/retrieval.py           embed the question, search the vector store
backend/app/api/search.py          POST /search
backend/scripts/evaluate_retrieval.py   hit@k, MRR and latency on labelled questions
backend/eval/retrieval_questions.json   23 labelled questions (English and Turkish)
```

- **Same model for questions and documents.** The question is embedded with the `query: `
  prefix by the embedder that indexed the chunks.
- **Results are citable.** Each result carries chunk ID, document ID, filename, page, chunk
  index, text and score. The generation step will be allowed to cite only these chunk IDs.
- **POST for search.** The question travels in the request body, not in the URL, so it does
  not appear in access logs or browser history.
- **Bounded input.** Questions are trimmed and limited to 1,000 characters; `top_k` is
  limited to 20.
- **Configurable minimum score**, off by default. Measurements showed that scores of this
  model do not separate answerable from unanswerable questions, so abstention cannot rely on
  a threshold alone (see [evaluation.md](evaluation.md)).
- **Retrieval is evaluated separately from generation**, so a wrong answer can later be
  attributed to the right stage.

## Frontend layout

```
frontend/src/
  app/               root layout, global styles and design tokens, page
  components/
    Workspace.tsx        layout shell, conversation state, mock streaming, drawers
    DocumentSidebar.tsx  document filter, status list, live system status
    ChatPanel.tsx        empty state, messages, inline citation markers, composer
    EvidencePanel.tsx    source excerpts with similarity scores, abstention notice
    ApiStatus.tsx        header pill for backend reachability
    ThemeToggle.tsx      light / dark switch
    Icons.tsx            inline SVG icons (no icon dependency)
  lib/
    api.ts              typed fetch client with a timeout
    useSystemStatus.ts  polls GET /health and GET /version
    types.ts            shared TypeScript types
    mock-data.ts        placeholder data, used only until Milestone 5
```

Design decisions:

- **Three panels.** Documents, chat and evidence sit side by side so that a reader can check
  an answer against its sources without leaving the conversation. Below the `lg` breakpoint
  the side panels become drawers.
- **Citations at claim level.** Each supported sentence carries a numbered marker that selects
  the matching passage in the evidence panel.
- **Abstention is a designed state.** A question without supporting passages shows a
  "not enough evidence" answer and an explanatory evidence panel, not an empty screen.
- **Mock data is labelled.** The header, the sample list and the composer all state that the
  conversation is a static preview. Streaming is simulated with a timer so that the streaming
  and stop states can be designed now. Controls that are not implemented are disabled.
- **Semantic colour tokens.** Components use names such as `surface`, `muted` and `accent`.
  The dark theme only redefines those CSS variables.
- **Untrusted text.** Document and model text is rendered as React text nodes, never as HTML.

## Security and scope

- Single-user local demo. There is no authentication, so it must not be exposed publicly.
- Secrets stay in server-side `.env` files that git ignores. `NEXT_PUBLIC_*` variables are
  shipped to the browser and must never contain secrets.
- Retrieved document text will be treated as untrusted data, not as instructions (Milestone 4).

## Known limitations

- No answer generation yet, and the UI still shows mock data.
- Search is dense-vector only: no keyword or hybrid search and no reranking, so exact tokens
  such as IDs or codes may be missed, and cross-language retrieval is weaker.
- Uploads are processed synchronously inside the request; a large file blocks that request
  until embedding finishes. There is no background job queue or progress reporting.
- The first upload after start-up is slow because the embedding model is loaded lazily.
- Tables, multi-column layouts and headers/footers in PDFs are extracted as plain text in
  reading order as pypdf reports it, which can be wrong for complex layouts.
- The frontend has no automated tests yet; it is checked with ESLint, `tsc` and a production build.
- Mobile drawers do not trap keyboard focus yet.
- Next.js 15 and Tailwind CSS 4.1 were pinned while the project ran on Node.js 18. The
  runtime is now Node.js 22, so these pins can be revisited.
