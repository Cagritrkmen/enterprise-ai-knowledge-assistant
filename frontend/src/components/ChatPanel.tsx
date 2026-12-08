"use client";

import { useEffect, useRef, useState } from "react";
import type { Citation, MockExchange, Turn } from "@/lib/types";
import { AlertIcon, ArrowUpIcon, CheckIcon, CopyIcon, LogoIcon, StopIcon } from "./Icons";

interface ChatPanelProps {
  turns: Turn[];
  citations: Citation[];
  samples: MockExchange[];
  isStreaming: boolean;
  selectedCitationId: string | null;
  onAsk: (exchange: MockExchange) => void;
  onStop: () => void;
  onSelectCitation: (turnKey: number, citationId: string) => void;
}

export function ChatPanel({
  turns,
  citations,
  samples,
  isStreaming,
  selectedCitationId,
  onAsk,
  onStop,
  onSelectCitation,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest text in view while an answer streams in.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        {turns.length === 0 ? (
          <EmptyState samples={samples} onAsk={onAsk} />
        ) : (
          <ol className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-8">
            {turns.map((turn) => (
              <li key={turn.key} className="animate-rise space-y-4">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-accent-contrast">
                  <span className="sr-only">You asked: </span>
                  {turn.exchange.question}
                </p>
                <Answer
                  turn={turn}
                  citations={citations}
                  selectedCitationId={selectedCitationId}
                  onSelectCitation={onSelectCitation}
                />
              </li>
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-line bg-surface px-4 py-3">
        <div className="mx-auto max-w-3xl">
          {turns.length > 0 && samples.length > 0 && (
            <ul
              className="mb-2 flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none]"
              aria-label="Sample questions"
            >
              {samples.map((sample) => (
                <li key={sample.id} className="shrink-0">
                  <button
                    type="button"
                    disabled={isStreaming}
                    onClick={() => onAsk(sample)}
                    className="max-w-72 truncate rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sample.question}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={(event) => event.preventDefault()}
            className="flex items-end gap-2 rounded-2xl border border-line bg-canvas p-2"
          >
            <label htmlFor="question" className="sr-only">
              Ask a question about your documents
            </label>
            <textarea
              id="question"
              rows={1}
              disabled
              placeholder="Typing is enabled in Milestone 5"
              className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent px-2 py-1.5 text-sm placeholder:text-muted disabled:cursor-not-allowed"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-danger hover:text-danger"
              >
                <StopIcon className="size-3.5" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled
                aria-label="Send question"
                className="rounded-xl bg-accent p-2 text-accent-contrast disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUpIcon />
              </button>
            )}
          </form>
          <p className="mt-2 text-center text-[11px] text-muted">
            Mock preview: answers are static placeholders, not model output.
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  samples,
  onAsk,
}: {
  samples: MockExchange[];
  onAsk: (exchange: MockExchange) => void;
}) {
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-4 py-10 sm:px-8">
      <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <LogoIcon className="size-6" />
      </span>
      <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">
        Ask your documents
      </h2>
      <p className="mt-2 max-w-xl leading-relaxed text-muted">
        Answers are grounded in the documents you upload. Every claim links to the passage it
        came from, and the assistant declines when the evidence is not there.
      </p>

      <h3 className="mt-8 text-xs font-semibold uppercase tracking-wider text-muted">
        Sample questions · mock
      </h3>
      <ul className="mt-3 grid gap-2">
        {samples.map((sample) => (
          <li key={sample.id}>
            <button
              type="button"
              onClick={() => onAsk(sample)}
              className="group flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-accent"
            >
              <span className="text-sm">{sample.question}</span>
              <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-xs text-muted group-hover:bg-accent-soft group-hover:text-accent">
                {sample.abstained ? "No evidence" : `${sample.citationIds.length} sources`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface AnswerProps {
  turn: Turn;
  citations: Citation[];
  selectedCitationId: string | null;
  onSelectCitation: (turnKey: number, citationId: string) => void;
}

function Answer({ turn, citations, selectedCitationId, onSelectCitation }: AnswerProps) {
  const [copied, setCopied] = useState(false);
  const { exchange } = turn;
  const finished = turn.state !== "streaming";

  // Reveal the answer up to `turn.shown` characters, segment by segment.
  let remaining = turn.shown;
  const visible = exchange.segments.flatMap((segment) => {
    if (remaining <= 0) return [];
    const text = segment.text.slice(0, remaining);
    remaining -= text.length;
    return [{ ...segment, text, complete: text.length === segment.text.length }];
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(exchange.segments.map((s) => s.text).join(""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be denied; the text can still be selected manually.
    }
  }

  return (
    <div className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"
      >
        <LogoIcon />
      </span>

      <div className="min-w-0 flex-1">
        {exchange.abstained && (
          <p className="mb-2 flex w-fit items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn">
            <AlertIcon className="size-3.5" />
            Not enough evidence to answer
          </p>
        )}

        {/* Plain text nodes: React escapes them, so document content cannot inject HTML. */}
        <p className="text-[15px] leading-7" aria-live="polite" aria-busy={!finished}>
          <span className="sr-only">Assistant: </span>
          {visible.map((segment, index) => {
            const number = segment.citationId
              ? exchange.citationIds.indexOf(segment.citationId) + 1
              : 0;
            const citation = citations.find((c) => c.id === segment.citationId);
            return (
              <span key={index}>
                {segment.text}
                {segment.complete && citation && (
                  <button
                    type="button"
                    onClick={() => onSelectCitation(turn.key, citation.id)}
                    aria-label={`Source ${number}: ${citation.documentName}, page ${citation.page}`}
                    aria-pressed={citation.id === selectedCitationId}
                    className={`mx-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded px-1 align-[2px] text-[11px] font-semibold ${
                      citation.id === selectedCitationId
                        ? "bg-accent text-accent-contrast"
                        : "bg-accent-soft text-accent hover:bg-accent hover:text-accent-contrast"
                    }`}
                  >
                    {number}
                  </button>
                )}
              </span>
            );
          })}
          {!finished && (
            <span
              aria-hidden="true"
              className="ml-0.5 inline-block h-4 w-[2px] animate-caret bg-accent align-[-2px]"
            />
          )}
        </p>

        {finished && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {exchange.citationIds.map((id, index) => {
              const citation = citations.find((c) => c.id === id);
              if (!citation) return null;
              const selected = id === selectedCitationId;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectCitation(turn.key, id)}
                  className={`flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${
                    selected
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface text-muted hover:border-accent hover:text-accent"
                  }`}
                >
                  <span className="font-semibold">{index + 1}</span>
                  <span className="truncate">{citation.documentName}</span>
                  <span className="shrink-0">p. {citation.page}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted hover:bg-sunken hover:text-ink"
            >
              {copied ? <CheckIcon className="size-3.5 text-ok" /> : <CopyIcon className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>

            {turn.state === "stopped" && (
              <span className="text-xs text-muted">Stopped before the answer finished</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
