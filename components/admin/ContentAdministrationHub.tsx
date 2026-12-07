"use client";

import React, { useState, useTransition } from "react";
import { 
  Megaphone, MessageSquare, HelpCircle, Star, Plus, 
  Trash2, Edit, Check, Eye, EyeOff, Search, AlertCircle, 
  Sparkles, CheckCircle2, ChevronRight, X
} from "lucide-react";
import { 
  createLandingFaq, updateLandingFaq, deleteLandingFaq, toggleLandingFaq,
  createLandingTestimonial, updateLandingTestimonial, deleteLandingTestimonial, toggleLandingTestimonial,
  createOfficialAnnouncement,
  broadcastOperationalNotification,
} from "@/lib/actions/content-management";
import { removeCommunityPost } from "@/lib/actions/community";
import { useFeedback } from "@/components/ui/feedback";
import { useLanguage } from "@/context/LanguageContext";

interface FaqItem {
  id: string;
  topic: string;
  question: string;
  answer: string;
  takeaway?: string | null;
  language: string;
  sortOrder: number;
  isActive: boolean;
}

interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  trade: string;
  jobs: string;
  quote: string;
  language: string;
  avatarBg?: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface PostItem {
  id: string;
  title: string;
  content: string;
  category: string;
  authorName: string;
  likesCount: number;
  flagsCount: number;
  isRemoved: boolean;
}

interface Props {
  initialFaqs: FaqItem[];
  initialTestimonials: TestimonialItem[];
  initialPosts: PostItem[];
  canModerate: boolean;
}

