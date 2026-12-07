"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onVerify: (pin: string) => void;
  title?: string;
  description?: string;
}

export default function PinVerificationModal({ isOpen, onClose, onVerify, title, description }: Props) {
  const { t } = useLanguage();
  const resolvedTitle = title ?? t("pinModal.title");
  const resolvedDescription = description ?? t("pinModal.description");
  const [pin, setPin] = useState(["", "", "", ""]);
  const [error, setError] = useState(false);
  const inputRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

  useEffect(() => {
    if (isOpen) {
      setPin(["", "", "", ""]);
      setError(false);
      setTimeout(() => inputRefs[0].current?.focus(), 100);
    }
  }, [isOpen]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    
    const newPin = [...pin];
    newPin[index] = value.slice(-1);
    setPin(newPin);

    if (value && index < 3) {
      inputRefs[index + 1].current?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !pin[index] && index > 0) {
      inputRefs[index - 1].current?.focus();
    }
  };

  const handleSubmit = () => {
    const fullPin = pin.join("");
    if (fullPin.length === 4) {
      onVerify(fullPin);
    } else {
      setError(true);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />
          
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="relative w-full max-w-sm bg-card text-foreground border border-border rounded-3xl p-7 sm:p-8 shadow-2xl overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#45BA50] to-emerald-500" />
            
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-3 border border-emerald-500/30">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-600 dark:text-emerald-400">
                    <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <h2 className="text-xl font-black text-foreground tracking-tight">{resolvedTitle}</h2>
                <p className="text-xs text-muted-foreground font-medium leading-relaxed">{resolvedDescription}</p>
              </div>

              <div className="flex justify-center gap-3">
                {pin.map((digit, i) => (
                  <input
                    key={i}
                    ref={inputRefs[i]}
                    type="password"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    className={`w-14 h-16 bg-secondary border-2 rounded-2xl text-center text-2xl font-black text-foreground focus:outline-none transition-all ${
                      error ? "border-destructive/70" : digit ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "border-border focus:border-emerald-500/60"
                    }`}
                  />
                ))}
              </div>

              {error && (
                <p className="text-[10px] text-destructive font-black text-center uppercase tracking-widest">
                  {t("pinModal.enterAllDigits")}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  onClick={handleSubmit}
                  disabled={pin.some(d => !d)}
                  className="w-full h-12 bg-[#45BA50] hover:bg-[#3ea847] disabled:bg-muted disabled:text-muted-foreground text-white rounded-full font-black text-xs uppercase tracking-widest transition-all active:scale-[0.98] shadow-md cursor-pointer"
                >
                  {t("pinModal.confirmSignature")}
                </button>
                <button
                  onClick={onClose}
                  className="w-full h-12 bg-secondary border border-border hover:bg-secondary/80 text-muted-foreground hover:text-foreground rounded-full font-bold text-xs uppercase tracking-widest transition-all cursor-pointer"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
