"use client";

import type { RefObject } from "react";
import type { AudienceMode, Citation } from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { CodeViewer } from "@/components/CodeViewer";
import { CodeChatPanel } from "@/components/CodeChatPanel";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import {
  CodeIcon,
  FolderIcon,
  GraphIcon,
  MessageSquareIcon,
} from "@/components/Icons";

export type InspectorTab = "code" | "files" | "graph" | "chat";

interface RightInspectorRailProps {
  rightTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  selectedCitation: Citation | null;
  citationKey: string;
  repoHtmlUrl: string;
  repoFullName: string;
  gitRef: string;
  language: "en" | "ar";
  audienceMode: AudienceMode;
  architectureMermaid?: string | null;
  effectiveFilePaths: string[];
  filteredFileTree: string[];
  fileFilter: string;
  onChangeFileFilter: (value: string) => void;
  fileTreeLoading: boolean;
  loadingFilePath: string | null;
  fileLoadError: string | null;
  onOpenRepoFile: (filePath: string) => void;
  onSelectChatCitation: (citation: Citation) => void;
  mountChat: boolean;
  fileFilterInputRef?: RefObject<HTMLInputElement | null>;
}

export function RightInspectorRail({
  rightTab,
  onChangeTab,
  selectedCitation,
  citationKey,
  repoHtmlUrl,
  repoFullName,
  gitRef,
  language,
  audienceMode,
  architectureMermaid,
  effectiveFilePaths,
  filteredFileTree,
  fileFilter,
  onChangeFileFilter,
  fileTreeLoading,
  loadingFilePath,
  fileLoadError,
  onOpenRepoFile,
  onSelectChatCitation,
  mountChat,
  fileFilterInputRef,
}: RightInspectorRailProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);

  const tabs: Array<{
    id: InspectorTab;
    label: string;
    shortcut: string;
    Icon: typeof CodeIcon;
  }> = [
    { id: "code", label: t.inspector.codeTab, shortcut: "1", Icon: CodeIcon },
    { id: "files", label: t.inspector.filesTab, shortcut: "2", Icon: FolderIcon },
    { id: "graph", label: t.inspector.graphTab, shortcut: "3", Icon: GraphIcon },
    { id: "chat", label: t.inspector.askTab, shortcut: "4", Icon: MessageSquareIcon },
  ];

  return (
    <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] flex-col overflow-hidden border-s border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:flex">
      {/* Flush Underline Tab Strip */}
      <div
        role="tablist"
        aria-label={t.inspector.tablistAria}
        className="grid h-11 shrink-0 grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]"
      >
        {tabs.map(({ id, label, shortcut, Icon }) => {
          const active = rightTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              title={`${label} (${shortcut})`}
              onClick={() => onChangeTab(id)}
              className={`inline-flex items-center justify-center gap-1 border-b-2 px-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[var(--accent-solid)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                }`}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Code Inspector */}
      <div
        role="tabpanel"
        className={
          rightTab === "code" ? "flex min-h-0 flex-1 flex-col" : "hidden"
        }
      >
        <div
          key={citationKey}
          className="animate-bw-fade-in flex min-h-0 flex-1 flex-col"
        >
          <CodeViewer
            citation={selectedCitation}
            repoHtmlUrl={repoHtmlUrl}
            gitRef={gitRef}
            isRtl={isRtl}
            compact
            fillHeight
          />
        </div>
      </div>

      {/* Tab 2: Interactive File Tree Explorer */}
      <div
        role="tabpanel"
        className={
          rightTab === "files"
            ? "flex min-h-0 flex-1 flex-col bg-[var(--bg-code)]"
            : "hidden"
        }
      >
        <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2.5">
          <input
            ref={fileFilterInputRef}
            type="search"
            value={fileFilter}
            onChange={(e) => onChangeFileFilter(e.target.value)}
            placeholder={t.inspector.filterPlaceholder}
            aria-label={t.inspector.filterAria}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--accent-solid)]"
          />
        </div>

        {fileLoadError && (
          <div className="shrink-0 border-b border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger-text)]">
            {fileLoadError}
          </div>
        )}

        <div dir="ltr" className="min-h-0 flex-1 overflow-y-auto py-1.5">
          {fileTreeLoading ? (
            <p
              dir={isRtl ? "rtl" : "ltr"}
              className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
            >
              {t.inspector.loadingFiles}
            </p>
          ) : filteredFileTree.length === 0 ? (
            <p
              dir={isRtl ? "rtl" : "ltr"}
              className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
            >
              {fileFilter.trim()
                ? t.inspector.noFilesMatch
                : t.inspector.noFilesAvailable}
            </p>
          ) : (
            <ul className="space-y-0.5 px-2">
              {filteredFileTree.map((path) => {
                const isSelected = selectedCitation?.filePath === path;
                const isLoadingThis = loadingFilePath === path;
                return (
                  <li key={path}>
                    <button
                      type="button"
                      disabled={loadingFilePath !== null}
                      onClick={() => onOpenRepoFile(path)}
                      title={path}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left font-mono text-[11.5px] transition-colors disabled:opacity-60 ${
                        isSelected
                          ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="min-w-0 truncate">{path}</span>
                      {isLoadingThis && (
                        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--accent-solid)]" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Tab 3: Architecture Graph */}
      <div
        role="tabpanel"
        className={
          rightTab === "graph" ? "flex min-h-0 flex-1 flex-col" : "hidden"
        }
      >
        {fileLoadError && (
          <div className="shrink-0 border-b border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger-text)]">
            {fileLoadError}
          </div>
        )}
        {architectureMermaid ? (
          <MermaidDiagram
            code={architectureMermaid}
            isRtl={isRtl}
            compact
            fillHeight
            filePaths={effectiveFilePaths}
            onSelectFile={onOpenRepoFile}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-[var(--text-muted)]">
            {t.inspector.noDiagram}
          </div>
        )}
      </div>

      {/* Tab 4: Ask Codebase (mounted only on desktop to prevent duplicate state) */}
      <div
        role="tabpanel"
        className={
          rightTab === "chat" ? "flex min-h-0 flex-1 flex-col" : "hidden"
        }
      >
        {mountChat && (
          <CodeChatPanel
            repoFullName={repoFullName}
            commitSha={gitRef}
            language={language}
            audienceMode={audienceMode}
            onSelectCitation={onSelectChatCitation}
            compact
          />
        )}
      </div>
    </aside>
  );
}
