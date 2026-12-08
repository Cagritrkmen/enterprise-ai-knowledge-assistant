"use client";

import { useEffect, useState } from "react";
import { mockCitations, mockDocuments, mockExchanges } from "@/lib/mock-data";
import type { MockExchange, Turn } from "@/lib/types";
import { useSystemStatus } from "@/lib/useSystemStatus";
import { ApiStatus } from "./ApiStatus";
import { ChatPanel } from "./ChatPanel";
import { DocumentSidebar } from "./DocumentSidebar";
import { EvidencePanel } from "./EvidencePanel";
import { LogoIcon, MenuIcon, PanelIcon } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";

type Drawer = "documents" | "evidence" | null;

// Mock streaming speed: characters revealed per tick.
const TICK_MS = 20;
const CHARS_PER_TICK = 3;

const answerLength = (exchange: MockExchange) =>
  exchange.segments.reduce((total, segment) => total + segment.text.length, 0);

/**
 * Layout shell and conversation state. On large screens all three panels are visible and the
 * evidence panel can be collapsed; on small screens the side panels become slide-in drawers.
 */
export function Workspace() {
  const system = useSystemStatus();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activeTurnKey, setActiveTurnKey] = useState<number | null>(null);
  const [selectedCitationId, setSelectedCitationId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [evidenceCollapsed, setEvidenceCollapsed] = useState(false);

  const lastTurn = turns.length > 0 ? turns[turns.length - 1] : null;
  const isStreaming = lastTurn?.state === "streaming";
  const activeTurn = turns.find((turn) => turn.key === activeTurnKey) ?? lastTurn;
  const askedIds = new Set(turns.map((turn) => turn.exchange.id));
  const samples = mockExchanges.filter((exchange) => !askedIds.has(exchange.id));

  // Simulated token streaming: reveal a few more characters of the last answer on every tick.
  useEffect(() => {
    if (!isStreaming) return;
    const timer = setInterval(() => {
      setTurns((previous) => {
        const last = previous[previous.length - 1];
        if (!last || last.state !== "streaming") return previous;
        const total = answerLength(last.exchange);
        const shown = Math.min(total, last.shown + CHARS_PER_TICK);
        const next: Turn = { ...last, shown, state: shown >= total ? "done" : "streaming" };
        return [...previous.slice(0, -1), next];
      });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [isStreaming]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawer(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function ask(exchange: MockExchange) {
    if (isStreaming) return;
    setTurns((previous) => [
      ...previous,
      { key: previous.length, exchange, shown: 0, state: "streaming" },
    ]);
    setActiveTurnKey(null);
    setSelectedCitationId(null);
  }

  function stop() {
    setTurns((previous) =>
      previous.map((turn) => (turn.state === "streaming" ? { ...turn, state: "stopped" } : turn)),
    );
  }

  function newConversation() {
    setTurns([]);
    setActiveTurnKey(null);
    setSelectedCitationId(null);
    setDrawer(null);
  }

  function selectCitation(turnKey: number, citationId: string) {
    setActiveTurnKey(turnKey);
    setSelectedCitationId(citationId);
    setEvidenceCollapsed(false);
    // Open the drawer only where the evidence panel is not already on screen.
    if (!window.matchMedia("(min-width: 1024px)").matches) setDrawer("evidence");
  }

  const iconButton = "rounded-md border border-line bg-surface p-2 text-muted hover:text-ink";
  const panelBase =
    "fixed inset-y-0 z-30 w-80 max-w-[85vw] bg-surface transition-transform duration-200 lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:transition-none";

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className={`${iconButton} lg:hidden`}
            aria-label="Open documents"
            aria-expanded={drawer === "documents"}
            aria-controls="documents-panel"
            onClick={() => setDrawer("documents")}
          >
            <MenuIcon />
          </button>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast">
            <LogoIcon className="size-5" />
          </span>
          <h1 className="truncate text-[15px] font-semibold tracking-tight">Knowledge Assistant</h1>
          <span className="hidden rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn sm:block">
            Mock data
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ApiStatus status={system} />
          <ThemeToggle />
          <button
            type="button"
            className={`${iconButton} lg:hidden`}
            aria-label="Open evidence"
            aria-expanded={drawer === "evidence"}
            aria-controls="evidence-panel"
            onClick={() => setDrawer("evidence")}
          >
            <PanelIcon />
          </button>
          <button
            type="button"
            className={`${iconButton} hidden lg:block`}
            aria-label={evidenceCollapsed ? "Show evidence panel" : "Hide evidence panel"}
            title={evidenceCollapsed ? "Show evidence" : "Hide evidence"}
            aria-expanded={!evidenceCollapsed}
            aria-controls="evidence-panel"
            onClick={() => setEvidenceCollapsed((value) => !value)}
          >
            <PanelIcon />
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {drawer && (
          <button
            type="button"
            aria-label="Close panel"
            className="fixed inset-0 z-20 bg-black/40 lg:hidden"
            onClick={() => setDrawer(null)}
          />
        )}

        <aside
          id="documents-panel"
          aria-label="Documents"
          className={`${panelBase} left-0 border-r border-line lg:w-72 ${
            drawer === "documents" ? "translate-x-0" : "invisible -translate-x-full lg:visible"
          }`}
        >
          <DocumentSidebar
            documents={mockDocuments}
            system={system}
            onNewConversation={newConversation}
          />
        </aside>

        <main className="min-w-0 flex-1">
          <ChatPanel
            turns={turns}
            citations={mockCitations}
            samples={samples}
            isStreaming={isStreaming}
            selectedCitationId={selectedCitationId}
            onAsk={ask}
            onStop={stop}
            onSelectCitation={selectCitation}
          />
        </main>

        <aside
          id="evidence-panel"
          aria-label="Evidence"
          className={`${panelBase} right-0 border-l border-line lg:w-96 ${
            drawer === "evidence" ? "translate-x-0" : "invisible translate-x-full lg:visible"
          } ${evidenceCollapsed ? "lg:hidden" : ""}`}
        >
          <EvidencePanel
            turn={activeTurn}
            citations={mockCitations}
            selectedCitationId={selectedCitationId}
            onSelectCitation={setSelectedCitationId}
          />
        </aside>
      </div>
    </div>
  );
}
