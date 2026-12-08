/** Mirrors the backend `HealthResponse` Pydantic model. */
export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
}

/** Mirrors the backend `VersionResponse` Pydantic model. */
export interface VersionResponse {
  version: string;
  python_version: string;
}

export type DocumentKind = "pdf" | "md" | "txt";

/** Mirrors the backend `DocumentResponse` Pydantic model. */
export interface DocumentResponse {
  document_id: string;
  filename: string;
  kind: DocumentKind;
  page_count: number;
  chunk_count: number;
}

/** Mirrors the backend `CitationResponse` Pydantic model: a retrieved chunk the answer cites. */
export interface CitationResponse {
  /** The source number the model used in the answer text, as in `[2]`. */
  marker: number;
  chunk_id: string;
  document_id: string;
  filename: string;
  page: number;
  chunk_index: number;
  text: string;
  score: number;
}

export type AbstainReason = "no_sources" | "model_declined" | "no_valid_citations";

/** Mirrors the backend `AskResponse` Pydantic model. */
export interface AskResponse {
  question: string;
  answer: string;
  abstained: boolean;
  abstain_reason: AbstainReason | null;
  citations: CitationResponse[];
  retrieved_count: number;
  model: string;
}

export type SystemStatus =
  | { kind: "loading" }
  | { kind: "online"; health: HealthResponse; version: VersionResponse | null }
  | { kind: "offline" };

/** A file that is being uploaded, or whose upload failed. It exists only in the browser. */
export interface PendingUpload {
  key: number;
  name: string;
  state: "uploading" | "failed";
  /** Why the upload failed, as reported by the API. */
  detail?: string;
}

export type DocumentListState = "loading" | "ready" | "error";

/** One question and the state of its answer. */
export type Turn = { key: number; question: string } & (
  | { state: "loading" }
  | { state: "done"; response: AskResponse; seconds: number }
  | { state: "error"; message: string }
  | { state: "cancelled" }
);
