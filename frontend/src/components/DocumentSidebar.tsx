"use client";

import { useRef, useState, type DragEvent } from "react";
import { ACCEPTED_EXTENSIONS } from "@/lib/api";
import type { DocumentResponse, PendingUpload, SystemStatus } from "@/lib/types";
import type { DocumentsController } from "@/lib/useDocuments";
import { statusLabel } from "./ApiStatus";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
} from "./Icons";

interface DocumentSidebarProps {
  library: DocumentsController;
  system: SystemStatus;
  onNewConversation: () => void;
}

export function DocumentSidebar({ library, system, onNewConversation }: DocumentSidebarProps) {
  const { documents, uploads, state } = library;
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? documents.filter((doc) => doc.filename.toLowerCase().includes(needle))
    : documents;
  const offline = system.kind === "offline";

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-line p-3">
        <button
          type="button"
          onClick={onNewConversation}
          className="bg-brand flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-accent-contrast shadow-accent transition-transform hover:-translate-y-px active:translate-y-0"
        >
          <PlusIcon />
          New conversation
        </button>
        <UploadZone disabled={offline} onFiles={library.upload} />
      </div>

      <div className="flex items-center justify-between px-4 pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Documents</h2>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium tabular-nums text-accent">
          {needle ? `${visible.length} of ${documents.length}` : documents.length}
        </span>
      </div>

      {documents.length > 3 && (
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
      )}

      <div className="flex-1 overflow-y-auto p-2" aria-live="polite">
        {library.deleteError && (
          <p role="alert" className="mx-1 mb-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            Could not delete: {library.deleteError}
          </p>
        )}

        {uploads.length > 0 && (
          <ul className="mb-1 space-y-0.5">
            {uploads.map((item) => (
              <UploadRow key={item.key} item={item} onDismiss={() => library.dismissUpload(item.key)} />
            ))}
          </ul>
        )}

        {state === "loading" && !offline && <ListSkeleton />}

        {(state === "error" || (offline && state === "loading")) && (
          <div className="m-1 rounded-lg border border-line p-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-danger">
              <AlertIcon />
              Documents could not be loaded
            </p>
            <p className="mt-1 text-xs text-muted">
              {offline ? "The backend is offline." : library.error}
            </p>
            <button
              type="button"
              onClick={() => void library.reload()}
              className="mt-2 flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs hover:border-accent hover:text-accent"
            >
              <RefreshIcon className="size-3.5" />
              Try again
            </button>
          </div>
        )}

        {state === "ready" && documents.length === 0 && uploads.length === 0 && (
          <p className="px-2 py-3 text-sm leading-relaxed text-muted">
            No documents yet. Upload a PDF, TXT or MD file to ask questions about it.
          </p>
        )}

        {state === "ready" && documents.length > 0 && visible.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted">No document matches this filter.</p>
        )}

        {state === "ready" && visible.length > 0 && (
          <ul className="space-y-0.5">
            {visible.map((doc) => (
              <DocumentRow
                key={doc.document_id}
                doc={doc}
                deleting={library.deletingIds.includes(doc.document_id)}
                onDelete={() => void library.remove(doc.document_id)}
              />
            ))}
          </ul>
        )}
      </div>

      <dl className="space-y-1 border-t border-line p-4 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Backend</dt>
          <dd className={offline ? "text-danger" : ""}>{statusLabel(system)}</dd>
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
        {offline && <p className="pt-1 text-muted">Start the backend on port 8000 to connect.</p>}
      </dl>
    </div>
  );
}

