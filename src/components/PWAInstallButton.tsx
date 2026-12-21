import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import type { LocaleCode } from '../types';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ locale, isLight = false }: { locale: LocaleCode; isLight?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[10px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          isLight
            ? 'text-[#8A5D12] bg-[#FAF6EC] border border-[#D7B46A]/70 hover:bg-[#F3E9CE]'
            : 'text-[#D7B46A] bg-[#D7B46A]/10 border border-[#D7B46A]/40 hover:bg-[#D7B46A]/20'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[10px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            isLight
              ? 'text-[#0B1221] bg-white border border-[#DFDCD2] hover:border-[#966B1D]/50'
              : 'text-[#C5CFDE] bg-white/[0.03] border border-white/[0.1] hover:border-white/25 hover:text-white'
          }`}
        >
          <Smartphone className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#966B1D]' : 'text-[#D7B46A]'}`} />
          <span>{locale === 'ar' ? 'تثبيت على الآيفون' : 'Install App'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div
              dir={locale === 'ar' ? 'rtl' : 'ltr'}
              className="w-full max-w-sm rounded-2xl bg-[#0d1524] border border-[#24324a] p-6 text-[#F5F2EB] shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold text-white">
                  {locale === 'ar' ? 'تثبيت MRF-QR على جهازك' : 'Install MRF-QR on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-300 leading-relaxed">
                {locale === 'ar' ? (
                  <>
                    1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari.
                    <br />
                    2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> icon in Safari’s toolbar.
                    <br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#D7B46A] py-2.5 text-xs font-bold text-[#09111D] hover:bg-[#E4BE70] transition-colors cursor-pointer"
              >
                {locale === 'ar' ? 'حسناً' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({ locale }: { locale: LocaleCode }) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className="fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-[#09111D] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {locale === 'ar'
          ? 'وضع عدم الاتصال — يتم استخدام النسخة المحفوظة.'
          : 'Offline Mode — Cached data is being used.'}
      </span>
    </div>
  );
}
