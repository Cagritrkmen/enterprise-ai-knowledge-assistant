"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, askQuestion } from "./api";
import type { Turn } from "./types";

/**
 * Conversation state backed by `POST /ask`. Each question is answered on its own: the
 * backend keeps no history, so earlier turns are only kept here for display.
 */
export function useConversation() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const controller = useRef<AbortController | null>(null);
  const nextKey = useRef(0);

  const isLoading = turns.some((turn) => turn.state === "loading");

  const ask = useCallback(async (text: string) => {
    const question = text.trim();
    if (!question || controller.current) return;

    const key = nextKey.current++;
    const replace = (next: Turn) =>
      setTurns((all) => all.map((turn) => (turn.key === key ? next : turn)));
    const abort = new AbortController();
    controller.current = abort;
    setTurns((all) => [...all, { key, question, state: "loading" }]);

    const started = performance.now();
    try {
      const response = await askQuestion(question, abort.signal);
      const seconds = (performance.now() - started) / 1000;
      replace({ key, question, state: "done", response, seconds });
    } catch (error) {
      if (abort.signal.aborted) {
        replace({ key, question, state: "cancelled" });
      } else {
        const message = error instanceof ApiError ? error.message : "Something went wrong.";
        replace({ key, question, state: "error", message });
      }
    } finally {
      // A reset may already have started a new request with its own controller.
      if (controller.current === abort) controller.current = null;
    }
  }, []);

  /** Stops waiting for the answer. The model may still finish generating on the server. */
  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setTurns([]);
  }, []);

  // Do not leave a request running after the page is closed.
  useEffect(() => () => controller.current?.abort(), []);

  return { turns, isLoading, ask, stop, reset };
}
