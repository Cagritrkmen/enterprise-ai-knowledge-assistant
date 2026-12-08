import type { AskResponse, DocumentResponse, HealthResponse, VersionResponse } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// Status checks should fail fast. Uploads embed the file and questions wait for a local
// model, so both need far longer.
const QUICK_TIMEOUT_MS = 4000;
const UPLOAD_TIMEOUT_MS = 120_000;
const ASK_TIMEOUT_MS = 180_000;

/** Must match the backend `max_upload_bytes` default; the server enforces it either way. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = [".pdf", ".txt", ".md", ".markdown"];
export const MAX_QUESTION_LENGTH = 1000;

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or null when no response arrived. */
    readonly status: number | null = null,
  ) {
    super(message);
  }
}

/** FastAPI reports errors as `{"detail": "..."}`; validation errors use a list instead. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body && typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // Not JSON: fall through to the generic message.
  }
  return `The API responded with status ${response.status}.`;
}

interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: BodyInit;
  json?: unknown;
  timeoutMs?: number;
  /** Lets the caller cancel the request, for example with a Stop button. */
  signal?: AbortSignal;
}

async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? QUICK_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
      headers: options.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      signal,
      cache: "no-store",
    });
  } catch (error) {
    // Let the caller tell a user cancellation apart from a failure.
    if (options.signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError("The request took too long and was stopped.");
    throw new ApiError("The API is not reachable.");
  }
  if (!response.ok) {
    throw new ApiError(await errorMessage(response), response.status);
  }
  return response;
}

async function requestJson<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await (await request(path, options)).json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export function getVersion(): Promise<VersionResponse> {
  return requestJson<VersionResponse>("/version");
}

export function listDocuments(): Promise<DocumentResponse[]> {
  return requestJson<DocumentResponse[]>("/documents", { timeoutMs: 15_000 });
}

export function uploadDocument(file: File): Promise<DocumentResponse> {
  const form = new FormData();
  form.append("file", file);
  // No Content-Type header: the browser adds the multipart boundary itself.
  return requestJson<DocumentResponse>("/documents", {
    method: "POST",
    body: form,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
}

export async function deleteDocument(documentId: string): Promise<void> {
  await request(`/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    timeoutMs: 15_000,
  });
}

export function askQuestion(question: string, signal: AbortSignal): Promise<AskResponse> {
  return requestJson<AskResponse>("/ask", {
    method: "POST",
    json: { question },
    timeoutMs: ASK_TIMEOUT_MS,
    signal,
  });
}
