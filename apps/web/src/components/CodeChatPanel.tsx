"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type {
  AudienceMode,
  ChatMessage,
  ChatStreamEvent,
  Citation,
} from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import {
  AlertTriangleIcon,
  CodeIcon,
  MessageSquareIcon,
  SendIcon,
  ShieldCheckIcon,
  SquareStopIcon,
  TrashIcon,
} from "@/components/Icons";
import {
  localizeApiErrorMessage,
  readStoredByokApiKey,
} from "@/lib/localize-error";

interface CodeChatPanelProps {
  repoFullName: string;
  commitSha: string;
  language: "en" | "ar";
  audienceMode: AudienceMode;
  onSelectCitation: (citation: Citation) => void;
  compact?: boolean;
}

interface UiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  streaming?: boolean;
}

function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function renderInlineCode(text: string, keyPrefix: string) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          dir="ltr"
          className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

function renderFormattedContent(text: string) {
  const tokens = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          dir="ltr"
          className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      const inner = token.slice(2, -2);
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {renderInlineCode(inner, `b-${idx}`)}
        </strong>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

export function CodeChatPanel({
  repoFullName,
  commitSha,
  language,
  audienceMode,
  onSelectCitation,
  compact = false,
}: CodeChatPanelProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);
  const starterChips = t.chat.starterPrompts[audienceMode];

  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<UiChatMessage[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setInput("");
    setIsStreaming(false);
    setError(null);
  }, [repoFullName, commitSha, language, audienceMode]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (messages.length === 0 && !error) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, error]);

  const handleStop = useCallback(() => {
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
    setIsStreaming(false);
    setMessages((prev) =>
      prev
        .map((m) => (m.streaming ? { ...m, streaming: false } : m))
        .filter((m) => m.role !== "assistant" || m.content.trim().length > 0)
    );
  }, []);

  const handleClear = useCallback(() => {
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
    setMessages([]);
    setError(null);
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isStreaming) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMessage: UiChatMessage = {
        id: createMessageId(),
        role: "user",
        content: trimmed,
      };
      const assistantId = createMessageId();
      const assistantPlaceholder: UiChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        streaming: true,
      };

      const historyForApi: ChatMessage[] = [
        ...messagesRef.current
          .filter((m) => m.content.trim().length > 0)
          .map(
            (m): ChatMessage => ({
              role: m.role,
              content: m.content.slice(0, 2000),
            })
          ),
        { role: "user" as const, content: trimmed.slice(0, 2000) },
      ].slice(-12);

      setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
      setInput("");
      setError(null);
      setIsStreaming(true);

      const apiKey = readStoredByokApiKey();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) {
        headers["x-gemini-api-key"] = apiKey;
      }

      let receivedTerminal = false;

      const processLine = (rawLine: string) => {
        if (abortRef.current !== controller) return;
        const line = rawLine.trim();
        if (!line) return;

        let event: ChatStreamEvent;
        try {
          event = JSON.parse(line) as ChatStreamEvent;
        } catch {
          return;
        }

        if (event.type === "delta") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: `${m.content}${event.text}` }
                : m
            )
          );
          return;
        }

        if (event.type === "citations") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, citations: event.citations } : m
            )
          );
          return;
        }

        if (event.type === "done") {
          receivedTerminal = true;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, streaming: false } : m
            )
          );
          return;
        }

        if (event.type === "error") {
          receivedTerminal = true;
          setError(localizeApiErrorMessage(event.message, event.code, isRtl));
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === assistantId ? { ...m, streaming: false } : m
              )
              .filter(
                (m) => m.id !== assistantId || m.content.trim().length > 0
              )
          );
        }
      };

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            repoUrl: repoFullName,
            commitSha,
            language,
            audienceMode,
            messages: historyForApi,
          }),
          signal: controller.signal,
        });

        if (abortRef.current !== controller) return;

        if (!response.ok || !response.body) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string;
            code?: string;
          } | null;
          const rawMessage =
            payload?.error ?? "Failed to start repository chat.";
          setError(localizeApiErrorMessage(rawMessage, payload?.code, isRtl));
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (abortRef.current !== controller) break;

          if (value) {
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              processLine(line);
            }
          }

          if (done) {
            buffer += decoder.decode();
            if (buffer.trim()) {
              processLine(buffer);
            }
            if (!receivedTerminal && abortRef.current === controller) {
              setError(t.chat.connectionInterrupted);
            }
            break;
          }
        }
      } catch (err) {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          localizeApiErrorMessage(
            "Unexpected network error while streaming answer.",
            undefined,
            isRtl
          )
        );
        setMessages((prev) =>
          prev.filter(
            (m) => m.id !== assistantId || m.content.trim().length > 0
          )
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsStreaming(false);
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === assistantId ? { ...m, streaming: false } : m
              )
              .filter(
                (m) => m.id !== assistantId || m.content.trim().length > 0
              )
          );
        }
      }
    },
    [
      audienceMode,
      commitSha,
      isRtl,
      isStreaming,
      language,
      repoFullName,
      t.chat.connectionInterrupted,
    ]
  );

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="flex h-full min-h-0 flex-col bg-[var(--bg-sidebar)]"
    >
      {/* Slim Header Bar */}
      {(!compact || messages.length > 0) && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <MessageSquareIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span className="truncate text-xs font-medium text-[var(--text-secondary)]">
              {t.chat.headerTitle}
            </span>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t.chat.clearAria}
              title={t.chat.clearAria}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <TrashIcon className="h-3 w-3" />
              <span>{t.chat.clear}</span>
            </button>
          )}
        </div>
      )}

      {/* Scrollable Message Area */}
      <div
        ref={messagesContainerRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 ? (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t.chat.emptyTitle}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t.chat.emptyDescription}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t.chat.suggestedQuestions}
              </p>
              <div className="flex flex-col gap-1.5">
                {starterChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => void sendMessage(chip)}
                    className={`w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3 py-2.5 text-xs leading-snug text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/65 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 ${
                      isRtl ? "text-right" : "text-left"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[90%] rounded-xl border border-[var(--accent-solid)]/35 bg-[var(--accent-soft)] px-3.5 py-2 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                      <div className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4 text-[12.5px] leading-[1.7] text-[var(--text-secondary)] last:border-b-0 last:pb-0"
                >
                  {msg.content ? (
                    <div className="whitespace-pre-wrap break-words">
                      {renderFormattedContent(msg.content)}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 py-0.5 text-[var(--text-muted)]">
                      <span className="animate-bw-pulse-dot h-2 w-2 rounded-full bg-[var(--accent-solid)]" />
                      <span>{t.chat.searchingFiles}</span>
                    </div>
                  )}

                  {/* Verified Citation Pills */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--verified-text)]">
                        <ShieldCheckIcon className="h-3 w-3 shrink-0" />
                        <span>{t.chat.verifiedCitations}</span>
                      </p>
                      <div dir="ltr" className="flex flex-wrap gap-1.5">
                        {msg.citations.map((citation, idx) => (
                          <button
                            key={`${citation.filePath}-${citation.startLine}-${idx}`}
                            type="button"
                            onClick={() => onSelectCitation(citation)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[10.5px] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-solid)] hover:bg-[var(--accent-soft)]"
                          >
                            <CodeIcon className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                            <span className="truncate">
                              {citation.filePath}#L{citation.startLine}
                              {citation.endLine > citation.startLine
                                ? `-L${citation.endLine}`
                                : ""}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] p-3 text-xs leading-relaxed text-[var(--danger-text)]"
          >
            <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3">
        <div className="flex items-end gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 focus-within:border-[var(--accent-solid)]">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={2000}
            disabled={isStreaming}
            placeholder={t.chat.inputPlaceholder}
            aria-label={t.chat.inputAria}
            className="max-h-28 min-h-[40px] flex-1 resize-none bg-transparent px-1.5 py-1 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label={t.chat.stopAria}
              title={t.chat.stopAria}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--accent)]"
            >
              <SquareStopIcon className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendMessage(input)}
              disabled={input.trim().length === 0}
              aria-label={t.chat.sendAria}
              title={t.chat.sendAria}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-solid)] text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SendIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
