"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { translations, Language, TranslationKey } from '@/lib/translations';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  tSafe: (key: string, fallback?: string, params?: Record<string, string | number>) => string;
  tEnum: (prefix: string, value: string | null | undefined, fallback?: string) => string;
  dateLocale: string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function interpolate(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('direskill-lang');
      const legacyLanding = localStorage.getItem('direskill_language');
      let resolved: Language = 'en';

      if (saved === 'en' || saved === 'am' || saved === 'om') {
        resolved = saved;
      } else if (legacyLanding === 'አማ') {
        resolved = 'am';
      } else if (legacyLanding === 'ORO') {
        resolved = 'om';
      }

      setLanguageState(resolved);
      document.documentElement.lang = resolved;
    } catch {
      // Ignore local storage errors
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('direskill-lang', lang);
      const landingCode = lang === 'am' ? 'አማ' : lang === 'om' ? 'ORO' : 'EN';
      localStorage.setItem('direskill_language', landingCode);
      document.documentElement.lang = lang;
    } catch {
      // Ignore local storage errors
    }
  };

  const lookup = (key: string): string | undefined => {
    const langRecord = translations[language] as Record<string, string> | undefined;
    const langVal = langRecord?.[key];
    if (langVal !== undefined) return langVal;
    const enVal = (translations['en'] as Record<string, string>)?.[key];
    if (enVal !== undefined) return enVal;
    return undefined;
  };

  const t = (key: TranslationKey, params?: Record<string, string | number>): string => {
    const val = lookup(key as string);
    return interpolate(val ?? String(key), params);
  };

  const tSafe = (key: string, fallback?: string, params?: Record<string, string | number>): string => {
    const val = lookup(key);
    return interpolate(val ?? fallback ?? key, params);
  };

  const tEnum = (prefix: string, value: string | null | undefined, fallback?: string): string => {
    if (!value) return fallback ?? "";
    const normalized = String(value).trim().toLowerCase().replace(/\s+/g, "_");
    const val = lookup(`${prefix}.${normalized}`);
    if (val !== undefined) return val;
    return fallback ?? String(value).replaceAll("_", " ");
  };

  const dateLocale = language === 'am' ? 'am-ET' : language === 'om' ? 'om-ET' : 'en-US';

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, tSafe, tEnum, dateLocale }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