export function ContentAdministrationHub({
  initialFaqs,
  initialTestimonials,
  initialPosts,
  canModerate
}: Props) {
  const { toast, confirmDialog, promptDialog } = useFeedback();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<"faqs" | "testimonials" | "feed" | "broadcast">("faqs");

  // FAQ State
  const [faqs, setFaqs] = useState<FaqItem[]>(initialFaqs);
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [faqTopic, setFaqTopic] = useState("");
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqTakeaway, setFaqTakeaway] = useState("");
  const [faqLanguage, setFaqLanguage] = useState("EN");
  const [faqSortOrder, setFaqSortOrder] = useState(0);

  // Testimonial State
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>(initialTestimonials);
  const [testimonialModalOpen, setTestimonialModalOpen] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<TestimonialItem | null>(null);
  const [testName, setTestName] = useState("");
  const [testRole, setTestRole] = useState("");
  const [testTrade, setTestTrade] = useState("Electrician");
  const [testJobs, setTestJobs] = useState("Verified Job");
  const [testQuote, setTestQuote] = useState("");
  const [testLanguage, setTestLanguage] = useState("EN");
  const [testAvatarBg, setTestAvatarBg] = useState("bg-gradient-to-tr from-amber-600 via-amber-400 to-yellow-200 text-white");
  const [testSortOrder, setTestSortOrder] = useState(0);

  // Feed Moderation State
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);
  const [postSearch, setPostSearch] = useState("");
  const [postFilter, setPostFilter] = useState<"all" | "active" | "hidden">("all");

  // Announcement State
  const [annTitle, setAnnTitle] = useState("");
  const [annCategory, setAnnCategory] = useState("Announcements");
  const [annContent, setAnnContent] = useState("");

  // In-App Notification Broadcast State
  const [notifAudience, setNotifAudience] = useState<"all" | "client" | "worker">("all");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [notifLinkHref, setNotifLinkHref] = useState("");

  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  // ── FAQ Handlers ────────────────────────────────────────────────────────────

  const openAddFaqModal = () => {
    setEditingFaq(null);
    setFaqTopic("General");
    setFaqQuestion("");
    setFaqAnswer("");
    setFaqTakeaway("");
    setFaqLanguage("EN");
    setFaqSortOrder(faqs.length + 1);
    setFaqModalOpen(true);
  };

  const openEditFaqModal = (faq: FaqItem) => {
    setEditingFaq(faq);
    setFaqTopic(faq.topic);
    setFaqQuestion(faq.question);
    setFaqAnswer(faq.answer);
    setFaqTakeaway(faq.takeaway || "");
    setFaqLanguage(faq.language);
    setFaqSortOrder(faq.sortOrder);
    setFaqModalOpen(true);
  };

  const handleSaveFaq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqTopic.trim() || !faqQuestion.trim() || !faqAnswer.trim()) {
      setErrorMessage("Topic, question, and answer are required.");
      return;
    }

    startTransition(async () => {
      try {
        if (editingFaq) {
          const res = await updateLandingFaq(editingFaq.id, {
            topic: faqTopic,
            question: faqQuestion,
            answer: faqAnswer,
            takeaway: faqTakeaway,
            language: faqLanguage,
            sortOrder: faqSortOrder,
            isActive: editingFaq.isActive,
          });
          if (res.success) {
            setFaqs((prev) =>
              prev.map((f) =>
                f.id === editingFaq.id
                  ? {
                      ...f,
                      topic: faqTopic,
                      question: faqQuestion,
                      answer: faqAnswer,
                      takeaway: faqTakeaway,
                      language: faqLanguage,
                      sortOrder: faqSortOrder,
                    }
                  : f
              )
            );
            showStatus("FAQ updated successfully.");
            setFaqModalOpen(false);
          } else {
            setErrorMessage(res.error || "Failed to update FAQ.");
          }
        } else {
          const res = await createLandingFaq({
            topic: faqTopic,
            question: faqQuestion,
            answer: faqAnswer,
            takeaway: faqTakeaway,
            language: faqLanguage,
            sortOrder: faqSortOrder,
          });
          if (res.success && res.id) {
            setFaqs((prev) => [
              ...prev,
              {
                id: res.id,
                topic: faqTopic,
                question: faqQuestion,
                answer: faqAnswer,
                takeaway: faqTakeaway,
                language: faqLanguage,
                sortOrder: faqSortOrder,
                isActive: true,
              },
            ]);
            showStatus("New FAQ created and published to landing page.");
            setFaqModalOpen(false);
          } else {
            setErrorMessage(res.error || "Failed to create FAQ.");
          }
        }
      } catch (err: any) {
        setErrorMessage(err.message || "An error occurred.");
      }
    });
  };

  const handleToggleFaq = (id: string, currentActive: boolean) => {
    const next = !currentActive;
    startTransition(async () => {
      const res = await toggleLandingFaq(id, next);
      if (res.success) {
        setFaqs((prev) => prev.map((f) => (f.id === id ? { ...f, isActive: next } : f)));
        showStatus(`FAQ ${next ? "activated" : "hidden"} on landing page.`);
      }
    });
  };

  const handleDeleteFaq = async (id: string) => {
    const confirmed = await confirmDialog({
      title: "Delete FAQ?",
      description: "Are you sure you want to permanently delete this FAQ?",
      confirmLabel: "Delete FAQ",
      variant: "danger",
    });
    if (!confirmed) return;
    startTransition(async () => {
      const res = await deleteLandingFaq(id);
      if (res.success) {
        setFaqs((prev) => prev.filter((f) => f.id !== id));
        showStatus("FAQ deleted.");
      }
    });
  };

  // ── Testimonial Handlers ────────────────────────────────────────────────────

  const openAddTestimonialModal = () => {
    setEditingTestimonial(null);
    setTestName("");
    setTestRole("Homeowner");
    setTestTrade("Electrician");
    setTestJobs("Verified Job");
    setTestQuote("");
    setTestLanguage("EN");
    setTestSortOrder(testimonials.length + 1);
    setTestimonialModalOpen(true);
  };

  const openEditTestimonialModal = (item: TestimonialItem) => {
    setEditingTestimonial(item);
    setTestName(item.name);
    setTestRole(item.role);
    setTestTrade(item.trade);
    setTestJobs(item.jobs);
    setTestQuote(item.quote);
    setTestLanguage(item.language);
    setTestAvatarBg(item.avatarBg || "bg-gradient-to-tr from-amber-600 via-amber-400 to-yellow-200 text-white");
    setTestSortOrder(item.sortOrder);
    setTestimonialModalOpen(true);
  };

  const handleSaveTestimonial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim() || !testRole.trim() || !testQuote.trim()) {
      setErrorMessage("Name, role, and quote are required.");
      return;
    }

    startTransition(async () => {
      try {
        if (editingTestimonial) {
          const res = await updateLandingTestimonial(editingTestimonial.id, {
            name: testName,
            role: testRole,
            trade: testTrade,
            jobs: testJobs,
            quote: testQuote,
            language: testLanguage,
            avatarBg: testAvatarBg,
            sortOrder: testSortOrder,
            isActive: editingTestimonial.isActive,
          });
          if (res.success) {
            setTestimonials((prev) =>
              prev.map((t) =>
                t.id === editingTestimonial.id
                  ? {
                      ...t,
                      name: testName,
                      role: testRole,
                      trade: testTrade,
                      jobs: testJobs,
                      quote: testQuote,
                      language: testLanguage,
                      avatarBg: testAvatarBg,
                      sortOrder: testSortOrder,
                    }
                  : t
              )
            );
            showStatus("Testimonial updated.");
            setTestimonialModalOpen(false);
          }
        } else {
          const res = await createLandingTestimonial({
            name: testName,
            role: testRole,
            trade: testTrade,
            jobs: testJobs,
            quote: testQuote,
            language: testLanguage,
            avatarBg: testAvatarBg,
            sortOrder: testSortOrder,
          });
          if (res.success && res.id) {
            setTestimonials((prev) => [
              ...prev,
              {
                id: res.id,
                name: testName,
                role: testRole,
                trade: testTrade,
                jobs: testJobs,
                quote: testQuote,
                language: testLanguage,
                avatarBg: testAvatarBg,
                sortOrder: testSortOrder,
                isActive: true,
              },
            ]);
            showStatus("Testimonial created and featured on landing page.");
            setTestimonialModalOpen(false);
          }
        }
      } catch (err: any) {
        setErrorMessage(err.message || "Failed to save testimonial.");
      }
    });
  };

  const handleToggleTestimonial = (id: string, currentActive: boolean) => {
    const next = !currentActive;
    startTransition(async () => {
      const res = await toggleLandingTestimonial(id, next);
      if (res.success) {
        setTestimonials((prev) => prev.map((t) => (t.id === id ? { ...t, isActive: next } : t)));
        showStatus(`Testimonial ${next ? "activated" : "hidden"} on landing page.`);
      }
    });
  };

  const handleDeleteTestimonial = async (id: string) => {
    const confirmed = await confirmDialog({
      title: "Delete Testimonial?",
      description: "Are you sure you want to delete this testimonial?",
      confirmLabel: "Delete Testimonial",
      variant: "danger",
    });
    if (!confirmed) return;
    startTransition(async () => {
      const res = await deleteLandingTestimonial(id);
      if (res.success) {
        setTestimonials((prev) => prev.filter((t) => t.id !== id));
        showStatus("Testimonial deleted.");
      }
    });
  };

  // ── Feed Post Moderation ────────────────────────────────────────────────────

  const handleTogglePostRemove = async (postId: string, currentRemoved: boolean) => {
    const next = !currentRemoved;
    const reason = await promptDialog({
      title: next ? "Hide Community Post" : "Restore Community Post",
      description: "A moderation reason is required for the audit log.",
      placeholder: next ? "Reason for hiding this post..." : "Reason for restoring this post...",
      confirmLabel: next ? "Hide Post" : "Restore Post",
      variant: next ? "danger" : "primary",
      required: true,
      requiredError: "A moderation reason is required for audit logs.",
    });
    if (!reason) return;

    startTransition(async () => {
      const res = await removeCommunityPost(postId, next, reason);
      if (res.success) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, isRemoved: next } : p)));
        showStatus(`Post ${next ? "hidden" : "restored"}.`);
      } else {
        toast.error(res.error || "Failed to update post status.");
      }
    });
  };

  // ── Announcement Handler ────────────────────────────────────────────────────

  const handlePublishAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) {
      setErrorMessage("Announcement title and content are required.");
      return;
    }

    startTransition(async () => {
      try {
        const res = await createOfficialAnnouncement({
          title: annTitle,
          content: annContent,
          category: annCategory,
        });

        if (res.success && res.postId) {
          showStatus("Official announcement published to community feed.");
          setAnnTitle("");
          setAnnContent("");
          setActiveTab("feed");
        } else {
          setErrorMessage(res.error || "Failed to post announcement.");
        }
      } catch (err: any) {
        setErrorMessage(err.message || "Failed to post announcement.");
      }
    });
  };

  const handleBroadcastNotification = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const res = await broadcastOperationalNotification({
          audience: notifAudience,
          title: notifTitle,
          body: notifBody,
          linkHref: notifLinkHref || undefined,
        });
        if (res.success) {
          toast.success(`Operational notification sent to ${res.recipientCount ?? 0} account(s).`);
          showStatus(`In-app broadcast delivered to ${res.recipientCount ?? 0} user(s).`);
          setNotifTitle("");
          setNotifBody("");
          setNotifLinkHref("");
        } else {
          setErrorMessage(res.error || "Failed to broadcast notification.");
        }
      } catch (err: any) {
        setErrorMessage(err.message || "Failed to broadcast notification.");
      }
    });
  };

  const filteredPosts = posts.filter((p) => {
    const q = postSearch.toLowerCase();
    const matchesQ =
      p.title.toLowerCase().includes(q) ||
      p.content.toLowerCase().includes(q) ||
      p.authorName.toLowerCase().includes(q);
    const matchesF =
      postFilter === "all" ||
      (postFilter === "active" && !p.isRemoved) ||
      (postFilter === "hidden" && p.isRemoved);
    return matchesQ && matchesF;
  });

  return (
    <div className="space-y-6 pb-24 w-full">
      {/* Flush Unboxed Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("adminExtra.content.hubTitle")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("adminExtra.content.hubSub")}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 bg-secondary/80 p-1 rounded-xl border border-border self-start sm:self-auto overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab("faqs")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "faqs" ? "bg-card text-foreground font-bold shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("adminExtra.content.tabFaqs", { count: faqs.length })}
          </button>
          <button
            onClick={() => setActiveTab("testimonials")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "testimonials" ? "bg-card text-foreground font-bold shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("adminExtra.content.tabTestimonials", { count: testimonials.length })}
          </button>
          <button
            onClick={() => setActiveTab("feed")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "feed" ? "bg-card text-foreground font-bold shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("adminExtra.content.tabFeed", { count: posts.length })}
          </button>
          <button
            onClick={() => setActiveTab("broadcast")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "broadcast" ? "bg-accent text-accent-foreground font-bold shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("adminExtra.content.tabBroadcast")}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-fade-in">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-red-400 hover:text-white text-sm">
            ×
          </button>
        </div>
      )}

      {/* ── TAB 1: FAQS ────────────────────────────────────────────────────────── */}
      {activeTab === "faqs" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              {t("adminExtra.content.faqsSub")}
            </div>
            {canModerate && (
              <button
                onClick={openAddFaqModal}
                className="px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 hover:opacity-90 transition-all shadow-xs cursor-pointer"
              >
                <Plus size={14} />
                <span>{t("adminExtra.content.addFaq")}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq) => (
              <div
                key={faq.id}
                className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between space-y-3 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                        {faq.topic}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-secondary border border-border text-foreground">
                        {faq.language}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">#{faq.sortOrder}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleFaq(faq.id, faq.isActive)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                          faq.isActive
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                            : "bg-secondary text-muted-foreground border border-border"
                        }`}
                      >
                        {faq.isActive ? t("adminExtra.common.active") : t("adminExtra.content.hidden")}
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-foreground mb-2 leading-snug">{faq.question}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{faq.answer}</p>
                  {faq.takeaway && (
                    <div className="mt-2 text-[11px] font-mono text-muted-foreground italic">
                      {t("adminExtra.content.keyTakeaway", { text: faq.takeaway })}
                    </div>
                  )}
                </div>

                {canModerate && (
                  <div className="pt-3 border-t border-border flex items-center justify-end gap-2 text-xs">
                    <button
                      onClick={() => openEditFaqModal(faq)}
                      className="px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Edit size={12} />
                      <span>{t("adminExtra.common.edit")}</span>
                    </button>
                    <button
                      onClick={() => handleDeleteFaq(faq.id)}
                      className="px-3 py-1.5 rounded-lg bg-destructive/10 hover:bg-destructive/20 text-destructive border border-destructive/20 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span>{t("adminExtra.common.delete")}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {faqs.length === 0 && (
            <div className="p-12 text-center text-muted-foreground bg-card rounded-xl border border-dashed border-border">
              {t("adminExtra.content.noCustomFaqs")}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: TESTIMONIALS ─────────────────────────────────────────────────── */}
      {activeTab === "testimonials" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              {t("adminExtra.content.testimonialsSub")}
            </div>
            {canModerate && (
              <button
                onClick={openAddTestimonialModal}
                className="px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 hover:opacity-90 transition-all shadow-xs cursor-pointer"
              >
                <Plus size={14} />
                <span>{t("adminExtra.content.addTestimonial")}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {testimonials.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between space-y-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shadow-xs ${
                          item.avatarBg || "bg-gradient-to-tr from-amber-600 via-amber-400 to-yellow-200 text-white"
                        }`}
                      >
                        {item.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-foreground text-sm leading-tight">{item.name}</div>
                        <div className="text-[11px] text-muted-foreground">{item.role} · {item.trade}</div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleTestimonial(item.id, item.isActive)}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        item.isActive
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                          : "bg-secondary text-muted-foreground border border-border"
                      }`}
                    >
                      {item.isActive ? t("adminExtra.content.live") : t("adminExtra.content.draft")}
                    </button>
                  </div>

                  <p className="text-xs text-foreground/90 italic font-serif leading-relaxed">
                    “{item.quote.replace(/^“|”$/g, "")}”
                  </p>

                  <div className="mt-3 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                    <span className="text-success font-semibold">{item.jobs}</span>
                    <span>{t("adminExtra.content.langPrefix", { lang: item.language })}</span>
                  </div>
                </div>

                {canModerate && (
                  <div className="pt-3 border-t border-border flex items-center justify-end gap-2 text-xs">
                    <button
                      onClick={() => openEditTestimonialModal(item)}
                      className="px-2.5 py-1 rounded-md bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Edit size={11} />
                      <span>{t("adminExtra.common.edit")}</span>
                    </button>
                    <button
                      onClick={() => handleDeleteTestimonial(item.id)}
                      className="px-2.5 py-1 rounded-md bg-destructive/10 hover:bg-destructive/20 text-destructive border border-destructive/20 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={11} />
                      <span>{t("adminExtra.common.delete")}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {testimonials.length === 0 && (
            <div className="p-12 text-center text-muted-foreground bg-card rounded-xl border border-dashed border-border">
              No custom testimonials added yet. Displaying default curated reviews from Dire Dawa clients and artisans.
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: FEED MODERATION ─────────────────────────────────────────────── */}
      {activeTab === "feed" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder={t("adminExtra.content.searchPh")}
                className="w-full bg-secondary border border-border rounded-lg pl-9 pr-3.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPostFilter("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  postFilter === "all" ? "bg-accent text-accent-foreground font-bold shadow-xs" : "bg-secondary text-muted-foreground border border-border"
                }`}
              >
                {t("adminExtra.common.all")}
              </button>
              <button
                onClick={() => setPostFilter("active")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  postFilter === "active" ? "bg-accent text-accent-foreground font-bold shadow-xs" : "bg-secondary text-muted-foreground border border-border"
                }`}
              >
                {t("adminExtra.common.active")}
              </button>
              <button
                onClick={() => setPostFilter("hidden")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  postFilter === "hidden" ? "bg-destructive text-destructive-foreground font-bold shadow-xs" : "bg-secondary text-muted-foreground border border-border"
                }`}
              >
                {t("adminExtra.content.hidden")}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/60 border-b border-border text-muted-foreground font-mono">
                <tr>
                  <th className="p-3.5 font-bold">{t("adminExtra.content.col.category")}</th>
                  <th className="p-3.5 font-bold">{t("adminExtra.content.col.titleContent")}</th>
                  <th className="p-3.5 font-bold">{t("adminExtra.content.col.author")}</th>
                  <th className="p-3.5 font-bold">{t("adminExtra.content.col.flags")}</th>
                  <th className="p-3.5 font-bold">{t("adminExtra.content.col.status")}</th>
                  <th className="p-3.5 font-bold text-right">{t("adminExtra.content.col.moderation")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPosts.map((post) => (
                  <tr key={post.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-secondary text-foreground border border-border">
                        {post.category}
                      </span>
                    </td>
                    <td className="p-3.5 max-w-md">
                      <div className="font-bold text-foreground text-sm mb-1">{post.title}</div>
                      <div className="text-muted-foreground line-clamp-2 leading-relaxed">{post.content}</div>
                    </td>
                    <td className="p-3.5 font-semibold text-foreground">{post.authorName}</td>
                    <td className="p-3.5">
                      <span
                        className={`font-mono text-xs font-bold ${
                          post.flagsCount > 0 ? "text-destructive" : "text-muted-foreground"
                        }`}
                      >
                        {post.flagsCount}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          post.isRemoved ? "bg-destructive/15 text-destructive" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {post.isRemoved ? t("adminExtra.content.removed") : t("adminExtra.content.visible")}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      {canModerate && (
                        <button
                          onClick={() => handleTogglePostRemove(post.id, post.isRemoved)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            post.isRemoved
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30"
                              : "bg-destructive/15 text-destructive hover:bg-destructive/25 border border-destructive/30"
                          }`}
                        >
                          {post.isRemoved ? t("adminExtra.content.visible") : t("adminExtra.content.hidden")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredPosts.length === 0 && (
              <div className="p-12 text-center text-muted-foreground text-xs">{t("adminExtra.content.emptyPosts")}</div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: BROADCAST OFFICIAL BULLETIN ─────────────────────────────────── */}
      {activeTab === "broadcast" && (
        <div className="w-full p-6 rounded-xl bg-card border border-border space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-4 border-b border-border">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/20">
              <Megaphone size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">{t("adminExtra.content.broadcastTitle")}</h2>
            </div>
          </div>

          <form onSubmit={handlePublishAnnouncement} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                {t("adminExtra.content.col.category")}
              </label>
              <select
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value)}
                className="w-full bg-secondary border border-border rounded-lg px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:border-accent"
              >
                <option value="Announcements">{t("adminExtra.content.cat.announcements")}</option>
                <option value="Safety Notice">{t("adminExtra.content.cat.safety")}</option>
                <option value="Artisan Workshops">{t("adminExtra.content.cat.workshops")}</option>
                <option value="System Update">{t("adminExtra.content.cat.system")}</option>
                <option value="Policy Change">{t("adminExtra.content.cat.policy")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                {t("adminExtra.content.notifTitle")}
              </label>
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                required
                className="w-full bg-secondary border border-border rounded-lg px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                {t("adminExtra.content.msgBody")}
              </label>
              <textarea
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
                rows={6}
                placeholder={t("adminExtra.content.announcementPh")}
                required
                className="w-full bg-secondary border border-border rounded-lg px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full py-2.5 rounded-lg bg-accent text-accent-foreground text-xs font-bold uppercase tracking-wider transition-all shadow-xs disabled:opacity-50 cursor-pointer hover:opacity-90"
            >
              {isPending ? t("adminExtra.content.broadcasting") : t("adminExtra.content.publishBtn")}
            </button>
          </form>

          {canModerate && (
            <div className="pt-6 mt-6 border-t border-border space-y-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t("adminExtra.content.pushTitle")}</h3>
              </div>
              <form onSubmit={handleBroadcastNotification} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">{t("adminExtra.content.targetAudience")}</label>
                    <select
                      value={notifAudience}
                      onChange={(e) => setNotifAudience(e.target.value as "all" | "client" | "worker")}
                      className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-xs text-foreground"
                    >
                      <option value="all">{t("adminExtra.content.audAll")}</option>
                      <option value="client">{t("adminExtra.content.audClient")}</option>
                      <option value="worker">{t("adminExtra.content.audWorker")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">{t("adminExtra.content.actionLink")}</label>
                    <input
                      type="text"
                      value={notifLinkHref}
                      onChange={(e) => setNotifLinkHref(e.target.value)}
                      placeholder="/profile or /support"
                      className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">{t("adminExtra.content.notifTitle")}</label>
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">{t("adminExtra.content.msgBody")}</label>
                  <textarea
                    rows={3}
                    required
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    placeholder={t("adminExtra.content.notifBodyPh")}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-xs text-foreground resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg border border-border bg-secondary hover:bg-secondary/80 text-foreground text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? t("adminExtra.content.sending") : t("adminExtra.content.sendBellBtn")}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ── FAQ MODAL ──────────────────────────────────────────────────────────── */}
      {faqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-xl p-6 shadow-2xl relative text-foreground">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-sm font-bold text-foreground">
                {editingFaq ? t("adminExtra.content.editFaq") : t("adminExtra.content.addFaqModal")}
              </h3>
              <button
                onClick={() => setFaqModalOpen(false)}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveFaq} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.topicCat")}</label>
                  <input
                    type="text"
                    value={faqTopic}
                    onChange={(e) => setFaqTopic(e.target.value)}
                    required
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.targetLang")}</label>
                  <select
                    value={faqLanguage}
                    onChange={(e) => setFaqLanguage(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  >
                    <option value="EN">{t("adminExtra.content.langEn")}</option>
                    <option value="አማ">{t("adminExtra.content.langAm")}</option>
                    <option value="ORO">{t("adminExtra.content.langOm")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">{t("adminExtra.content.question")}</label>
                <input
                  type="text"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  required
                  className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">{t("adminExtra.content.answer")}</label>
                <textarea
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  rows={4}
                  placeholder={t("adminExtra.content.answerPh")}
                  required
                  className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent resize-none"
                />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">{t("adminExtra.content.takeawayLabel")}</label>
                <input
                  type="text"
                  value={faqTakeaway}
                  onChange={(e) => setFaqTakeaway(e.target.value)}
                  placeholder={t("adminExtra.content.takeawayPh")}
                  className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="pt-3 border-t border-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFaqModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border cursor-pointer"
                >
                  {t("adminExtra.common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2 rounded-lg bg-accent text-accent-foreground font-bold uppercase tracking-wider hover:opacity-90 shadow-xs cursor-pointer"
                >
                  {isPending ? t("adminExtra.content.saving") : t("adminExtra.content.saveFaq")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TESTIMONIAL MODAL ──────────────────────────────────────────────────── */}
      {testimonialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-xl p-6 shadow-2xl relative text-foreground">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-sm font-bold text-foreground">
                {editingTestimonial ? t("adminExtra.content.editTestimonial") : t("adminExtra.content.addTestimonialModal")}
              </h3>
              <button
                onClick={() => setTestimonialModalOpen(false)}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTestimonial} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.authorName")}</label>
                  <input
                    type="text"
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    required
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.role")}</label>
                  <input
                    type="text"
                    value={testRole}
                    onChange={(e) => setTestRole(e.target.value)}
                    required
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.tradeService")}</label>
                  <input
                    type="text"
                    value={testTrade}
                    onChange={(e) => setTestTrade(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.jobsBadge")}</label>
                  <input
                    type="text"
                    value={testJobs}
                    onChange={(e) => setTestJobs(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">{t("adminExtra.content.language")}</label>
                  <select
                    value={testLanguage}
                    onChange={(e) => setTestLanguage(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  >
                    <option value="EN">{t("adminExtra.content.langEn")}</option>
                    <option value="አማ">{t("adminExtra.content.langAm")}</option>
                    <option value="ORO">{t("adminExtra.content.langOm")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">{t("adminExtra.content.quoteLabel")}</label>
                <textarea
                  value={testQuote}
                  onChange={(e) => setTestQuote(e.target.value)}
                  rows={3}
                  placeholder={t("adminExtra.content.quotePh")}
                  required
                  className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent resize-none"
                />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">{t("adminExtra.content.avatarThemeLabel")}</label>
                <select
                  value={testAvatarBg}
                  onChange={(e) => setTestAvatarBg(e.target.value)}
                  className="w-full bg-secondary border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                >
                  <option value="bg-gradient-to-tr from-amber-600 via-amber-400 to-yellow-200 text-white">{t("adminExtra.content.themeAmber")}</option>
                  <option value="bg-gradient-to-tr from-blue-600 via-indigo-400 to-sky-200 text-white">{t("adminExtra.content.themeBlue")}</option>
                  <option value="bg-gradient-to-tr from-emerald-600 via-teal-400 to-emerald-200 text-white">{t("adminExtra.content.themeEmerald")}</option>
                  <option value="bg-gradient-to-tr from-purple-600 via-violet-400 to-fuchsia-200 text-white">{t("adminExtra.content.themePurple")}</option>
                  <option value="bg-gradient-to-tr from-rose-600 via-rose-400 to-pink-200 text-white">{t("adminExtra.content.themeRose")}</option>
                </select>
              </div>

              <div className="pt-3 border-t border-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTestimonialModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border cursor-pointer"
                >
                  {t("adminExtra.common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2 rounded-lg bg-accent text-accent-foreground font-bold uppercase tracking-wider hover:opacity-90 shadow-xs cursor-pointer"
                >
                  {isPending ? t("adminExtra.content.saving") : t("common.save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
