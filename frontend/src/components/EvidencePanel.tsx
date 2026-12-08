"use client";

import { useEffect } from "react";
import type { AbstainReason, Turn } from "@/lib/types";
import { AlertIcon, QuoteIcon } from "./Icons";

interface EvidencePanelProps {
  /** The turn whose sources are shown, or null before the first question. */
  turn: Turn | null;
  selectedChunkId: string | null;
  onSelectCitation: (chunkId: string) => void;
}

const ABSTAIN_DETAIL: Record<AbstainReason, string> = {
  no_sources: "The search returned no passage, so the model was not asked at all.",
  model_declined:
    "Passages were retrieved, but the model reported that they do not answer the question. The assistant declined instead of guessing.",
  no_valid_citations:
    "The model's answer cited no passage that was actually retrieved. The server withheld it, because an answer without a verifiable source cannot be checked.",
};

export function EvidencePanel({ turn, selectedChunkId, onSelectCitation }: EvidencePanelProps) {
  // Bring the passage into view when its marker is clicked in the answer.
  useEffect(() => {
    if (selectedChunkId) {
      document.getElementById(`evidence-${selectedChunkId}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedChunkId]);

  const response = turn?.state === "done" ? turn.response : null;
  const sources = response?.citations ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Evidence</h2>
          {sources.length > 0 && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium tabular-nums text-accent">
              {sources.length}
            </span>
          )}
        </div>
        <p className="mt-2 line-clamp-2 text-sm">
          {turn ? turn.question : "The passages behind an answer appear here."}
        </p>
      </div>

      {(!turn || turn.state === "error" || turn.state === "cancelled") && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <QuoteIcon className="size-5" />
          </span>
          <p className="text-sm text-muted">
            {turn
              ? "No evidence to show, because this question did not get an answer."
              : "Ask a question to see which passages the answer cites and how closely each one matches."}
          </p>
        </div>
      )}

      {turn?.state === "loading" && (
        <ul aria-label="Loading evidence" className="space-y-3 p-4">
          {[0, 1].map((row) => (
            <li key={row} className="animate-pulse space-y-2.5 rounded-xl border border-line p-3">
              <span className="block h-3 w-2/3 rounded bg-sunken" />
              <span className="block h-2.5 w-full rounded bg-sunken" />
              <span className="block h-2.5 w-5/6 rounded bg-sunken" />
            </li>
          ))}
        </ul>
      )}

      {response?.abstained && (
        <div className="m-4 rounded-xl border border-line bg-warn-soft p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-warn">
            <AlertIcon />
            No supporting passage
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {ABSTAIN_DETAIL[response.abstain_reason ?? "model_declined"]}
          </p>
          <p className="mt-2 text-xs text-muted">
            Passages read: <span className="tabular-nums">{response.retrieved_count}</span>
          </p>
        </div>
      )}

      {sources.length > 0 && (
        <>
          <ol className="flex-1 space-y-3 overflow-y-auto p-4">
            {sources.map((citation, index) => {
              const selected = citation.chunk_id === selectedChunkId;
              return (
                <li key={citation.chunk_id} id={`evidence-${citation.chunk_id}`} className="animate-rise">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectCitation(citation.chunk_id)}
                    className={`w-full rounded-2xl border p-3.5 text-left shadow-card transition-colors ${
                      selected
                        ? "border-accent bg-accent-soft"
                        : "border-line bg-surface hover:border-accent"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`flex size-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold ${
                          selected ? "bg-accent text-accent-contrast" : "bg-accent-soft text-accent"
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {citation.filename}
                      </span>
                      <span className="shrink-0 text-xs text-muted">Page {citation.page}</span>
                    </span>

                    {/* Document text is untrusted: it is rendered as a text node, never as HTML. */}
                    <span className="mt-3 block whitespace-pre-wrap border-l-2 border-accent pl-3 text-sm leading-relaxed">
                      {citation.text}
                    </span>

                    <span className="mt-3 flex items-center gap-2 text-xs text-muted">
                      Similarity
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                        <span
                          className="bg-brand block h-full rounded-full"
                          style={{ width: `${Math.round(Math.max(0, Math.min(1, citation.score)) * 100)}%` }}
                        />
                      </span>
                      <span className="font-mono tabular-nums">{citation.score.toFixed(2)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
            These are the passages the answer cites, out of {response?.retrieved_count} read. A
            citation shows where a claim came from; it does not prove the claim is right.
          </p>
        </>
      )}
    </div>
  );
}
