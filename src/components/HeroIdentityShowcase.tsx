import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Contact,
  FileText,
  Globe,
  MapPin,
  QrCode,
  RefreshCw,
} from 'lucide-react';

interface HeroIdentityShowcaseProps {
  isAr: boolean;
  isLight: boolean;
  qrLightUrl: string;
  qrDarkUrl: string;
  onOpenDemo: () => void;
}

export function HeroIdentityShowcase({
  isAr,
  isLight,
  qrLightUrl,
  qrDarkUrl,
  onOpenDemo,
}: HeroIdentityShowcaseProps) {
  const [activeTab, setActiveTab] = useState<'card' | 'pass'>('card');
  const [passVersion, setPassVersion] = useState<'v1' | 'v2'>('v2');
  const [portraitError, setPortraitError] = useState(false);

  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="w-full max-w-[360px] mx-auto select-none">
      {/* Minimal Segmented View Switcher */}
      <div
        role="tablist"
        aria-label={isAr ? 'اختر عرض المعاينة' : 'Choose showcase view'}
        className={`grid grid-cols-2 gap-1 p-1 rounded-xl border mb-3 ${
          isLight
            ? 'bg-white/90 border-[#DFDCD2] shadow-xs'
            : 'bg-[#0E182B] border-white/[0.1]'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'card'}
          onClick={() => setActiveTab('card')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'card'
              ? isLight
                ? 'bg-[#0B1221] text-[#F0D58A]'
                : 'bg-[#D7B46A] text-[#09111D]'
              : isLight
                ? 'text-slate-600 hover:text-[#0B1221]'
                : 'text-[#A8B3C7] hover:text-white'
          }`}
        >
          <Contact className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'البطاقة الرقمية' : 'Digital Card'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pass'}
          onClick={() => setActiveTab('pass')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'pass'
              ? isLight
                ? 'bg-[#0B1221] text-[#F0D58A]'
                : 'bg-[#D7B46A] text-[#09111D]'
              : isLight
                ? 'text-slate-600 hover:text-[#0B1221]'
                : 'text-[#A8B3C7] hover:text-white'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'جواز QR الذكي' : 'Smart QR Pass'}</span>
        </button>
      </div>

      {/* Architectural Obsidian & Brushed-Gold Monolith Card */}
      <div
        className={`relative rounded-[26px] overflow-hidden border ${
          isLight
            ? 'bg-[#FFFFFF] border-[#DDD8CC] shadow-[0_24px_60px_-18px_rgba(11,18,33,0.18)]'
            : 'bg-[#0B1424] border-[#D7B46A]/25 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.65)]'
        }`}
      >
        {/* Hairline Metallic Top Rim */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: isLight
              ? 'linear-gradient(90deg, transparent 0%, #C69749 35%, #966B1D 50%, #C69749 65%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(56,217,255,0.5) 28%, #F5DEA0 50%, rgba(215,180,106,0.8) 72%, transparent 100%)',
          }}
        />

        {activeTab === 'card' ? (
          <div>
            {/* Seamless Editorial Portrait Header */}
            <div className="relative h-[176px] w-full overflow-hidden bg-[#101A2B]">
              {!portraitError ? (
                <img
                  src="/mrfcorb-portrait.jpg"
                  alt={isAr ? 'محمد رمزي — MRF-QR' : 'Muhammad Ramzi — MRF-QR'}
                  onError={() => setPortraitError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#13203A] to-[#0B1424]">
                  <span className="text-3xl font-extrabold tracking-tight text-[#D7B46A]">
                    MRF
                  </span>
                </div>
              )}

              {/* Seamless Gradient Scrim into Card Body */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: isLight
                    ? 'linear-gradient(180deg, rgba(11,18,33,0.08) 0%, rgba(11,18,33,0.18) 55%, #FFFFFF 100%)'
                    : 'linear-gradient(180deg, rgba(9,17,29,0.12) 0%, rgba(11,20,36,0.35) 55%, #0B1424 100%)',
                }}
              />
            </div>

            {/* Identity Core */}
            <div className="px-5 pb-5 -mt-6 relative z-10 space-y-4">
              <div className="text-center space-y-1">
                <h2
                  className={`text-xl font-extrabold tracking-tight ${
                    isLight ? 'text-[#0B1221]' : 'text-white'
                  }`}
                >
                  {isAr ? 'محمد رمزي' : 'Muhammad Ramzi'}
                </h2>
                <div
                  className={`flex items-center justify-center gap-1.5 text-[11px] font-mono ${
                    isLight ? 'text-[#8A5D12]' : 'text-[#E5C77B]'
                  }`}
                  dir="ltr"
                >
                  <span>@mrfcorb</span>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span className={isLight ? 'text-slate-500' : 'text-[#8DA1BF]'}>
                    mrf-qr.shop
                  </span>
                </div>
              </div>

              {/* Primary Brushed-Gold vCard Action */}
              <button
                type="button"
                onClick={onOpenDemo}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-[#0B1221] text-[#F0D58A] hover:bg-[#17233D]'
                    : 'bg-gradient-to-r from-[#E6C97E] via-[#D7B46A] to-[#C69749] text-[#09111D] hover:brightness-105'
                }`}
              >
                <Contact className="w-4 h-4 shrink-0" />
                <span>
                  {isAr ? 'حفظ بطاقة الاتصال · vCard' : 'Save Contact Card · vCard'}
                </span>
              </button>

              {/* Monochrome-Luxury Link Stack */}
              <div className="space-y-2">
                {[
                  {
                    icon: Globe,
                    title: isAr ? 'صفحة الروابط والمنصات' : 'Social & Web Links',
                    meta: isAr ? 'مباشر' : 'Live',
                  },
                  {
                    icon: FileText,
                    title: isAr ? 'السيرة الذاتية — PDF' : 'Executive CV — PDF',
                    meta: 'v2',
                  },
                  {
                    icon: MapPin,
                    title: isAr ? 'الموقع والاتصال المباشر' : 'Location & Direct Call',
                    meta: isAr ? 'خرائط' : 'Maps',
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.title}
                      type="button"
                      onClick={onOpenDemo}
                      className={`group w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-start transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-[#FAF8F4] border-[#E6E2D8] hover:border-[#C69749] hover:bg-[#F5EFE0]'
                          : 'bg-white/[0.03] border-white/[0.08] hover:border-[#D7B46A]/45 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isLight
                              ? 'bg-[#0B1221]/[0.06] text-[#8A5D12]'
                              : 'bg-[#D7B46A]/12 text-[#F0D58A]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span
                          className={`text-xs font-bold truncate ${
                            isLight ? 'text-[#0B1221]' : 'text-[#EEF2F7]'
                          }`}
                        >
                          {row.title}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            isLight ? 'text-slate-500' : 'text-[#8DA1BF]'
                          }`}
                        >
                          {row.meta}
                        </span>
                        <DirArrow
                          className={`w-3.5 h-3.5 transition-transform ${
                            isAr
                              ? 'group-hover:-translate-x-0.5'
                              : 'group-hover:translate-x-0.5'
                          } ${isLight ? 'text-[#966B1D]' : 'text-[#D7B46A]'}`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Integrated Live QR Footer Dock */}
              <div
                className={`pt-3 mt-1 border-t flex items-center justify-between gap-3 ${
                  isLight ? 'border-[#ECE8DE]' : 'border-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-white p-1 border border-[#D7B46A]/45 shrink-0 flex items-center justify-center">
                    {qrLightUrl ? (
                      <img
                        src={qrLightUrl}
                        alt="mrf-qr.shop/@mrfcorb QR"
                        className="w-full h-full object-contain block"
                      />
                    ) : (
                      <QrCode className="w-6 h-6 text-[#0B1221]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-bold truncate ${
                        isLight ? 'text-[#0B1221]' : 'text-white'
                      }`}
                    >
                      {isAr ? 'امسح لفتح الصفحة' : 'Scan to open live'}
                    </div>
                    <div
                      className={`text-[10px] font-mono truncate ${
                        isLight ? 'text-slate-500' : 'text-[#8DA1BF]'
                      }`}
                      dir="ltr"
                    >
                      mrf-qr.shop/@mrfcorb
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenDemo}
                  className={`text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                    isLight ? 'text-[#8A5D12] hover:text-[#0B1221]' : 'text-[#F0D58A] hover:text-white'
                  }`}
                >
                  <span>{isAr ? 'معاينة' : 'Open'}</span>
                  <DirArrow className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* TAB 2: Bespoke Brushed-Metal Dynamic QR Pass */
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div
                  className={`text-[11px] font-bold ${
                    isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                  }`}
                >
                  {isAr ? 'بطاقة QR ديناميكية' : 'Dynamic QR Pass'}
                </div>
                <div
                  className={`text-sm font-extrabold ${
                    isLight ? 'text-[#0B1221]' : 'text-white'
                  }`}
                >
                  {isAr ? 'رمز ثابت · محتوى متجدد' : 'Static code · Live target'}
                </div>
              </div>
              <span
                className={`text-xs font-mono font-bold ${
                  isLight ? 'text-[#0B1221]' : 'text-[#D7B46A]'
                }`}
                dir="ltr"
              >
                MRF-QR
              </span>
            </div>

            {/* Precision Optical QR Plate with Corner Registration Brackets */}
            <div
              className={`relative rounded-2xl p-6 flex flex-col items-center justify-center border ${
                isLight
                  ? 'bg-[#FAF8F4] border-[#E4DFD3]'
                  : 'bg-[#070E1A] border-[#D7B46A]/20'
              }`}
            >
              <div className="relative p-3 rounded-xl bg-white shadow-sm border border-[#D7B46A]/35">
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -start-1.5 w-3.5 h-3.5 border-t-2 border-s-2 border-[#D7B46A] rounded-tl-xs"
                />
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -end-1.5 w-3.5 h-3.5 border-t-2 border-e-2 border-[#D7B46A] rounded-tr-xs"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 -start-1.5 w-3.5 h-3.5 border-b-2 border-s-2 border-[#D7B46A] rounded-bl-xs"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 -end-1.5 w-3.5 h-3.5 border-b-2 border-e-2 border-[#D7B46A] rounded-br-xs"
                />
                {qrLightUrl || qrDarkUrl ? (
                  <img
                    src={qrLightUrl || qrDarkUrl}
                    alt="MRF-QR dynamic pass preview"
                    className="w-36 h-36 object-contain block"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center">
                    <QrCode className="w-16 h-16 text-[#0B1221]" />
                  </div>
                )}
              </div>

              <div
                className={`mt-3 text-[11px] font-mono ${
                  isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
                }`}
                dir="ltr"
              >
                mrf-qr.shop/@mrfcorb
              </div>
            </div>

            {/* Interactive File Version Swap Inside Pass */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className={isLight ? 'text-slate-500' : 'text-[#9EB0CA]'}>
                  {isAr ? 'الملف المرتبط بالرمز الآن:' : 'Currently linked PDF:'}
                </span>
                <button
                  type="button"
                  onClick={() => setPassVersion((v) => (v === 'v2' ? 'v1' : 'v2'))}
                  className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                    isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isAr ? 'تبديل الإصدار' : 'Swap version'}</span>
                </button>
              </div>
              <div
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${
                  isLight
                    ? 'bg-[#FAF8F4] border-[#E4DFD3]'
                    : 'bg-white/[0.04] border-white/[0.1]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText
                    className={`w-4 h-4 shrink-0 ${
                      isLight ? 'text-[#966B1D]' : 'text-[#D7B46A]'
                    }`}
                  />
                  <span
                    className={`text-xs font-mono font-bold truncate ${
                      isLight ? 'text-[#0B1221]' : 'text-white'
                    }`}
                    dir="ltr"
                  >
                    {passVersion === 'v2' ? 'MRF-Profile-2026.pdf' : 'MRF-Profile-2025.pdf'}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold shrink-0 ${
                    passVersion === 'v2'
                      ? isLight
                        ? 'text-emerald-700'
                        : 'text-[#6EE7A8]'
                      : isLight
                        ? 'text-slate-500'
                        : 'text-[#9EB0CA]'
                  }`}
                >
                  {passVersion.toUpperCase()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDemo}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isLight
                  ? 'bg-[#0B1221] text-[#F0D58A] hover:bg-[#17233D]'
                  : 'bg-gradient-to-r from-[#E6C97E] via-[#D7B46A] to-[#C69749] text-[#09111D] hover:brightness-105'
              }`}
            >
              <span>{isAr ? 'افتح الصفحة الحية' : 'Open live page'}</span>
              <DirArrow className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
