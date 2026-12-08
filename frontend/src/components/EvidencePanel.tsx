"use client";

import { useEffect } from "react";
import type { Citation, Turn } from "@/lib/types";
import { AlertIcon, QuoteIcon } from "./Icons";

interface EvidencePanelProps {
  /** The turn whose sources are shown, or null before the first question. */
  turn: Turn | null;
  citations: Citation[];
  selectedCitationId: string | null;
  onSelectCitation: (id: string) => void;
}

export function EvidencePanel({
  turn,
  citations,
  selectedCitationId,
  onSelectCitation,
}: EvidencePanelProps) {
  // Bring the passage into view when its marker is clicked in the answer.
  useEffect(() => {
    if (selectedCitationId) {
      document
        .getElementById(`evidence-${selectedCitationId}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedCitationId]);

  const sources = turn
    ? turn.exchange.citationIds.flatMap((id) => citations.find((c) => c.id === id) ?? [])
    : [];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Evidence</h2>
          {sources.length > 0 && (
            <span className="rounded-full bg-sunken px-2 py-0.5 text-xs tabular-nums text-muted">
              {sources.length}
            </span>
          )}
        </div>
        <p className="mt-2 line-clamp-2 text-sm">
          {turn ? turn.exchange.question : "The passages behind an answer appear here."}
        </p>
      </div>

      {!turn && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-xl bg-sunken text-muted">
            <QuoteIcon className="size-5" />
          </span>
          <p className="text-sm text-muted">
            Ask a question to see which passages were retrieved and how closely each one matches.
          </p>
        </div>
      )}

      {turn && sources.length === 0 && (
        <div className="m-4 rounded-xl border border-line bg-warn-soft p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-warn">
            <AlertIcon />
            No supporting passage
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Nothing in the indexed documents was relevant enough, so the assistant declined
            instead of guessing.
          </p>
        </div>
      )}

      {sources.length > 0 && (
        <ol className="flex-1 space-y-3 overflow-y-auto p-4">
          {sources.map((citation, index) => {
            const selected = citation.id === selectedCitationId;
            return (
              <li key={citation.id} id={`evidence-${citation.id}`} className="animate-rise">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectCitation(citation.id)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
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
                      {citation.documentName}
                    </span>
                    <span className="shrink-0 text-xs text-muted">Page {citation.page}</span>
                  </span>

                  <span className="mt-3 block border-l-2 border-accent pl-3 text-sm leading-relaxed">
                    {citation.excerpt}
                  </span>

                  <span className="mt-3 flex items-center gap-2 text-xs text-muted">
                    Similarity
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${Math.round(citation.score * 100)}%` }}
                      />
                    </span>
                    <span className="font-mono tabular-nums">{citation.score.toFixed(2)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
