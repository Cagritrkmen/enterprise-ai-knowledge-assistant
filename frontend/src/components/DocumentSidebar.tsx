"use client";

import { useState } from "react";
import type { KnowledgeDocument, SystemStatus } from "@/lib/types";
import { statusLabel } from "./ApiStatus";
import { AlertIcon, CheckIcon, PlusIcon, SearchIcon, UploadIcon } from "./Icons";

interface DocumentSidebarProps {
  documents: KnowledgeDocument[];
  system: SystemStatus;
  onNewConversation: () => void;
}

export function DocumentSidebar({ documents, system, onNewConversation }: DocumentSidebarProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? documents.filter((doc) => doc.name.toLowerCase().includes(needle))
    : documents;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-line p-3">
        <button
          type="button"
          onClick={onNewConversation}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-3 py-2 text-sm font-medium text-surface hover:opacity-90"
        >
          <PlusIcon />
          New conversation
        </button>

        <div className="rounded-lg border border-dashed border-line bg-sunken px-3 py-3 text-center">
          <UploadIcon className="mx-auto size-5 text-muted" />
          <button
            type="button"
            disabled
            className="mt-1 text-sm font-medium text-muted disabled:cursor-not-allowed"
          >
            Upload document
          </button>
          <p className="mt-0.5 text-xs text-muted">PDF, TXT, MD · coming in Milestone 2</p>
        </div>
      </div>

      <div className="flex items-center justify-between px-4 pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Documents</h2>
        <span className="rounded-full bg-sunken px-2 py-0.5 text-xs tabular-nums text-muted">
          {needle ? `${visible.length} of ${documents.length}` : documents.length}
        </span>
      </div>

      <div className="px-3 pt-2">
        <label htmlFor="document-filter" className="sr-only">
          Filter documents by name
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            id="document-filter"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by name"
            className="w-full rounded-lg border border-line bg-surface py-1.5 pl-9 pr-3 text-sm placeholder:text-muted"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="flex-1 p-4 text-sm text-muted">
          {documents.length === 0 ? "No documents yet." : "No document matches this filter."}
        </p>
      ) : (
        <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {visible.map((doc) => (
            <li key={doc.id} className="flex gap-3 rounded-lg px-2 py-2 hover:bg-sunken">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface font-mono text-[10px] font-semibold uppercase text-muted"
              >
                {doc.kind}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={doc.name}>
                  {doc.name}
                </p>
                <DocumentMeta doc={doc} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-1 border-t border-line p-4 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Backend</dt>
          <dd className={system.kind === "offline" ? "text-danger" : ""}>{statusLabel(system)}</dd>
        </div>
        {system.kind === "online" && (
          <>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">API version</dt>
              <dd className="font-mono">{system.health.version}</dd>
            </div>
            {system.version && (
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Python</dt>
                <dd className="font-mono">{system.version.python_version}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Environment</dt>
              <dd className="font-mono">{system.health.environment}</dd>
            </div>
          </>
        )}
        {system.kind === "offline" && (
          <p className="pt-1 text-muted">Start the backend on port 8000 to connect.</p>
        )}
      </dl>
    </div>
  );
}

function DocumentMeta({ doc }: { doc: KnowledgeDocument }) {
  if (doc.status === "indexed") {
    const pages = doc.pages ? `${doc.pages} ${doc.pages === 1 ? "page" : "pages"}` : "";
    return (
      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
        <CheckIcon className="size-3.5 text-ok" />
        Indexed{pages && ` · ${pages}`}
      </p>
    );
  }
  if (doc.status === "processing") {
    return (
      <div className="mt-1">
        <p className="text-xs text-warn">Processing…</p>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
          <div className="h-full w-2/5 animate-slide rounded-full bg-warn" />
        </div>
      </div>
    );
  }
  return (
    <p className="mt-0.5 flex items-start gap-1 text-xs text-danger">
      <AlertIcon className="mt-px size-3.5 shrink-0" />
      {doc.detail ?? "Failed"}
    </p>
  );
}
