import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Fingerprint,
  MessageSquare,
  Phone,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { LocaleCode, OtpPublicConfig, PasskeyItem, UserSummary } from '../types';
import { apiRequest } from '../lib/api';
import { normalizePhonePreview } from '../lib/otp';
import { formatOtpError } from '../hooks/usePhoneOtpFlow';
import { formatPasskeyError, isPasskeySupported, registerNewPasskey } from '../lib/passkey';

interface PasskeySecurityPanelProps {
  locale: LocaleCode;
  token: string;
  profile?: UserSummary['profile'];
  onProfileUpdated?: () => void | Promise<void>;
}

export function PasskeySecurityPanel({
  locale,
  token,
  profile,
  onProfileUpdated,
}: PasskeySecurityPanelProps) {
  const isAr = locale === 'ar';
  const supported = isPasskeySupported();

  // Phone WhatsApp / SMS OTP verification state
  const [otpConfig, setOtpConfig] = useState<OtpPublicConfig | null>(null);
  const [phoneInput, setPhoneInput] = useState(profile?.phoneNumber || '');
  const [phoneChallengeId, setPhoneChallengeId] = useState<string | null>(null);
  const [phoneMasked, setPhoneMasked] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneCooldown, setPhoneCooldown] = useState(0);
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [phoneFeedback, setPhoneFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    setPhoneInput(profile?.phoneNumber || '');
  }, [profile?.phoneNumber]);

  useEffect(() => {
    let active = true;
    apiRequest<OtpPublicConfig>('/api/auth/otp/config')
      .then((res) => {
        if (active && typeof res?.configured === 'boolean') {
          setOtpConfig(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = window.setInterval(() => {
      setPhoneCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [phoneCooldown]);

  const handleSendPhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    setPhoneFeedback(null);
    setSendingPhoneOtp(true);
    try {
      const res = await apiRequest<{
        challengeId: string;
        maskedPhone: string;
        cooldownSec: number;
      }>('/api/user/phone/send-otp', {
        method: 'POST',
        token,
        body: { phoneNumber: phoneInput },
      });
      setPhoneChallengeId(res.challengeId);
      setPhoneMasked(res.maskedPhone);
      setPhoneCooldown(res.cooldownSec || 45);
      setPhoneOtpCode('');
      setPhoneFeedback({
        type: 'ok',
        text: isAr
          ? `تم إرسال رمز التحقق عبر واتساب/SMS إلى ${res.maskedPhone}`
          : `Verification code sent via WhatsApp/SMS to ${res.maskedPhone}`,
      });
    } catch (err) {
      setPhoneFeedback({ type: 'err', text: formatOtpError(err, locale) });
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!phoneChallengeId) return;
    setPhoneFeedback(null);
    setVerifyingPhoneOtp(true);
    try {
      await apiRequest('/api/user/phone/verify-otp', {
        method: 'POST',
        token,
        body: { challengeId: phoneChallengeId, code: phoneOtpCode },
      });
      setPhoneChallengeId(null);
      setPhoneOtpCode('');
      setPhoneFeedback({
        type: 'ok',
        text: isAr
          ? 'تم توثيق رقم هاتفك بنجاح! يمكنك الآن استخدامه للدخول أو استعادة كلمة المرور.'
          : 'Your mobile number is now verified for WhatsApp/SMS sign-in & password recovery.',
      });
      await onProfileUpdated?.();
    } catch (err) {
      setPhoneFeedback({ type: 'err', text: formatOtpError(err, locale) });
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPasskeys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ passkeys: PasskeyItem[] }>('/api/auth/passkeys', { token });
      setPasskeys(Array.isArray(res.passkeys) ? res.passkeys : []);
    } catch (err) {
      setFeedback({ type: 'err', text: formatPasskeyError(err, locale) });
    } finally {
      setLoading(false);
    }
  }, [token, locale]);

  useEffect(() => {
    loadPasskeys();
  }, [loadPasskeys]);

  const handleEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!supported) return;
    setFeedback(null);
    setEnrolling(true);
    try {
      const res = await registerNewPasskey(token, deviceLabel.trim());
      setPasskeys((prev) => [res.passkey, ...prev]);
      setDeviceLabel('');
      setFeedback({
        type: 'ok',
        text: isAr
          ? `تم ربط الجهاز "${res.passkey.label}" بنجاح. يمكنك الآن الدخول بالبصمة!`
          : `Device "${res.passkey.label}" added. You can now sign in with biometrics!`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: formatPasskeyError(err, locale) });
    } finally {
      setEnrolling(false);
    }
  };

  const handleDelete = async (id: number) => {
    setFeedback(null);
    setDeletingId(id);
    try {
      await apiRequest(`/api/auth/passkeys/${id}`, { method: 'DELETE', token });
      setPasskeys((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      setFeedback({
        type: 'ok',
        text: isAr ? 'تم إزالة مفتاح المرور من حسابك.' : 'Passkey removed from your account.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: formatPasskeyError(err, locale) });
    } finally {
      setDeletingId(null);
    }
  };

  const phoneNormalized = normalizePhonePreview(phoneInput);
  const savedNormalized = normalizePhonePreview(profile?.phoneNumber || '');
  const isPhoneAlreadyVerified =
    Boolean(profile?.phoneVerifiedAt) &&
    Boolean(phoneNormalized) &&
    phoneNormalized === savedNormalized;

  return (
    <section className="space-y-6">
      {/* Phone & WhatsApp / SMS Verification Card */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="w-11 h-11 rounded-xl bg-[#0B1221] text-[#D9AE57] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B1221]">
                {isAr
                  ? 'توثيق رقم الهاتف عبر واتساب وSMS (OTPIQ)'
                  : 'Mobile Verification via WhatsApp & SMS (OTPIQ)'}
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {isAr
                  ? 'وثّق رقم هاتفك لتفعيل تسجيل الدخول السريع برمز التحقق واستعادة كلمة المرور عند نسيانها.'
                  : 'Verify your mobile number to enable quick WhatsApp/SMS OTP sign-in and self-service password recovery.'}
              </p>
            </div>
          </div>
          {profile?.phoneVerifiedAt ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'الرقم موثّق' : 'Phone verified'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
              <Phone className="w-4 h-4" />
              <span>{isAr ? 'بانتظار التوثيق' : 'Not yet verified'}</span>
            </span>
          )}
        </div>

        {phoneFeedback && (
          <div
            role="status"
            className={`mt-4 p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              phoneFeedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {phoneFeedback.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
            <span>{phoneFeedback.text}</span>
          </div>
        )}

        <form
          onSubmit={handleSendPhoneOtp}
          className="mt-5 pt-5 border-t border-[#ECEAE3] flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="security-phone-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {isAr ? 'رقم الهاتف (واتساب / SMS)' : 'Mobile number (WhatsApp / SMS)'}
            </label>
            <input
              id="security-phone-input"
              type="tel"
              dir="ltr"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(e.target.value);
                setPhoneChallengeId(null);
              }}
              placeholder="07729298910 / 9647729298910"
              disabled={otpConfig?.configured === false || sendingPhoneOtp}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DFDCD2] bg-[#F8F7F4] text-[#0B1221] font-mono focus:outline-none focus:border-[#0B1221] disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={
              otpConfig?.configured === false ||
              sendingPhoneOtp ||
              phoneCooldown > 0 ||
              !phoneNormalized ||
              isPhoneAlreadyVerified
            }
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1221] hover:bg-[#192845] text-[#D9AE57] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            <span>
              {isPhoneAlreadyVerified
                ? isAr
                  ? 'موثّق حالياً'
                  : 'Verified'
                : sendingPhoneOtp
                  ? isAr
                    ? 'جارٍ الإرسال...'
                    : 'Sending...'
                  : phoneCooldown > 0
                    ? `${phoneCooldown}s`
                    : isAr
                      ? 'إرسال رمز التحقق'
                      : 'Send verification code'}
            </span>
          </button>
        </form>

        {phoneChallengeId && (
          <form
            onSubmit={handleVerifyPhoneOtp}
            className="mt-4 p-4 rounded-xl border border-[#D9AE57] bg-[#FAF6EC] flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#0B1221] mb-1">
                {isAr
                  ? `أدخل الرمز المرسل إلى ${phoneMasked}`
                  : `Enter the 6-digit code sent to ${phoneMasked}`}
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={8}
                required
                value={phoneOtpCode}
                onChange={(e) => setPhoneOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-lg border border-[#D4D0C5] bg-white text-[#0B1221] focus:outline-none focus:border-[#0B1221]"
              />
            </div>
            <button
              type="submit"
              disabled={verifyingPhoneOtp || phoneOtpCode.trim().length < 4}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {verifyingPhoneOtp
                ? isAr
                  ? 'جارٍ التأكيد...'
                  : 'Verifying...'
                : isAr
                  ? 'تأكيد وتوثيق الرقم'
                  : 'Confirm & verify'}
            </button>
          </form>
        )}

        {otpConfig?.configured === false && (
          <p className="mt-3 text-xs text-amber-700">
            {isAr
              ? 'ملاحظة: خدمة إرسال رموز واتساب/SMS غير مفعّلة من الخادم بعد.'
              : 'Note: OTPIQ verification service is not configured on the server yet.'}
          </p>
        )}
      </div>

      {/* Header Card */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="w-11 h-11 rounded-xl bg-[#0B1221] text-[#D9AE57] flex items-center justify-center shrink-0">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B1221]">
                {isAr
                  ? 'الدخول بالبصمة ومفاتيح المرور (WebAuthn)'
                  : 'Biometric Login & Passkeys (WebAuthn)'}
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {isAr
                  ? 'سجّل الدخول فوراً باستخدام بصمة الوجه (Face ID)، بصمة الإصبع (Touch ID / Android)، أو Windows Hello دون كتابة كلمة المرور. يبقى تسجيل الدخول بكلمة المرور متاحاً دائماً كخيار احتياطي.'
                  : 'Sign in instantly with Face ID, Touch ID, Windows Hello, or Android biometrics without typing your password. Password login remains available as a backup.'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
            <ShieldCheck className="w-4 h-4" />
            <span>{isAr ? 'حماية مشفّرة بالمفتاح العام' : 'Public-key protected'}</span>
          </span>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Enroll Form */}
        <form
          onSubmit={handleEnroll}
          className="mt-5 pt-5 border-t border-[#ECEAE3] flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="passkey-device-label"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {isAr ? 'اسم الجهاز (اختياري)' : 'Device name (optional)'}
            </label>
            <input
              id="passkey-device-label"
              type="text"
              maxLength={80}
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder={isAr ? 'مثال: iPhone الشخصي أو حاسوب العمل' : 'e.g. My iPhone or Work Laptop'}
              disabled={!supported || enrolling}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DFDCD2] bg-[#F8F7F4] text-[#0B1221] focus:outline-none focus:border-[#0B1221] disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={!supported || enrolling}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1221] hover:bg-[#192845] text-[#D9AE57] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>
              {enrolling
                ? isAr
                  ? 'انتظر بصمة الجهاز...'
                  : 'Waiting for device...'
                : isAr
                  ? 'إضافة جهاز بصمة جديد'
                  : 'Add biometric passkey'}
            </span>
          </button>
        </form>

        {!supported && (
          <p className="mt-3 text-xs text-amber-800">
            {isAr
              ? 'هذا المتصفح لا يدعم WebAuthn حالياً. جرّب Chrome أو Safari أو Edge على جهاز يدعم البصمة أو مفتاح الأمان.'
              : 'This browser does not currently support WebAuthn passkeys. Try Chrome, Safari, or Edge on a biometric-capable device.'}
          </p>
        )}
      </div>

      {/* Registered Passkeys List */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0B1221]">
            {isAr ? 'الأجهزة ومفاتيح المرور المسجلة' : 'Registered devices & passkeys'}
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {passkeys.length} / 10
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">
            {isAr ? 'جارٍ تحميل الأجهزة...' : 'Loading registered passkeys...'}
          </div>
        ) : passkeys.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Smartphone className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              {isAr ? 'لا توجد أجهزة بصمة مسجلة بعد' : 'No passkeys registered yet'}
            </p>
            <p className="text-xs text-slate-500">
              {isAr
                ? 'أضف جهازك أعلاه لتسجيل الدخول بسرعة وأمان في المرة القادمة.'
                : 'Add this device above to sign in with Face ID, Touch ID, or Windows Hello next time.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#ECEAE3]">
            {passkeys.map((pk) => {
              const isConfirming = confirmDeleteId === pk.id;
              return (
                <div
                  key={pk.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#FBFBF9]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#F4F3EF] border border-[#DFDCD2] text-[#0B1221] flex items-center justify-center shrink-0">
                      <Fingerprint className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0B1221] truncate">{pk.label}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {pk.backedUp
                            ? isAr
                              ? 'مفتاح مرور متزامن'
                              : 'Synced passkey'
                            : isAr
                              ? 'مرتبط بهذا الجهاز'
                              : 'This device'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {isAr ? 'أُضيف ' : 'Added '}
                          {new Date(pk.createdAt).toLocaleDateString(isAr ? 'ar' : 'en')}
                        </span>
                        {pk.lastUsedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {isAr ? 'آخر استخدام ' : 'Last used '}
                              {new Date(pk.lastUsedAt).toLocaleDateString(isAr ? 'ar' : 'en')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingId === pk.id}
                          onClick={() => handleDelete(pk.id)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {deletingId === pk.id
                            ? isAr
                              ? 'جارٍ الحذف...'
                              : 'Removing...'
                            : isAr
                              ? 'تأكيد الحذف'
                              : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-white text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(pk.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFDCD2] hover:border-red-300 hover:text-red-700 text-slate-600 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'إزالة' : 'Remove'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
