"use client";

import React, { useEffect } from "react";
import {
  Search,
  MapPin,
  ShieldCheck,
  Star,
  ArrowRight,
  X,
  Lock,
  UserPlus,
  LogIn,
  Briefcase,
  Loader2,
} from "lucide-react";

export interface PublicWorkerResult {
  id: string;
  full_name: string;
  bio?: string | null;
  skills?: string[] | null;
  district?: string | null;
  hourly_rate?: number | string | null;
  is_verified?: boolean;
  availability?: string | null;
  avg_rating?: number | string | null;
  total_ratings?: number | string | null;
}

interface PublicWorkerSearchSectionProps {
  isOpen: boolean;
  query: string;
  availableOnly: boolean;
  workers: PublicWorkerResult[];
  loading: boolean;
  error: string | null;
  selectedWorker: PublicWorkerResult | null;
  onQueryChange: (value: string) => void;
  onSubmitSearch: (queryText: string) => void;
  onToggleAvailableOnly: (next: boolean) => void;
  onCloseResults: () => void;
  onSelectWorker: (worker: PublicWorkerResult) => void;
  onCloseAuthModal: () => void;
}

export function PublicWorkerSearchSection({
  isOpen,
  query,
  availableOnly,
  workers,
  loading,
  error,
  selectedWorker,
  onQueryChange,
  onSubmitSearch,
  onToggleAvailableOnly,
  onCloseResults,
  onSelectWorker,
  onCloseAuthModal,
}: PublicWorkerSearchSectionProps) {
  useEffect(() => {
    if (!selectedWorker) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseAuthModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedWorker, onCloseAuthModal]);

  return (
    <>
      {isOpen && (
        <section
          id="guest-search-results"
          className="px-4 md:px-10 max-w-[1492px] mx-auto -mt-4 mb-12 relative z-20"
        >
          <div className="rounded-[28px] sm:rounded-[34px] bg-white border border-[#D9D7D0] shadow-xl p-5 sm:p-8 space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F0EFEB] pb-5">
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full mb-2">
                  <ShieldCheck size={13} />
                  <span>Live Dire Dawa Directory</span>
                </div>
                <h2 className="font-sans text-xl sm:text-2xl font-bold tracking-tight text-[#1B1B1B]">
                  {query.trim()
                    ? `Verified artisans matching “${query.trim()}”`
                    : "Verified Dire Dawa artisans available"}
                </h2>
                <p className="text-xs sm:text-sm text-[#666] mt-1">
                  Browse verified professionals live. Select any artisan account to sign up or log in and send a hiring request.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSubmitSearch(query);
                  }}
                  className="flex items-center gap-2 rounded-full border border-[#D9D7D0] bg-[#FAF9F5] px-3.5 py-1.5"
                >
                  <Search size={15} className="text-[#8C8880] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => onQueryChange(e.target.value)}
                    placeholder="Refine trade or district..."
                    className="bg-transparent text-xs sm:text-sm text-[#1B1B1B] placeholder:text-[#8C8880] focus:outline-none w-44 sm:w-56"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-full bg-[#1B1B1B] text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer hover:bg-black"
                  >
                    Search
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => onToggleAvailableOnly(!availableOnly)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition cursor-pointer flex items-center gap-2 ${
                    availableOnly
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-[#FAF9F5] text-[#1B1B1B] border-[#D9D7D0] hover:bg-[#F0EFEB]"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      availableOnly ? "bg-white" : "bg-emerald-500"
                    }`}
                  />
                  <span>Online Only</span>
                </button>

                <button
                  type="button"
                  onClick={onCloseResults}
                  className="w-9 h-9 rounded-full border border-[#D9D7D0] bg-[#FAF9F5] hover:bg-[#F0EFEB] text-[#1B1B1B] flex items-center justify-center cursor-pointer"
                  aria-label="Close search results"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Body */}
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#666]">
                <Loader2 size={26} className="animate-spin text-emerald-600" />
                <p className="text-xs font-medium">Searching verified Dire Dawa artisans...</p>
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : workers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D9D7D0] bg-[#FAF9F5] p-10 text-center space-y-2">
                <p className="text-sm font-bold text-[#1B1B1B]">
                  No verified artisans matched your filter right now.
                </p>
                <p className="text-xs text-[#666]">
                  Try another trade (Electrician, Plumber, Painter), clear the Online Only filter, or view all verified artisans.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange("");
                    onToggleAvailableOnly(false);
                    onSubmitSearch("");
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1B1B1B] text-white text-xs font-bold cursor-pointer hover:bg-black"
                >
                  Show All Verified Artisans
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {workers.map((worker) => {
                  const isOnline =
                    String(worker.availability || "available").toLowerCase() !== "offline";
                  const totalRatings = Number(worker.total_ratings || 0);
                  const numericRating = Number(worker.avg_rating || 0);
                  const skillsList = Array.isArray(worker.skills) ? worker.skills : [];
                  const initials = (worker.full_name || "A")
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  return (
                    <button
                      key={worker.id}
                      type="button"
                      onClick={() => onSelectWorker(worker)}
                      className="text-left rounded-[22px] border border-[#E2E0D8] bg-[#FAF9F5] hover:bg-white hover:border-[#1B1B1B] hover:shadow-lg transition-all p-5 flex flex-col justify-between gap-4 cursor-pointer group"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <h3 className="font-sans text-sm sm:text-base font-bold text-[#1B1B1B] truncate">
                                  {worker.full_name}
                                </h3>
                                {worker.is_verified && (
                                  <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
                                )}
                              </div>
                              <div className="flex items-center gap-1 text-xs text-[#666] mt-0.5">
                                <MapPin size={12} className="shrink-0 text-[#8C8880]" />
                                <span className="truncate">{worker.district || "Dire Dawa"}</span>
                              </div>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border ${
                              isOnline
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-zinc-100 text-zinc-600 border-zinc-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isOnline ? "bg-emerald-500" : "bg-zinc-400"
                              }`}
                            />
                            {isOnline ? "Online" : "Offline"}
                          </span>
                        </div>

                        {skillsList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {skillsList.slice(0, 3).map((skill) => (
                              <span
                                key={skill}
                                className="px-2.5 py-0.5 rounded-full bg-white border border-[#E2E0D8] text-[11px] font-semibold text-[#1B1B1B]"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}

                        {worker.bio && (
                          <p className="text-xs text-[#666] line-clamp-2 leading-relaxed">
                            {worker.bio}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#E8E6DF] flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1 font-bold text-[#1B1B1B]">
                            <Star size={13} className="text-amber-500 fill-amber-500" />
                            {totalRatings > 0 ? numericRating.toFixed(1) : "New"}
                          </span>
                          {worker.hourly_rate ? (
                            <span className="font-mono text-[#666]">
                              {Number(worker.hourly_rate).toLocaleString()} ETB/hr
                            </span>
                          ) : null}
                        </div>

                        <span className="inline-flex items-center gap-1 font-bold text-[#1B1B1B] group-hover:text-emerald-700 transition-colors">
                          <span>View & Hire</span>
                          <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Auth Gate Modal when unauthenticated visitor clicks a worker account */}
      {selectedWorker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={onCloseAuthModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-worker-auth-title"
        >
          <div
            className="w-full max-w-md rounded-[28px] bg-white border border-[#D9D7D0] shadow-2xl p-6 sm:p-7 space-y-5 text-[#1B1B1B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <Lock size={19} />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-700 block">
                    Sign Up or Log In Required
                  </span>
                  <h3
                    id="guest-worker-auth-title"
                    className="font-sans text-lg font-bold text-[#1B1B1B] leading-snug"
                  >
                    Connect with {selectedWorker.full_name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseAuthModal}
                className="w-8 h-8 rounded-full border border-[#E2E0D8] hover:bg-[#FAF9F5] flex items-center justify-center text-[#666] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF9F5] border border-[#E8E6DF] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#1B1B1B] flex items-center gap-1.5">
                  {selectedWorker.full_name}
                  {selectedWorker.is_verified && (
                    <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                  )}
                </span>
                <span className="text-[11px] font-semibold text-[#666]">
                  {selectedWorker.district || "Dire Dawa"}
                </span>
              </div>
              {Array.isArray(selectedWorker.skills) && selectedWorker.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedWorker.skills.slice(0, 3).map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 rounded-full bg-white border border-[#E2E0D8] text-[10px] font-semibold text-[#1B1B1B]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-xs text-[#666] leading-relaxed pt-1">
                Create a free DireSkill account or log in to inspect full verified credentials, message this artisan, and initiate a PIN-signed Chapa contract.
              </p>
            </div>

            <div className="space-y-2.5">
              <a
                href={`/register/client?next=${encodeURIComponent(`/client/worker/${selectedWorker.id}`)}`}
                className="w-full py-3 px-4 rounded-full bg-[#1B1B1B] hover:bg-black text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <UserPlus size={15} />
                <span>Sign Up as Client to Book</span>
              </a>

              <a
                href={`/login?next=${encodeURIComponent(`/client/worker/${selectedWorker.id}`)}`}
                className="w-full py-3 px-4 rounded-full bg-[#FAF9F5] hover:bg-[#F0EFEB] text-[#1B1B1B] border border-[#D9D7D0] text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <LogIn size={15} />
                <span>Already Have an Account? Log In</span>
              </a>
            </div>

            <div className="pt-2 border-t border-[#F0EFEB] flex items-center justify-between text-[11px] text-[#666]">
              <span className="inline-flex items-center gap-1.5">
                <Briefcase size={13} className="text-emerald-600" />
                <span>Looking to offer your trade skills?</span>
              </span>
              <a
                href="/register/worker"
                className="font-bold text-[#1B1B1B] hover:text-emerald-700 underline underline-offset-2"
              >
                Join as Artisan
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