function UploadZone({ disabled, onFiles }: { disabled: boolean; onFiles: (files: File[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled && event.dataTransfer.files.length > 0) onFiles([...event.dataTransfer.files]);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`rounded-xl border border-dashed px-3 py-4 text-center ${
        dragging ? "border-accent bg-accent-soft" : "border-line bg-sunken hover:border-accent"
      }`}
    >
      <span className="mx-auto flex size-9 items-center justify-center rounded-full bg-surface text-accent shadow-card">
        <UploadIcon className="size-4" />
      </span>
      <input
        ref={inputRef}
        id="document-upload"
        type="file"
        multiple
        accept={ACCEPTED_EXTENSIONS.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          if (event.target.files?.length) onFiles([...event.target.files]);
          // Clear the value so choosing the same file again still fires a change event.
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="mt-2 rounded text-sm font-semibold text-accent hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
      >
        Upload documents
      </button>
      <p className="mt-0.5 text-xs text-muted">
        {disabled ? "Backend offline" : "or drop files here · PDF, TXT, MD · max 10 MB"}
      </p>
    </div>
  );
}

/** Each file type has its own tint, so the list can be scanned by colour. */
const KIND_STYLE: Record<string, string> = {
  pdf: "bg-kind-pdf-soft text-kind-pdf",
  md: "bg-kind-md-soft text-kind-md",
  txt: "bg-kind-txt-soft text-kind-txt",
};

function KindBadge({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold uppercase ${
        KIND_STYLE[label.toLowerCase()] ?? "bg-sunken text-muted"
      }`}
    >
      {label}
    </span>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function DocumentRow({
  doc,
  deleting,
  onDelete,
}: {
  doc: DocumentResponse;
  deleting: boolean;
  onDelete: () => void;
}) {
  // Deleting takes two clicks, because it cannot be undone.
  const [confirming, setConfirming] = useState(false);

  return (
    <li className={`group rounded-xl px-2 py-2 hover:bg-sunken ${deleting ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <KindBadge label={doc.kind} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={doc.filename}>
            {doc.filename}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            <CheckIcon className="size-3.5 shrink-0 text-ok" />
            <span className="truncate">
              {plural(doc.page_count, "page")} · {plural(doc.chunk_count, "chunk")}
            </span>
          </p>
        </div>
        {!confirming && (
          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${doc.filename}`}
            title="Delete"
            className="shrink-0 rounded-md p-1.5 text-muted opacity-0 hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 max-lg:opacity-100"
          >
            <TrashIcon />
          </button>
        )}
      </div>
      {confirming && (
        <div className="mt-2 flex items-center justify-between gap-2 pl-12 text-xs">
          <span className="text-muted">Delete this document?</span>
          <span className="flex gap-1">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirming(false)}
              className="rounded-md border border-line bg-surface px-2 py-1 hover:border-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                onDelete();
              }}
              className="rounded-md bg-danger px-2 py-1 font-medium text-surface hover:opacity-90"
            >
              Delete
            </button>
          </span>
        </div>
      )}
    </li>
  );
}

function UploadRow({ item, onDismiss }: { item: PendingUpload; onDismiss: () => void }) {
  const extension = item.name.includes(".") ? item.name.split(".").pop()!.slice(0, 3) : "?";
  return (
    <li className="flex items-start gap-3 rounded-lg px-2 py-2">
      <KindBadge label={extension} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={item.name}>
          {item.name}
        </p>
        {item.state === "uploading" ? (
          <div className="mt-1" role="status">
            <p className="text-xs text-warn">Extracting, chunking and embedding…</p>
            {/* Indeterminate: the API reports no progress, so no percentage is invented. */}
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
              <div className="h-full w-2/5 animate-slide rounded-full bg-warn" />
            </div>
          </div>
        ) : (
          <p role="alert" className="mt-0.5 flex items-start gap-1 text-xs text-danger">
            <AlertIcon className="mt-px size-3.5 shrink-0" />
            {item.detail}
          </p>
        )}
      </div>
      {item.state === "failed" && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Dismiss ${item.name}`}
          className="shrink-0 rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
        >
          <CloseIcon />
        </button>
      )}
    </li>
  );
}

function ListSkeleton() {
  return (
    <ul aria-label="Loading documents" className="space-y-0.5">
      {[0, 1, 2].map((row) => (
        <li key={row} className="flex animate-pulse items-center gap-3 px-2 py-2">
          <span className="size-9 rounded-md bg-sunken" />
          <span className="flex-1 space-y-1.5">
            <span className="block h-3 w-3/4 rounded bg-sunken" />
            <span className="block h-2.5 w-1/3 rounded bg-sunken" />
          </span>
        </li>
      ))}
    </ul>
  );
}
