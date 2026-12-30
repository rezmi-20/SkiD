"use client";

import { useState } from "react";
import Link from "next/link";
import {
  RiRobot2Line,
  RiSendPlane2Fill,
  RiSparkling2Line,
  RiArrowRightLine,
  RiLoader4Line,
} from "@remixicon/react";
import { useLanguage } from "@/context/LanguageContext";

interface BotMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  source?: "ai" | "fallback";
}

const QUICK_TOPICS = [
  { label: "Fayda verification & ratings", query: "How does Fayda verification and worker rating work?" },
  { label: "Chapa payments & receipts", query: "How do Chapa payments, payout setup, and receipts work?" },
  { label: "Contracts, PIN & hash", query: "How do contracts, 4-digit PIN signing, and integrity hash work?" },
  { label: "Job invites & location", query: "How do job invitations, online/offline availability, and location sharing work?" },
  { label: "Disputes & appeals", query: "How do disputes, evidence upload, and appeals work?" },
  { label: "Profile & settings", query: "How do I view and update my profile or change photo?" },
];

export default function SupportBotAssistant({
  role,
  showEscalateLink = true,
}: {
  role: "client" | "worker";
  showEscalateLink?: boolean;
}) {
  const { language } = useLanguage();
  const [messages, setMessages] = useState<BotMessage[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "Hi! I am the DireSkill Support Bot. Ask me anything about Fayda verification, Chapa payments & receipts, payout setup, contracts & PINs, job invitations, disputes, or your profile.",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const askBot = async (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (trimmed.length < 3 || loading) return;

    setError(null);
    const userMsg: BotMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "support",
          text: trimmed,
          language,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data?.answer) {
        setError(json?.error || "Could not get an automated answer right now.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: "bot",
          text: String(json.data.answer),
          source: json.source,
        },
      ]);
    } catch {
      setError("Network error while reaching the support bot. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-500/15 text-accent-600 dark:text-accent-400 shrink-0">
            <RiRobot2Line className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-title-3-semibold text-text-primary">DireSkill Support Bot</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-600 dark:text-accent-400">
                <RiSparkling2Line className="h-3 w-3" />
                24/7 Instant Help
              </span>
            </div>
            <p className="text-body-2-regular text-text-secondary">
              Instant answers for all platform questions — escalate to an admin only when manual review is needed.
            </p>
          </div>
        </div>

        {showEscalateLink && (
          <Link
            href={`/${role}/support/new`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-tertiary-default px-3.5 py-2 text-xs font-bold text-text-primary transition"
          >
            <span>Open Support Ticket</span>
            <RiArrowRightLine className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Quick topic chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic.label}
            type="button"
            disabled={loading}
            onClick={() => void askBot(topic.query)}
            className="rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-tertiary-default px-3 py-1.5 text-xs font-semibold text-text-primary transition cursor-pointer disabled:opacity-50"
          >
            {topic.label}
          </button>
        ))}
      </div>

      {/* Conversation thread */}
      <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                msg.sender === "user"
                  ? "bg-accent-600 text-white"
                  : "bg-background-primary-default border border-border-button-default text-text-primary"
              }`}
            >
              <p className="whitespace-pre-line">{msg.text}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-border-button-default bg-background-primary-default px-3.5 py-2 text-xs text-text-secondary">
              <RiLoader4Line className="h-3.5 w-3.5 animate-spin" />
              <span>Checking DireSkill guide...</span>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs font-semibold text-text-error-primary">{error}</p>
      )}

      {/* Ask input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askBot(question);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about verification, contracts, Chapa payments, disputes..."
          className="h-11 flex-1 rounded-xl border border-border-button-default bg-background-secondary-default px-4 text-sm text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 3}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-accent-600 hover:bg-accent-700 px-4 text-xs sm:text-sm font-bold text-white transition cursor-pointer disabled:opacity-50"
        >
          <RiSendPlane2Fill className="h-4 w-4" />
          <span>Ask Bot</span>
        </button>
      </form>
    </section>
  );
}
