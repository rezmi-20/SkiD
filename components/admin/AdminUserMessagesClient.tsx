"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Unlock,
  User,
  X,
} from "lucide-react";
import { uploadPrivateAttachment } from "@/lib/private-upload-client";
import { cx } from "@/utils/cx";

interface AdminThread {
  id: string;
  user_id: string;
  admin_role: string;
  subject: string | null;
  status: "open" | "closed";
  last_message_at: string;
  user_name: string | null;
  user_email: string | null;
  user_role: string;
  user_avatar: string | null;
  last_body: string | null;
  last_sender_type: string | null;
  last_media_type: string | null;
  unread_count: number;
}

interface CandidateUser {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  avatar_url: string | null;
}

interface ThreadMessage {
  id: string;
  sender_type: "user" | "admin";
  sender_name: string;
  body: string;
  attachment_url: string | null;
  attachment_name: string | null;
  media_type: "image" | "video" | "audio" | "file" | null;
  created_at: string;
}

export function AdminUserMessagesClient({
  departmentLabel,
  teamBadge,
  initialUserId,
}: {
  departmentLabel: string;
  teamBadge: string;
  initialUserId?: string;
}) {
  const [threads, setThreads] = useState<AdminThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(Boolean(initialUserId));
  const [userSearch, setUserSearch] = useState("");
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(initialUserId || null);

  const [text, setText] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const didAutoStartRef = useRef(false);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/messages", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: AdminThread[] = Array.isArray(data.threads) ? data.threads : [];
      setThreads(list);
      setSelectedThreadId((prev) => prev || (list[0]?.id ?? null));
    } catch {
      // ignore transient poll failures
    } finally {
      setLoadingThreads(false);
    }
  }, []);

  const fetchMessages = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/admin/messages/${threadId}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, unread_count: 0 } : t))
      );
    } catch {
      // ignore
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const searchUsers = useCallback(async (q: string) => {
    setLoadingUsers(true);
    try {
      const res = await fetch(
        `/api/admin/messages?includeUsers=1&userQuery=${encodeURIComponent(q)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setCandidates(Array.isArray(data.candidateUsers) ? data.candidateUsers : []);
    } catch {
      // ignore
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const startOrOpenThread = useCallback(
    async (userId: string) => {
      setStartingUserId(userId);
      setError("");
      try {
        const res = await fetch("/api/admin/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || "Failed to open user conversation.");
          return;
        }
        await fetchThreads();
        if (data.thread?.id) {
          setSelectedThreadId(data.thread.id);
        }
        setNewChatOpen(false);
      } catch (err: any) {
        setError(err?.message || "Failed to start conversation.");
      } finally {
        setStartingUserId(null);
      }
    },
    [fetchThreads]
  );

  useEffect(() => {
    void fetchThreads();
    const id = setInterval(() => void fetchThreads(), 6000);
    return () => clearInterval(id);
  }, [fetchThreads]);

  useEffect(() => {
    if (initialUserId && !didAutoStartRef.current) {
      didAutoStartRef.current = true;
      void startOrOpenThread(initialUserId);
    }
  }, [initialUserId, startOrOpenThread]);

  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    void fetchMessages(selectedThreadId);
    const id = setInterval(() => void fetchMessages(selectedThreadId), 4000);
    return () => clearInterval(id);
  }, [selectedThreadId, fetchMessages]);

  useEffect(() => {
    if (!newChatOpen) return;
    const handle = setTimeout(() => void searchUsers(userSearch), 200);
    return () => clearTimeout(handle);
  }, [newChatOpen, userSearch, searchUsers]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedThreadId]);

  const activeThread = threads.find((t) => t.id === selectedThreadId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || sending) return;
    if (!text.trim() && !mediaFile) return;

    setSending(true);
    setError("");
    try {
      let attachmentPayload: {
        imageUrl?: string;
        mediaType?: "image" | "video" | "audio" | "file";
        fileName?: string;
        mimeType?: string;
        fileSize?: number;
      } = {};

      if (mediaFile) {
        const uploaded = await uploadPrivateAttachment(mediaFile);
        attachmentPayload = {
          imageUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          fileName: mediaFile.name,
          mimeType: mediaFile.type || undefined,
          fileSize: mediaFile.size,
        };
      }

      const res = await fetch(`/api/admin/messages/${selectedThreadId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: text.trim() || undefined,
          ...attachmentPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Failed to send message.");
        return;
      }

      setText("");
      setMediaFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await Promise.all([fetchMessages(selectedThreadId), fetchThreads()]);
    } catch (err: any) {
      setError(err?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const toggleThreadStatus = async () => {
    if (!activeThread || statusUpdating) return;
    const nextStatus = activeThread.status === "open" ? "closed" : "open";
    setStatusUpdating(true);
    try {
      const res = await fetch(`/api/admin/messages/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setThreads((prev) =>
          prev.map((t) => (t.id === activeThread.id ? { ...t, status: nextStatus } : t))
        );
      }
    } finally {
      setStatusUpdating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h1 className="text-base font-bold text-foreground">{departmentLabel} — Direct User Desk</h1>
          </div>
          <p className="text-xs text-muted-foreground">
            Initiate or reply to 1-on-1 conversations with clients and workers under {teamBadge}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewChatOpen((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition"
        >
          {newChatOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{newChatOpen ? "Close User Picker" : "Start Chat with User"}</span>
        </button>
      </div>

      {newChatOpen && (
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search clients or workers by name or email..."
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-border/60 border border-border rounded-xl">
            {loadingUsers ? (
              <div className="p-4 text-center text-xs text-muted-foreground">Searching users...</div>
            ) : candidates.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">No matching users found.</div>
            ) : (
              candidates.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-secondary/30 transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">
                      {u.name || "Unnamed User"}{" "}
                      <span className="ms-1.5 px-1.5 py-0.5 rounded bg-secondary text-[10px] font-semibold uppercase text-muted-foreground">
                        {u.role}
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{u.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={startingUserId === u.id}
                    onClick={() => void startOrOpenThread(u.id)}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-bold hover:opacity-90 disabled:opacity-50 shrink-0"
                  >
                    {startingUserId === u.id ? "Opening..." : "Message"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[560px]">
        {/* Left Thread List */}
        <div className="lg:col-span-4 rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-border bg-secondary/20 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Active User Threads ({threads.length})
            </span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-border/60">
            {loadingThreads ? (
              <div className="p-8 text-center text-xs text-muted-foreground">Loading threads...</div>
            ) : threads.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
                <MessageSquare className="w-7 h-7 opacity-30 mx-auto" />
                <p>No user conversations yet. Click &ldquo;Start Chat with User&rdquo; above to reach out.</p>
              </div>
            ) : (
              threads.map((t) => {
                const isSelected = t.id === selectedThreadId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThreadId(t.id)}
                    className={cx(
                      "w-full text-start px-4 py-3 transition flex items-start justify-between gap-2",
                      isSelected ? "bg-primary/10 border-s-2 border-primary" : "hover:bg-secondary/30"
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="text-xs font-bold text-foreground truncate">
                          {t.user_name || t.user_email}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-secondary text-[10px] font-semibold uppercase text-muted-foreground">
                          {t.user_role}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {t.last_body || t.subject || "Open conversation"}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {t.unread_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                          {t.unread_count}
                        </span>
                      )}
                      {t.status === "closed" && (
                        <span className="text-[10px] font-semibold text-muted-foreground">Closed</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Conversation View */}
        <div className="lg:col-span-8 rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-muted-foreground gap-2">
              <MessageSquare className="w-8 h-8 opacity-30" />
              <p>Select a user thread or start a new conversation.</p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-border bg-secondary/20 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">
                    {activeThread.user_name || "User"} ({activeThread.user_role})
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {activeThread.user_email} {activeThread.subject ? `• ${activeThread.subject}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={toggleThreadStatus}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition"
                >
                  {activeThread.status === "open" ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Close Thread</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reopen Thread</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 max-h-[420px] overflow-y-auto p-4 space-y-3 bg-background/40">
                {loadingMessages && messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No messages yet. Write the first message below.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isAdmin = msg.sender_type === "admin";
                    return (
                      <div key={msg.id} className={cx("flex flex-col", isAdmin ? "items-end" : "items-start")}>
                        <span className="text-[10px] font-semibold text-muted-foreground mb-1 px-1">
                          {msg.sender_name} •{" "}
                          {new Date(msg.created_at).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <div
                          className={cx(
                            "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2 border",
                            isAdmin
                              ? "bg-primary text-primary-foreground border-primary/40 rounded-br-sm"
                              : "bg-card text-foreground border-border rounded-bl-sm"
                          )}
                        >
                          {msg.attachment_url && (
                            <div className="overflow-hidden rounded-lg">
                              {msg.media_type === "image" && (
                                <a href={msg.attachment_url} target="_blank" rel="noreferrer">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={msg.attachment_url}
                                    alt={msg.attachment_name || "Attachment"}
                                    className="max-h-56 w-auto rounded-lg object-cover"
                                  />
                                </a>
                              )}
                              {msg.media_type === "video" && (
                                <video controls className="max-h-56 w-full rounded-lg bg-black" src={msg.attachment_url} />
                              )}
                              {msg.media_type === "audio" && (
                                <audio controls className="w-full" src={msg.attachment_url} />
                              )}
                              {msg.media_type === "file" && (
                                <a
                                  href={msg.attachment_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-background/15 border border-current/20 underline font-semibold"
                                >
                                  <FileText className="w-4 h-4 shrink-0" />
                                  <span>{msg.attachment_name || "View File"}</span>
                                </a>
                              )}
                            </div>
                          )}
                          {msg.body && <p className="whitespace-pre-wrap break-words">{msg.body}</p>}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div className="p-3.5 border-t border-border bg-card space-y-2">
                {mediaFile && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 border border-border text-xs">
                    <span className="truncate font-medium">{mediaFile.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <form onSubmit={handleSend} className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setMediaFile(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach image, video, audio, or PDF"
                    className="p-2.5 rounded-xl border border-border bg-secondary/40 text-foreground hover:bg-secondary transition shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <textarea
                    rows={2}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={`Message ${activeThread.user_name || activeThread.user_email}...`}
                    className="flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!text.trim() && !mediaFile)}
                    className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 transition"
                  >
                    {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
