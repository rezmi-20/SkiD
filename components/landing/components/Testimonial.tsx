"use client";
import React from 'react';
import { motion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';

interface ReviewCardItem {
  id: string;
  initial: string;
  name: string;
  role: string;
  trade: string;
  jobs: string;
  quote: string;
  avatarBg: string;
}

interface TestimonialProps {
  customTestimonials?: Array<{
    id: string;
    name: string;
    role: string;
    trade: string;
    jobs?: string;
    quote: string;
    language?: string;
    avatarBg?: string;
  }>;
}

export const Testimonial: React.FC<TestimonialProps> = ({ customTestimonials = [] }) => {
  const { t, language } = useLanguage();

  const normalizedCustom = (customTestimonials || []).map((ct, idx) => ({
    id: ct.id || `custom-rev-${idx}`,
    initial: (ct.name || "U").charAt(0).toUpperCase(),
    name: ct.name,
    role: ct.role,
    trade: ct.trade,
    jobs: ct.jobs || "Verified Job",
    language: ct.language || "EN",
    quote: ct.quote.startsWith("“") ? ct.quote : `“${ct.quote}”`,
    avatarBg: ct.avatarBg || 'bg-gradient-to-tr from-emerald-600 via-teal-400 to-emerald-200 text-white'
  }));

  const exactLangMatches = normalizedCustom.filter(
    ct => ct.language === language || (!ct.language && language === 'EN')
  );
  const combinedReviews: ReviewCardItem[] = exactLangMatches.length > 0 ? exactLangMatches : normalizedCustom;

  if (combinedReviews.length === 0) {
    return (
      <section id="reviews" className="py-16 sm:py-20 px-4 md:px-10 max-w-[1728px] mx-auto bg-[#FAF9F5] border-t border-[#E8E6DF]">
        <div className="max-w-[1000px] mx-auto rounded-[28px] border border-dashed border-[#D9D7D0] bg-white/80 p-8 sm:p-12 text-center space-y-3">
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-[#FF416C] block">
            {t.reviews.tag}
          </span>
          <h2 className="font-sans text-2xl sm:text-3xl font-bold tracking-tight text-[#1B1B1B]">
            {t.reviews.quote}
          </h2>
          <p className="text-sm text-[#666] max-w-xl mx-auto leading-relaxed">
            {t.reviews.subquote} Verified client and artisan stories published from Content Administration appear here live.
          </p>
        </div>
      </section>
    );
  }

  // Duplicate for seamless marquee animation only when active DB testimonials exist
  const baseTrack =
    combinedReviews.length >= 3
      ? combinedReviews
      : [...combinedReviews, ...combinedReviews, ...combinedReviews];
  const infiniteReviewsTrack1 = [...baseTrack, ...baseTrack];
  const infiniteReviewsTrack2 = [
    ...baseTrack.slice(Math.min(1, baseTrack.length)),
    ...baseTrack.slice(0, Math.min(1, baseTrack.length)),
    ...baseTrack,
  ];

  return (
    <section id="reviews" className="py-24 md:py-32 bg-[#FAF9F5] border-t border-[#E8E6DF] overflow-hidden">
      {/* Central Statement with Testimonials Title and scroll reveal */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-[1200px] mx-auto px-4 md:px-10 text-center mb-14 md:mb-18"
      >
        <span className="text-xs font-mono font-bold uppercase tracking-[0.25em] text-[#FF416C] mb-4 block">
          {t.reviews.tag}
        </span>
        <h2 className="font-sans text-[28px] sm:text-[38px] md:text-[48px] leading-[1.2] md:leading-[1.15] tracking-tight text-[#1B1B1B] font-normal max-w-[960px] mx-auto text-balance">
          {t.reviews.quote}
        </h2>
        <p className="mt-4 text-xs font-mono uppercase tracking-[0.2em] text-[#8C8880]">
          {t.reviews.subquote}
        </p>
      </motion.div>

      {/* Track 1: Sliding from Left to Right (Pauses on Hover) */}
      <motion.div
        initial={{ opacity: 0, x: -30 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full overflow-hidden marquee-container py-3 touch-pan-y"
      >
        <div className="animate-marquee-right flex gap-5 hover:[animation-play-state:paused] touch-pan-y">
          {infiniteReviewsTrack1.map((item, index) => (
            <div
              key={`${item.id}-t1-${index}`}
              className="w-[340px] sm:w-[420px] shrink-0 p-5 sm:p-6 rounded-[28px] bg-white border border-[#E4E2DA] shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between group cursor-default"
            >
              {/* Review Quote */}
              <p className="font-sans text-sm sm:text-[15px] text-[#333] leading-relaxed mb-5 font-normal italic">
                {item.quote}
              </p>

              {/* Author Info Bar matching the pill avatar card style from image */}
              <div className="flex items-center justify-between pt-4 border-t border-[#F0EFEB]">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-full ${item.avatarBg} flex items-center justify-center font-bold text-sm shadow-xs shrink-0`}>
                    {item.initial}
                  </div>
                  <div>
                    <h4 className="font-sans text-sm font-bold text-[#1B1B1B] leading-tight">
                      {item.name}
                    </h4>
                    <span className="text-xs text-[#8C8880] block">
                      {item.role}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[11px] font-mono font-bold text-[#1B1B1B] block">
                    {item.trade}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                    {item.jobs}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Track 2: Sliding in Reverse / Offset (Pauses on Hover) */}
      <motion.div
        initial={{ opacity: 0, x: 30 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full overflow-hidden marquee-container py-3 mt-2 touch-pan-y"
      >
        <div className="animate-marquee flex gap-5 hover:[animation-play-state:paused] touch-pan-y">
          {infiniteReviewsTrack2.map((item, index) => (
            <div
              key={`${item.id}-t2-${index}`}
              className="w-[340px] sm:w-[420px] shrink-0 p-5 sm:p-6 rounded-[28px] bg-white border border-[#E4E2DA] shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between group cursor-default"
            >
              {/* Review Quote */}
              <p className="font-sans text-sm sm:text-[15px] text-[#333] leading-relaxed mb-5 font-normal italic">
                {item.quote}
              </p>

              {/* Author Info Bar */}
              <div className="flex items-center justify-between pt-4 border-t border-[#F0EFEB]">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-full ${item.avatarBg} flex items-center justify-center font-bold text-sm shadow-xs shrink-0`}>
                    {item.initial}
                  </div>
                  <div>
                    <h4 className="font-sans text-sm font-bold text-[#1B1B1B] leading-tight">
                      {item.name}
                    </h4>
                    <span className="text-xs text-[#8C8880] block">
                      {item.role}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[11px] font-mono font-bold text-[#1B1B1B] block">
                    {item.trade}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                    {item.jobs}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  );
};

