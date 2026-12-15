"use client";

import { motion, useReducedMotion } from "motion/react";
import { FileText, Link2, QrCode, ScanLine, Sparkles } from "lucide-react";

export interface OrbitCardsHeroProps {
  locale?: "ar" | "en";
  className?: string;
}

/**
 * Decorative product visual for the MRF-QR landing page.
 * The orbit is CSS/motion-driven, responsive, and uses no external image assets.
 */
export function OrbitCardsHero({ locale = "ar", className = "" }: OrbitCardsHeroProps) {
  const isAr = locale === "ar";
  const reduceMotion = useReducedMotion();
  const items = [
    { icon: Link2, title: isAr ? "روابطك" : "Your links", detail: isAr ? "كل حضورك في مكان واحد" : "Your presence, unified", className: "orbit-card-one" },
    { icon: FileText, title: "PDF", detail: isAr ? "ملفات دائمة" : "Living documents", className: "orbit-card-two" },
    { icon: ScanLine, title: isAr ? "التحليلات" : "Analytics", detail: isAr ? "كل مسحة محسوبة" : "Every scan measured", className: "orbit-card-three" },
  ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`relative isolate h-full min-h-[250px] w-full overflow-hidden rounded-2xl bg-[#0B1221] text-white sm:min-h-[330px] ${className}`}
      aria-label={isAr ? "تصوير ثلاثي الأبعاد لمنظومة MRF-QR" : "MRF-QR product visualization"}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(83,99,217,.28),transparent_58%),linear-gradient(135deg,#111D35,#080D19)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,.14)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.14)_1px,transparent_1px)] [background-size:32px_32px]" />
      <div className="absolute left-1/2 top-1/2 h-[72%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#AAB4FF]/30" />
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-[84%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D9AE57]/25"
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 38, repeat: Infinity, ease: "linear" }}
      />
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-[58%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#AAB4FF]/35"
        animate={reduceMotion ? undefined : { rotate: -360 }}
        transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
      />

      <div className="absolute left-1/2 top-1/2 z-10 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[28px] border border-white/20 bg-gradient-to-br from-[#25365B] to-[#111B30] shadow-[0_24px_70px_-20px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.2)] sm:h-36 sm:w-36 sm:rounded-[34px]">
        <div className="mb-2 grid h-12 w-12 place-items-center rounded-2xl bg-[#D9AE57] text-[#0B1221] shadow-lg sm:h-14 sm:w-14">
          <QrCode className="h-8 w-8 sm:h-9 sm:w-9" strokeWidth={1.8} />
        </div>
        <span className="text-sm font-black tracking-[.18em] text-white sm:text-base">MRF-QR</span>
        <span className="mt-1 text-[9px] font-medium tracking-[.16em] text-[#D9AE57]">DYNAMIC • PERMANENT</span>
      </div>

      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.title}
            className={`absolute z-20 flex min-w-[112px] items-center gap-2 rounded-xl border border-white/15 bg-[#F9FAFF]/95 px-3 py-2.5 text-[#111827] shadow-[0_16px_36px_-18px_rgba(0,0,0,.8)] backdrop-blur-md sm:min-w-[148px] sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3 ${item.className}`}
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.92 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: [0, index % 2 ? -7 : 7, 0], scale: 1 }}
            transition={reduceMotion ? undefined : { opacity: { duration: 0.6, delay: index * 0.12 }, y: { duration: 5 + index, repeat: Infinity, ease: "easeInOut", delay: index * 0.2 } }}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#5363D9]/10 text-[#5363D9] sm:h-10 sm:w-10 sm:rounded-xl">
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold sm:text-sm">{item.title}</span>
              <span className="mt-0.5 block truncate text-[9px] text-slate-500 sm:text-[10px]">{item.detail}</span>
            </span>
          </motion.div>
        );
      })}

      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur sm:bottom-6 sm:left-6 sm:text-xs">
        <Sparkles className="h-3.5 w-3.5 text-[#D9AE57]" />
        {isAr ? "منظومة رقمية مترابطة" : "One connected digital ecosystem"}
      </div>
      <style>{`
        .orbit-card-one { left: 5%; top: 16%; }
        .orbit-card-two { right: 4%; top: 18%; }
        .orbit-card-three { left: 50%; bottom: 9%; transform: translateX(-50%); }
        @media (max-width: 420px) {
          .orbit-card-one { left: 2%; top: 12%; }
          .orbit-card-two { right: 2%; top: 12%; }
          .orbit-card-three { bottom: 7%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .orbit-card-one, .orbit-card-two, .orbit-card-three { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

export default OrbitCardsHero;
