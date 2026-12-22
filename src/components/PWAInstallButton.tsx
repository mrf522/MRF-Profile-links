import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Smartphone, Wifi, WifiOff, X } from 'lucide-react';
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
        aria-label={locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold rounded-[10px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          isLight
            ? 'text-[#8A5D12] bg-[#FAF6EC] border border-[#D7B46A]/70 hover:bg-[#F3E9CE]'
            : 'text-[#D7B46A] bg-[#D7B46A]/10 border border-[#D7B46A]/40 hover:bg-[#D7B46A]/20'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
        <span className="sm:hidden">{locale === 'ar' ? 'تثبيت' : 'Get'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label={locale === 'ar' ? 'تثبيت على الآيفون' : 'Install App'}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold rounded-[10px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            isLight
              ? 'text-[#0B1221] bg-white border border-[#DFDCD2] hover:border-[#966B1D]/50'
              : 'text-[#C5CFDE] bg-white/[0.03] border border-white/[0.1] hover:border-white/25 hover:text-white'
          }`}
        >
          <Smartphone className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#966B1D]' : 'text-[#D7B46A]'}`} />
          <span className="hidden sm:inline">{locale === 'ar' ? 'تثبيت على الآيفون' : 'Install App'}</span>
          <span className="sm:hidden">{locale === 'ar' ? 'تثبيت' : 'Get'}</span>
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
  const wasOfflineRef = useRef(false);
  const [showReconnected, setShowReconnected] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setShowReconnected(false);
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      const timer = window.setTimeout(() => setShowReconnected(false), 3200);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  useEffect(() => {
    const handleNeedRefresh = () => setUpdateReady(true);
    window.addEventListener('mrfqr:sw-need-refresh', handleNeedRefresh);
    return () => {
      window.removeEventListener('mrfqr:sw-need-refresh', handleNeedRefresh);
    };
  }, []);

  const handleApplyUpdate = () => {
    if (typeof window.__mrfqrUpdateSW === 'function') {
      void window.__mrfqrUpdateSW(true);
    } else {
      window.location.reload();
    }
  };

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        className="fixed bottom-4 start-4 z-50 flex items-center gap-2.5 rounded-xl bg-[#191C24] border border-amber-400/50 px-3.5 py-2.5 text-xs font-semibold text-amber-200 shadow-2xl"
      >
        <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
        <span>
          {locale === 'ar'
            ? 'وضع عدم الاتصال — يتم استخدام النسخة المحفوظة.'
            : 'Offline mode — showing cached content.'}
        </span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 border border-amber-400/40 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>{locale === 'ar' ? 'إعادة' : 'Retry'}</span>
        </button>
      </div>
    );
  }

  if (showReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        className="fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-[#191C24] border border-emerald-400/45 px-3.5 py-2 text-xs font-semibold text-emerald-300 shadow-2xl"
      >
        <Wifi className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
        <span>{locale === 'ar' ? 'عاد الاتصال بالإنترنت.' : 'Back online.'}</span>
      </div>
    );
  }

  if (updateReady) {
    return (
      <div
        role="status"
        aria-live="polite"
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        className="fixed bottom-4 start-4 z-50 flex items-center gap-2.5 rounded-xl bg-[#191C24] border border-[#D7B46A]/50 px-3.5 py-2.5 text-xs font-semibold text-[#F5F7FB] shadow-2xl"
      >
        <span>
          {locale === 'ar' ? 'يتوفر تحديث جديد للتطبيق.' : 'A new version is available.'}
        </span>
        <button
          type="button"
          onClick={handleApplyUpdate}
          className="rounded-lg bg-[#D7B46A] px-2.5 py-1 text-[11px] font-bold text-[#09111D] hover:bg-[#E4BE70] cursor-pointer"
        >
          {locale === 'ar' ? 'تحديث' : 'Reload'}
        </button>
        <button
          type="button"
          onClick={() => setUpdateReady(false)}
          aria-label={locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return null;
}
