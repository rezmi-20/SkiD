"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileText,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  ShieldCheck,
  User,
  Briefcase,
  Loader2,
  X,
} from "lucide-react";
import { uploadPrivateAttachment } from "@/lib/private-upload-client";
import { cx } from "@/utils/cx";

interface DisputeChatMsg {
  id: string;
  party_role: "client" | "worker";
  sender_type: "client" | "worker" | "admin";
  sender_name: string;
  body: string;
  attachment_url: string | null;
  attachment_name: string | null;
  media_type: "image" | "video" | "audio" | "file" | null;
  created_at: string;
}

interface AdminDisputeChatPanelProps {
  disputeId: string;
  clientName?: string | null;
  workerName?: string | null;
  isTerminal: boolean;
  canOperate: boolean;
}

export function AdminDisputeChatPanel({
  disputeId,
  clientName,
  workerName,
  isTerminal,
  canOperate,
}: AdminDisputeChatPanelProps) {
  const [activeParty, setActiveParty] = useState<"client" | "worker">("client");
  const [clientMessages, setClientMessages] = useState<DisputeChatMsg[]>([]);
  const [workerMessages, setWorkerMessages] = useState<DisputeChatMsg[]>([]);
  const [unreadClient, setUnreadClient] = useState(0);
  const [unreadWorker, setUnreadWorker] = useState(0);
  const [canSend, setCanSend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/disputes/${disputeId}/chat?party=${activeParty}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setClientMessages(Array.isArray(data.clientMessages) ? data.clientMessages : []);
      setWorkerMessages(Array.isArray(data.workerMessages) ? data.workerMessages : []);
      setUnreadClient(Number(data.unreadClientCount || 0));
      setUnreadWorker(Number(data.unreadWorkerCount || 0));
      setCanSend(Boolean(data.canSend));
    } catch {
      // ignore transient network errors on background poll
    } finally {
      setLoading(false);
    }
  }, [disputeId, activeParty]);

  useEffect(() => {
    void loadChats();
    const id = setInterval(() => void loadChats(), 4000);
    return () => clearInterval(id);
  }, [loadChats]);

  const activeMessages = activeParty === "client" ? clientMessages : workerMessages;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages.length, activeParty]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || isTerminal || !canSend || !canOperate) return;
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

      const res = await fetch(`/api/admin/disputes/${disputeId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyRole: activeParty,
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
      await loadChats();
    } catch (err: any) {
      setError(err?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
      {/* Confidentiality Notice + Party Channel Switch */}
      <div className="p-4 border-b border-border bg-secondary/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Confidential Party Mediation Chats
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Client &amp; Worker threads are strictly isolated
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveParty("client")}
            className={cx(
              "flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition",
              activeParty === "client"
                ? "bg-primary/10 border-primary text-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="flex items-center gap-2 truncate">
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Client: {clientName || "Client"}</span>
            </span>
            {unreadClient > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                {unreadClient}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveParty("worker")}
            className={cx(
              "flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition",
              activeParty === "worker"
                ? "bg-primary/10 border-primary text-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="flex items-center gap-2 truncate">
              <Briefcase className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Worker: {workerName || "Worker"}</span>
            </span>
            {unreadWorker > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                {unreadWorker}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="h-[420px] overflow-y-auto p-4 space-y-3 bg-background/40">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading {activeParty} mediation thread...
          </div>
        ) : activeMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-xs text-muted-foreground gap-2 px-6">
            <MessageSquare className="w-7 h-7 opacity-30" />
            <p>
              No messages in the {activeParty} private chat yet. Send an opening question or evidence request below.
            </p>
          </div>
        ) : (
          activeMessages.map((msg) => {
            const isAdmin = msg.sender_type === "admin";
            return (
              <div key={msg.id} className={cx("flex flex-col", isAdmin ? "items-end" : "items-start")}>
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {isAdmin ? msg.sender_name || "DireSkill Dispute Admin" : `${msg.sender_name} (${msg.party_role})`}
                  </span>
                  <span className="text-[10px] text-muted-foreground/70">
                    {new Date(msg.created_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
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
                            alt={msg.attachment_name || "Evidence image"}
                            className="max-h-56 w-auto rounded-lg object-cover border border-white/10"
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
                          <span>{msg.attachment_name || "View Attachment"}</span>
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

      {/* Composer */}
      <div className="p-3.5 border-t border-border bg-card space-y-2">
        {error && (
          <p className="text-xs font-semibold text-destructive">{error}</p>
        )}
        {mediaFile && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 border border-border text-xs">
            <span className="truncate font-medium">{mediaFile.name}</span>
            <button
              type="button"
              onClick={() => {
                setMediaFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isTerminal ? (
          <div className="text-xs text-muted-foreground text-center py-2">
            Dispute is resolved and closed. Both private chat threads are archived as read-only.
          </div>
        ) : !canSend || !canOperate ? (
          <div className="text-xs text-muted-foreground text-center py-2">
            {canOperate
              ? "Claim and assign this case to yourself first to message the client or worker."
              : "Read-only access: Super Admins and unassigned admins cannot send direct party messages."}
          </div>
        ) : (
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
              placeholder={`Message ${activeParty === "client" ? clientName || "Client" : workerName || "Worker"} privately...`}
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
        )}
      </div>
    </div>
  );
}
