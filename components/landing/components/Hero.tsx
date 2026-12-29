"use client";
import React, { useState, useRef } from 'react';
import { Search, ArrowRight, ChevronDown } from 'lucide-react';
import { motion, useScroll, useTransform, useSpring } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';

interface HeroProps {
  onSearch: (query: string) => void;
  onExploreStudio: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onSearch, onExploreStudio }) => {
  const { t } = useLanguage();
  const [searchInput, setSearchInput] = useState('');
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"]
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 26,
    restDelta: 0.001
  });

  const imageY = useTransform(smoothProgress, [0, 1], [0, 40]);
  const imageScale = useTransform(smoothProgress, [0, 1], [1, 1.03]);
  const textY = useTransform(smoothProgress, [0, 0.6], [0, -14]);

  const popularTrades = [
    t.hero.trades.electrician,
    t.hero.trades.plumber,
    t.hero.trades.painter,
    t.hero.trades.carpenter,
    t.hero.trades.finishing
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchInput);
  };

  return (
    <section
      ref={heroRef}
      id="hero"
      className="hero-viewport-fit pt-24 sm:pt-28 lg:pt-24 xl:pt-28 2xl:pt-[132px] px-4 sm:px-6 md:px-10 max-w-[1728px] mx-auto flex flex-col items-center text-center relative overflow-visible bg-[#FAF9F5] pb-10 sm:pb-12 lg:pb-14"
    >
      {/* Top Text Content with Scroll-Driven Subtle Lift */}
      <motion.div
        style={{ y: textY }}
        className="flex flex-col items-center w-full"
      >
        {/* Main Display Headline immediately visible above the fold */}
        <h1
          className="font-sans text-[clamp(1.85rem,4.1vw,2.9rem)] xl:text-[52px] 2xl:text-[72px] font-bold text-balance max-w-4xl xl:max-w-5xl mb-2.5 sm:mb-3.5 text-[#1B1B1B] tracking-[-0.04em] leading-[1.06]"
        >
          {t.hero.title}
        </h1>

        {/* Subtitle */}
        <p
          className="font-sans text-sm sm:text-base xl:text-lg text-[#66635C] max-w-xl xl:max-w-2xl mb-4 sm:mb-5 lg:mb-6 leading-relaxed font-normal text-balance"
        >
          {t.hero.subtitle}
        </p>

        {/* Interactive Search Bar & Popular Trades */}
        <div
          className="w-full max-w-xl xl:max-w-2xl mb-4 sm:mb-6 lg:mb-7 relative z-20"
        >
          <form
            onSubmit={handleSearch}
            className="bg-white rounded-full p-1.5 sm:p-2 border border-[#D9D7D0] shadow-lg flex items-center gap-1.5 sm:gap-2 focus-within:ring-2 focus-within:ring-black/15 transition-all"
          >
            <div className="flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 flex-1 min-w-0">
              <Search size={17} className="text-[#8C8880] shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder={t.hero.searchPlaceholder}
                className="w-full min-w-0 text-xs sm:text-sm text-[#1B1B1B] placeholder:text-[#8C8880] bg-transparent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 sm:px-6 py-2 sm:py-2.5 rounded-full bg-black hover:bg-[#181818] text-white text-[11px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all hover:scale-105 active:scale-95 shrink-0 cursor-pointer"
            >
              {t.hero.searchButton}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mt-3 text-[11px] sm:text-xs">
            <span className="text-[#8C8880] font-medium mr-1">{t.hero.popularLabel}</span>
            {popularTrades.map(trade => (
              <button
                key={trade}
                onClick={() => onSearch(trade)}
                className="px-2.5 sm:px-3 py-1 rounded-full bg-white/90 hover:bg-white text-[#1B1B1B] border border-[#D9D7D0]/70 font-medium whitespace-nowrap transition-all shadow-2xs cursor-pointer"
              >
                {trade}
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Hero Big Rounded Image Container immediately visible above the fold */}
      <div
        style={{ backgroundImage: "url('/images/diredawa_station.jpg')" }}
        className="w-full max-w-[1492px] bg-[#F0EFEB] bg-cover bg-center overflow-hidden shadow-2xl relative z-10 rounded-[24px] sm:rounded-[34px] md:rounded-[40px] h-[250px] sm:h-[340px] md:h-[390px] lg:h-[clamp(220px,36vh,440px)] xl:h-[clamp(280px,42vh,540px)] 2xl:h-[660px] border border-[#D9D7D0]/40 group touch-pan-y"
      >
        <motion.img
          style={{ y: imageY, scale: imageScale }}
          alt="Historic Dire Dawa Railway Station · Dire Dawa, Ethiopia"
          className="absolute inset-0 w-full h-full object-cover will-change-transform pointer-events-none select-none"
          src="/images/diredawa_station.jpg"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent pointer-events-none"></div>

        {/* Ambient Overlay Badges on Hero */}
        <div className="absolute bottom-3 sm:bottom-6 lg:bottom-8 left-3 sm:left-6 lg:left-8 right-3 sm:right-6 lg:right-8 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4 pointer-events-auto">
          <div className="max-w-full bg-white/90 backdrop-blur-xl border border-white/60 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full shadow-lg flex flex-wrap items-center justify-center gap-2 text-center">
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.7)] animate-pulse"></span>
            <span className="text-[11px] sm:text-xs font-semibold text-[#1B1B1B] tracking-wide">
              {t.trustCollage.cards.fayda.badge}
            </span>
            <span className="text-xs text-[#66635C] hidden md:inline">· Dire Dawa, Ethiopia</span>
          </div>

          <div className="max-w-full flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => onSearch('')}
              className="bg-white/95 hover:bg-white text-[#1B1B1B] backdrop-blur-xl border border-white/60 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all hover:scale-105 active:scale-95 shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <span>{t.hero.exploreStudio}</span>
              <ArrowRight size={13} />
            </button>
            <button
              onClick={onExploreStudio}
              className="bg-black hover:bg-[#151515] text-white px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all hover:scale-105 active:scale-95 shadow-xl cursor-pointer"
            >
              {t.hero.hireDirectly}
            </button>
          </div>
        </div>
      </div>

      {/* Floating Scroll Indicator to guide user downwards */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1, duration: 0.8 }}
        className="mt-8 flex flex-col items-center gap-1.5 text-[#8C8880] select-none"
      >
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] font-medium">
          Scroll to explore
        </span>
        <motion.div
          animate={{ y: [0, 5, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
        >
          <ChevronDown size={14} className="text-[#8C8880]" />
        </motion.div>
      </motion.div>
    </section>
  );
};

