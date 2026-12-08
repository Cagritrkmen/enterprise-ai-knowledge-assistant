"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MAX_QUESTION_LENGTH } from "@/lib/api";
import type { AbstainReason, AskResponse, Turn } from "@/lib/types";
import {
  AlertIcon,
  ArrowUpIcon,
  CheckIcon,
  CopyIcon,
  LogoIcon,
  RefreshIcon,
  StopIcon,
  UploadIcon,
} from "./Icons";

/** Questions that the files in `sample_docs/` can answer; the last one they cannot. */
const EXAMPLE_QUESTIONS = [
  "How many days of annual leave do new employees get?",
  "What security rules apply when I work remotely?",
  "What is the vesting schedule for stock options?",
];

interface ChatPanelProps {
  turns: Turn[];
  isLoading: boolean;
  offline: boolean;
  /** null while the document list is still loading. */
  documentCount: number | null;
  selectedChunkId: string | null;
  onAsk: (question: string) => void;
  onStop: () => void;
  onSelectCitation: (turnKey: number, chunkId: string) => void;
  onUploadClick: () => void;
}

export function ChatPanel({
  turns,
  isLoading,
  offline,
  documentCount,
  selectedChunkId,
  onAsk,
  onStop,
  onSelectCitation,
  onUploadClick,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        {turns.length === 0 ? (
          <EmptyState
            offline={offline}
            documentCount={documentCount}
            onAsk={onAsk}
            onUploadClick={onUploadClick}
          />
        ) : (
          <ol className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-8">
            {turns.map((turn) => (
              <li key={turn.key} className="animate-rise space-y-4">
                <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-accent-contrast">
                  <span className="sr-only">You asked: </span>
                  {turn.question}
                </p>
                <Reply
                  turn={turn}
                  canRetry={!isLoading}
                  selectedChunkId={selectedChunkId}
                  onRetry={() => onAsk(turn.question)}
                  onSelectCitation={onSelectCitation}
                />
              </li>
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <Composer isLoading={isLoading} offline={offline} onAsk={onAsk} onStop={onStop} />
    </div>
  );
}

function Composer({
  isLoading,
  offline,
  onAsk,
  onStop,
}: Pick<ChatPanelProps, "isLoading" | "offline" | "onAsk" | "onStop">) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0 && !isLoading && !offline;

  // Grow the textarea with its content, up to a few lines.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }, [text]);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    onAsk(text);
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a line. `isComposing` protects IME input.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="border-t border-line bg-surface px-4 py-3">
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={submit}
          className="flex items-end gap-2 rounded-2xl border border-line bg-canvas p-2 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent"
        >
          <label htmlFor="question" className="sr-only">
            Ask a question about your documents
          </label>
          <textarea
            id="question"
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={MAX_QUESTION_LENGTH}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={offline ? "The backend is offline" : "Ask a question about your documents"}
            className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm placeholder:text-muted"
          />
          {isLoading ? (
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
              disabled={!canSend}
              aria-label="Send question"
              className="rounded-xl bg-accent p-2 text-accent-contrast disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUpIcon />
            </button>
          )}
        </form>
        <p className="mt-2 flex justify-between gap-3 text-[11px] text-muted">
          <span>Answers come from a local model and can be wrong. Check the cited passages.</span>
          {text.length > MAX_QUESTION_LENGTH * 0.8 && (
            <span className="shrink-0 tabular-nums">
              {text.length} / {MAX_QUESTION_LENGTH}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function EmptyState({
  offline,
  documentCount,
  onAsk,
  onUploadClick,
}: Pick<ChatPanelProps, "offline" | "documentCount" | "onAsk" | "onUploadClick">) {
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-4 py-10 sm:px-8">
      <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <LogoIcon className="size-6" />
      </span>
      <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Ask your documents</h2>
      <p className="mt-2 max-w-xl leading-relaxed text-muted">
        Answers are grounded in the documents you upload. Every claim links to the passage it
        came from, and the assistant declines when the evidence is not there.
      </p>

      {offline && (
        <p className="mt-8 flex items-start gap-2 rounded-xl border border-line bg-danger-soft p-4 text-sm text-danger">
          <AlertIcon className="mt-0.5 shrink-0" />
          The backend is not reachable. Start it on port 8000; this page reconnects by itself.
        </p>
      )}

      {!offline && documentCount === 0 && (
        <div className="mt-8 rounded-xl border border-dashed border-line bg-surface p-5">
          <p className="font-medium">Start by adding a document</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Nothing is indexed yet, so there is nothing to answer from. The repository includes
            sample files in <code className="font-mono text-[13px]">sample_docs/</code>.
          </p>
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-4 flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-contrast hover:opacity-90"
          >
            <UploadIcon />
            Upload documents
          </button>
        </div>
      )}

      {!offline && documentCount !== null && documentCount > 0 && (
        <>
          <h3 className="mt-8 text-xs font-semibold uppercase tracking-wider text-muted">
            Examples for the sample documents
          </h3>
          <ul className="mt-3 grid gap-2">
            {EXAMPLE_QUESTIONS.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  onClick={() => onAsk(question)}
                  className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-left text-sm hover:border-accent"
                >
                  {question}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const ABSTAIN_TEXT: Record<AbstainReason, string> = {
  no_sources: "No passage was retrieved for this question. Check that documents are indexed.",
  model_declined:
    "The retrieved passages do not contain an answer to this question, so I am not going to guess. Try rephrasing it, or upload the document that covers it.",
  no_valid_citations:
    "The model produced an answer but did not back it with any of the retrieved passages, so it was withheld.",
};

interface ReplyProps {
  turn: Turn;
  canRetry: boolean;
  selectedChunkId: string | null;
  onRetry: () => void;
  onSelectCitation: (turnKey: number, chunkId: string) => void;
}

function Reply({ turn, canRetry, selectedChunkId, onRetry, onSelectCitation }: ReplyProps) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"
      >
        <LogoIcon />
      </span>

      <div className="min-w-0 flex-1" aria-live="polite" aria-busy={turn.state === "loading"}>
        {turn.state === "loading" && (
          <div role="status" className="space-y-2.5 pt-1.5">
            <p className="text-sm text-muted">Searching your documents and writing an answer…</p>
            <div className="animate-pulse space-y-2" aria-hidden="true">
              <div className="h-3 w-11/12 rounded bg-sunken" />
              <div className="h-3 w-8/12 rounded bg-sunken" />
            </div>
          </div>
        )}

        {turn.state === "cancelled" && (
          <p className="pt-1 text-sm text-muted">Stopped before an answer arrived.</p>
        )}

        {turn.state === "error" && (
          <div role="alert" className="rounded-xl border border-line bg-danger-soft p-3.5">
            <p className="flex items-center gap-2 text-sm font-medium text-danger">
              <AlertIcon />
              The question could not be answered
            </p>
            <p className="mt-1 text-sm text-muted">{turn.message}</p>
          </div>
        )}

        {turn.state === "done" && (
          <Answer
            turnKey={turn.key}
            response={turn.response}
            seconds={turn.seconds}
            selectedChunkId={selectedChunkId}
            onSelectCitation={onSelectCitation}
          />
        )}

        {(turn.state === "error" || turn.state === "cancelled") && (
          <button
            type="button"
            disabled={!canRetry}
            onClick={onRetry}
            className="mt-3 flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs text-muted hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshIcon className="size-3.5" />
            Ask again
          </button>
        )}
      </div>
    </div>
  );
}

const MARKER = /\[(\d+)\]/g;

/** Split "Leave is 14 days [2]." into text parts and the citation numbers between them. */
function splitAnswer(answer: string): { text: string; marker: number | null }[] {
  const parts: { text: string; marker: number | null }[] = [];
  let position = 0;
  for (const match of answer.matchAll(MARKER)) {
    parts.push({ text: answer.slice(position, match.index), marker: Number(match[1]) });
    position = match.index + match[0].length;
  }
  if (position < answer.length) parts.push({ text: answer.slice(position), marker: null });
  return parts;
}

interface AnswerProps {
  turnKey: number;
  response: AskResponse;
  seconds: number;
  selectedChunkId: string | null;
  onSelectCitation: (turnKey: number, chunkId: string) => void;
}

function Answer({ turnKey, response, seconds, selectedChunkId, onSelectCitation }: AnswerProps) {
  const [copied, setCopied] = useState(false);
  const { citations } = response;

  async function copy() {
    try {
      await navigator.clipboard.writeText(response.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be denied; the text can still be selected manually.
    }
  }

  if (response.abstained) {
    return (
      <>
        <p className="mb-2 flex w-fit items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn">
          <AlertIcon className="size-3.5" />
          Not enough evidence to answer
        </p>
        <p className="text-[15px] leading-7">
          <span className="sr-only">Assistant: </span>
          {ABSTAIN_TEXT[response.abstain_reason ?? "model_declined"]}
        </p>
        <Meta response={response} seconds={seconds} />
      </>
    );
  }

  return (
    <>
      {/* Plain text nodes: React escapes them, so document or model text cannot inject HTML. */}
      <p className="whitespace-pre-wrap text-[15px] leading-7">
        <span className="sr-only">Assistant: </span>
        {splitAnswer(response.answer).map((part, index) => {
          // The model's source numbers can have gaps (for example [2] and [5]), so the UI
          // renumbers them 1, 2, 3 in the order the evidence panel lists them.
          const position = citations.findIndex((citation) => citation.marker === part.marker);
          const citation = citations[position];
          return (
            <span key={index}>
              {part.text}
              {citation && (
                <button
                  type="button"
                  onClick={() => onSelectCitation(turnKey, citation.chunk_id)}
                  aria-label={`Source ${position + 1}: ${citation.filename}, page ${citation.page}`}
                  aria-pressed={citation.chunk_id === selectedChunkId}
                  className={`mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded px-1 align-[2px] text-[11px] font-semibold ${
                    citation.chunk_id === selectedChunkId
                      ? "bg-accent text-accent-contrast"
                      : "bg-accent-soft text-accent hover:bg-accent hover:text-accent-contrast"
                  }`}
                >
                  {position + 1}
                </button>
              )}
            </span>
          );
        })}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {citations.map((citation, index) => {
          const selected = citation.chunk_id === selectedChunkId;
          return (
            <button
              key={citation.chunk_id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectCitation(turnKey, citation.chunk_id)}
              className={`flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${
                selected
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-surface text-muted hover:border-accent hover:text-accent"
              }`}
            >
              <span className="font-semibold">{index + 1}</span>
              <span className="truncate">{citation.filename}</span>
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
      </div>
      <Meta response={response} seconds={seconds} />
    </>
  );
}

/** Measured values for this answer: which model ran, how long it took, how much was read. */
function Meta({ response, seconds }: { response: AskResponse; seconds: number }) {
  return (
    <p className="mt-2 text-[11px] text-muted">
      <span className="font-mono">{response.model}</span> · {seconds.toFixed(1)} s ·{" "}
      {response.retrieved_count} {response.retrieved_count === 1 ? "passage" : "passages"} read
    </p>
  );
}
