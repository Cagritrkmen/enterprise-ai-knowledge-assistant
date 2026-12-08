import type { HealthResponse, VersionResponse } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TIMEOUT_MS = 4000;

export class ApiError extends Error {}

/** Typed GET helper with a timeout, so a dead backend fails fast instead of hanging. */
async function getJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("The API is not reachable.");
  }
  if (!response.ok) {
    throw new ApiError(`The API responded with status ${response.status}.`);
  }
  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return getJson<HealthResponse>("/health");
}

export function getVersion(): Promise<VersionResponse> {
  return getJson<VersionResponse>("/version");
}
