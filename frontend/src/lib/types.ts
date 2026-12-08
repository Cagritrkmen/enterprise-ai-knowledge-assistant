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

export type SystemStatus =
  | { kind: "loading" }
  | { kind: "online"; health: HealthResponse; version: VersionResponse | null }
  | { kind: "offline" };

export type DocumentStatus = "indexed" | "processing" | "failed";
export type DocumentKind = "pdf" | "md" | "txt";

export interface KnowledgeDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  status: DocumentStatus;
  pages: number | null;
  detail?: string;
}

/** A retrieved chunk that an answer points to. */
export interface Citation {
  id: string;
  documentName: string;
  page: number;
  score: number;
  excerpt: string;
}

/** A piece of answer text, optionally supported by one citation. */
export interface AnswerSegment {
  text: string;
  citationId?: string;
}

/** A canned question/answer pair used to preview the chat before the RAG backend exists. */
export interface MockExchange {
  id: string;
  question: string;
  segments: AnswerSegment[];
  citationIds: string[];
  /** True when the assistant declines because no passage supports an answer. */
  abstained: boolean;
}

/** One question and its (possibly still streaming) answer in the conversation. */
export interface Turn {
  key: number;
  exchange: MockExchange;
  /** How many characters of the answer are visible so far. */
  shown: number;
  state: "streaming" | "done" | "stopped";
}
