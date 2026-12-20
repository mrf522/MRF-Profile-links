import type { MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, FileText, Mail, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import type { LocaleCode, SalesSettings } from '../types';

export type InfoPageKind = 'about' | 'contact' | 'terms' | 'privacy';

interface PublicInfoPageProps {
  page: InfoPageKind;
  locale: LocaleCode;
  isDark: boolean;
  salesSettings: SalesSettings;
  onNavigate: (path: string) => void;
}

function formatInternationalPhone(raw: string | undefined): { display: string; tel: string; wa: string } {
  let digits = String(raw || '07729298910').replace(/[^0-9]/g, '');
  if (!digits) digits = '9647729298910';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) digits = `964${digits.slice(1)}`;
  else if (digits.startsWith('7') && digits.length === 10) digits = `964${digits}`;
  const tel = `+${digits}`;
  return { display: tel, tel, wa: `https://wa.me/${digits}` };
}

export function PublicInfoPage({
  page,
  locale,
  isDark,
  salesSettings,
  onNavigate,
}: PublicInfoPageProps) {
  const isAr = locale === 'ar';
  const BackArrow = isAr ? ArrowRight : ArrowLeft;
  const phone = formatInternationalPhone(salesSettings.whatsappNumber);
  const supportEmail = 'mrf.corb@gmail.com';

  const cardCls = isDark
    ? 'rounded-2xl border border-white/[0.08] bg-[#101A2B]/90 p-6 sm:p-10 text-[#E8EDF5] shadow-2xl'
    : 'rounded-2xl border border-[#DFDCD2] bg-white p-6 sm:p-10 text-[#0B1221] shadow-sm';
  const mutedCls = isDark ? 'text-[#A8B3C7]' : 'text-slate-600';
  const headingCls = isDark ? 'text-white' : 'text-[#0B1221]';
  const subCardCls = isDark
    ? 'rounded-xl border border-white/[0.08] bg-[#0B1322] p-5'
    : 'rounded-xl border border-[#E5E2D9] bg-[#F8F7F4] p-5';

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className={`inline-flex items-center gap-2 text-xs font-bold transition-colors ${
            isDark ? 'text-[#F0D58A] hover:text-white' : 'text-[#0B1221] hover:text-[#966B1D]'
          }`}
        >
          <BackArrow className="w-4 h-4" />
          <span>{isAr ? 'العودة إلى الرئيسية' : 'Back to Homepage'}</span>
        </a>

        <nav aria-label="Information pages" className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          {(['about', 'contact', 'terms', 'privacy'] as InfoPageKind[]).map((item) => {
            const labels: Record<InfoPageKind, { ar: string; en: string }> = {
              about: { ar: 'عن المنصة', en: 'About' },
              contact: { ar: 'تواصل معنا', en: 'Contact' },
              terms: { ar: 'الشروط والأحكام', en: 'Terms' },
              privacy: { ar: 'الخصوصية', en: 'Privacy' },
            };
            const active = page === item;
            return (
              <a
                key={item}
                href={`/${item}`}
                onClick={(e) => handleLinkClick(e, `/${item}`)}
                className={
                  active
                    ? isDark
                      ? 'text-[#D7B46A] underline underline-offset-4'
                      : 'text-[#966B1D] underline underline-offset-4'
                    : mutedCls
                }
              >
                {isAr ? labels[item].ar : labels[item].en}
              </a>
            );
          })}
        </nav>
      </div>

      <article className={cardCls}>
        {page === 'about' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#D7B46A]">
                {isAr ? 'عن منصة MRF-QR' : 'About MRF-QR'}
              </div>
              <h1 className={`text-2xl sm:text-4xl font-extrabold ${headingCls}`}>
                {isAr
                  ? 'هوية رقمية موحدة ورموز QR ديناميكية لا تحتاج لإعادة الطباعة'
                  : 'Unified Digital Identity & Permanent Dynamic PDF-to-QR Platform'}
              </h1>
              <p className={`text-sm sm:text-base leading-relaxed ${mutedCls}`}>
                {isAr
                  ? 'تجمع منصة MRF-QR بين صفحات الروابط الحيوية (Link-in-Bio)، وبطاقات الاتصال الرقمية vCard، واستضافة ملفات PDF المرتبطة برموز QR دائمة يمكن تحديث محتواها في أي لحظة.'
                  : 'MRF-QR unifies customizable link-in-bio hubs, one-tap digital vCard business cards, email signatures, and dynamic PDF QR codes that stay valid even when your files change.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={subCardCls}>
                <h2 className={`text-sm font-bold mb-1.5 ${headingCls}`}>
                  {isAr ? 'تحديث PDF بدون تغيير الرمز' : 'Instant PDF Swap Without Reprinting'}
                </h2>
                <p className={`text-xs leading-relaxed ${mutedCls}`}>
                  {isAr
                    ? 'حدّث قائمة الطعام أو الكتالوج أو السيرة الذاتية من لوحة التحكم، وسيفتح رمز QR المطبوع مسبقاً النسخة الجديدة فوراً.'
                    : 'Replace any menu, catalog, brochure, or CV from your dashboard while keeping your printed QR code identical.'}
                </p>
              </div>
              <div className={subCardCls}>
                <h2 className={`text-sm font-bold mb-1.5 ${headingCls}`}>
                  {isAr ? 'مسح مجاني دائماً وتحليلات دقيقة' : 'Free Unlimited Scans & Live Analytics'}
                </h2>
                <p className={`text-xs leading-relaxed ${mutedCls}`}>
                  {isAr
                    ? 'جميع عمليات المسح والنقرات مجانية وبلا حدود مع إحصائيات الزوار والأجهزة وأوقات الذروة.'
                    : 'Visitor scans, bio page views, and link clicks are always free with real-time device, browser, and peak-hour insights.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {page === 'contact' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#D7B46A]">
                {isAr ? 'التواصل والدعم المباشر' : 'Contact & Support'}
              </div>
              <h1 className={`text-2xl sm:text-4xl font-extrabold ${headingCls}`}>
                {isAr ? 'تواصل مع فريق MRF-QR' : 'Contact MRF-QR Support & Sales'}
              </h1>
              <p className={`text-sm sm:text-base leading-relaxed ${mutedCls}`}>
                {isAr
                  ? 'نحن هنا لمساعدتك في تفعيل الباقات، طلب الأكواد التسلسلية، أو الدعم التقني لحسابك.'
                  : 'Reach our team directly for account onboarding, serial activation codes, billing inquiries, or technical support.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <a
                href={`mailto:${supportEmail}`}
                className={`${subCardCls} block hover:border-[#D7B46A]/60 transition-colors`}
              >
                <Mail className="w-5 h-5 text-[#D7B46A] mb-2" />
                <div className={`text-xs font-bold ${headingCls}`}>
                  {isAr ? 'البريد الإلكتروني' : 'Official Email'}
                </div>
                <div className={`text-xs mt-1 font-mono ${mutedCls}`} dir="ltr">
                  {supportEmail}
                </div>
              </a>

              <a
                href={`tel:${phone.tel}`}
                className={`${subCardCls} block hover:border-[#D7B46A]/60 transition-colors`}
              >
                <Phone className="w-5 h-5 text-[#D7B46A] mb-2" />
                <div className={`text-xs font-bold ${headingCls}`}>
                  {isAr ? 'الهاتف المباشر' : 'Direct Phone'}
                </div>
                <div className={`text-xs mt-1 font-mono ${mutedCls}`} dir="ltr">
                  {phone.display}
                </div>
              </a>

              <a
                href={phone.wa}
                target="_blank"
                rel="noopener noreferrer"
                className={`${subCardCls} block hover:border-[#D7B46A]/60 transition-colors`}
              >
                <MessageCircle className="w-5 h-5 text-[#D7B46A] mb-2" />
                <div className={`text-xs font-bold ${headingCls}`}>
                  {isAr ? 'واتساب المبيعات' : 'WhatsApp Support'}
                </div>
                <div className={`text-xs mt-1 ${mutedCls}`}>
                  {isAr ? 'تواصل فوري عبر واتساب' : 'Chat on WhatsApp'}
                </div>
              </a>
            </div>
          </div>
        )}

        {page === 'terms' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D7B46A]">
              <FileText className="w-4 h-4" />
              <span>{isAr ? 'الشروط والأحكام' : 'Terms of Service'}</span>
            </div>
            <h1 className={`text-2xl sm:text-4xl font-extrabold ${headingCls}`}>
              {isAr ? 'شروط استخدام منصة MRF-QR' : 'MRF-QR Terms of Service'}
            </h1>
            <div className={`space-y-4 text-sm leading-relaxed ${mutedCls}`}>
              <p>
                {isAr
                  ? 'باستخدامك لمنصة MRF-QR فإنك تحتفظ بملكيتك الكاملة لجميع ملفات PDF وروابط البيو المرفوعة، وتتحمل المسؤولية القانونية عن قانونية المحتوى المنشور عبر روابطك.'
                  : 'You retain full ownership of all uploaded PDF files, profile branding, and published bio links, and agree not to distribute malware, phishing, or unlawful material.'}
              </p>
              <p>
                {isAr
                  ? 'مسح رموز QR وزيارات صفحات البيو مجانية دائماً وبلا حدود. تُخصم الأرصدة (1 رصيد لكل 1 ميجابايت) فقط عند رفع أو استبدال ملفات PDF. الأكواد التسلسلية المفعّلة نهائية.'
                  : 'QR scans and bio page visits are always free and unlimited. Credits (1 credit per MB) are consumed only when uploading or replacing PDF files. Redeemed serial activations are final.'}
              </p>
              <p>
                {isAr ? 'للاستفسارات حول الشروط: ' : 'For questions regarding these terms, contact '}
                <a href={`mailto:${supportEmail}`} className="text-[#D7B46A] underline">
                  {supportEmail}
                </a>
                .
              </p>
            </div>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D7B46A]">
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}</span>
            </div>
            <h1 className={`text-2xl sm:text-4xl font-extrabold ${headingCls}`}>
              {isAr ? 'سياسة الخصوصية وحماية البيانات' : 'MRF-QR Privacy Policy'}
            </h1>
            <div className={`space-y-4 text-sm leading-relaxed ${mutedCls}`}>
              <p>
                {isAr
                  ? 'نجمع فقط البيانات الضرورية لتشغيل حسابك، التحقق من رقم الهاتف عبر OTP، وحماية ملفاتك المرفوعة.'
                  : 'We collect only the information required to operate your account, verify phone ownership via OTP, and serve your published documents securely.'}
              </p>
              <p>
                {isAr
                  ? 'تحليلات المسح والزيارات تعتمد على تجزئة مشفرة (Salted Hash) لعناوين IP دون تخزين عنوان الزائر الخام، كما يمكنك حماية ملفات PDF بكلمة مرور أو حذفها في أي وقت.'
                  : 'Visitor analytics store salted HMAC hashes rather than raw visitor IP addresses. Owners may password-protect, disable, or delete PDFs and bio links anytime from their dashboard.'}
              </p>
              <p>
                {isAr ? 'لطلبات الخصوصية: ' : 'Privacy inquiries: '}
                <a href={`mailto:${supportEmail}`} className="text-[#D7B46A] underline">
                  {supportEmail}
                </a>
                .
              </p>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
