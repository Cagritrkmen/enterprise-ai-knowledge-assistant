"use client";

import { useEffect, useState } from "react";
import { useConversation } from "@/lib/useConversation";
import { useDocuments } from "@/lib/useDocuments";
import { useSystemStatus } from "@/lib/useSystemStatus";
import { ApiStatus } from "./ApiStatus";
import { ChatPanel } from "./ChatPanel";
import { DocumentSidebar } from "./DocumentSidebar";
import { EvidencePanel } from "./EvidencePanel";
import { LogoIcon, MenuIcon, PanelIcon } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";

type Drawer = "documents" | "evidence" | null;

const isDesktop = () => window.matchMedia("(min-width: 1024px)").matches;

/**
 * Layout shell. It owns the three pieces of state that the panels share: system status,
 * the document library and the conversation. On large screens all three panels are visible
 * and the evidence panel can be collapsed; on small screens the side panels become drawers.
 */
export function Workspace() {
  const system = useSystemStatus();
  const library = useDocuments(system.kind === "online");
  const conversation = useConversation();
  const { turns } = conversation;

  const [activeTurnKey, setActiveTurnKey] = useState<number | null>(null);
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [evidenceCollapsed, setEvidenceCollapsed] = useState(false);

  const lastTurn = turns.length > 0 ? turns[turns.length - 1] : null;
  // The evidence panel follows the newest answer unless a citation of an older one is selected.
  const activeTurn = turns.find((turn) => turn.key === activeTurnKey) ?? lastTurn;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawer(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function ask(question: string) {
    setActiveTurnKey(null);
    setSelectedChunkId(null);
    void conversation.ask(question);
  }

  function newConversation() {
    conversation.reset();
    setActiveTurnKey(null);
    setSelectedChunkId(null);
    setDrawer(null);
  }

  function selectCitation(turnKey: number, chunkId: string) {
    setActiveTurnKey(turnKey);
    setSelectedChunkId(chunkId);
    setEvidenceCollapsed(false);
    // Open the drawer only where the evidence panel is not already on screen.
    if (!isDesktop()) setDrawer("evidence");
  }

  function openUpload() {
    if (!isDesktop()) setDrawer("documents");
    document.getElementById("document-upload")?.click();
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
          <span className="bg-brand flex size-8 shrink-0 items-center justify-center rounded-lg text-accent-contrast shadow-accent">
            <LogoIcon className="size-5" />
          </span>
          <h1 className="truncate text-[15px] font-semibold tracking-tight">Knowledge Assistant</h1>
          <span className="hidden rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent sm:block">
            Local · single user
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
          <DocumentSidebar library={library} system={system} onNewConversation={newConversation} />
        </aside>

        <main className="bg-stage min-w-0 flex-1">
          <ChatPanel
            turns={turns}
            isLoading={conversation.isLoading}
            offline={system.kind === "offline"}
            documentCount={library.state === "ready" ? library.documents.length : null}
            selectedChunkId={selectedChunkId}
            onAsk={ask}
            onStop={conversation.stop}
            onSelectCitation={selectCitation}
            onUploadClick={openUpload}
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
            selectedChunkId={selectedChunkId}
            onSelectCitation={setSelectedChunkId}
          />
        </aside>
      </div>
    </div>
  );
}
