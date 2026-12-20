import { useCallback, useEffect, useState } from 'react';
import type { LocaleCode, OtpPublicConfig, UserSummary } from '../types';
import { apiRequest, ApiError } from '../lib/api';
import { normalizePhonePreview } from '../lib/otp';

export function formatOtpError(err: unknown, locale: LocaleCode): string {
  const isAr = locale === 'ar';
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'OTPIQ_NOT_CONFIGURED':
        return isAr
          ? 'خدمة التحقق عبر واتساب/SMS غير مفعّلة بعد على الخادم.'
          : 'WhatsApp/SMS verification service is not configured yet.';
      case 'INVALID_PHONE':
        return isAr
          ? 'أدخل رقم هاتف صالحاً (مثال: 07729298910 أو 9647729298910).'
          : 'Enter a valid mobile number (e.g. 07729298910 or 9647729298910).';
      case 'PHONE_IN_USE':
        return isAr
          ? 'رقم الهاتف هذا موثّق مسبقاً بحساب آخر.'
          : 'This phone number is already verified on another account.';
      case 'COOLDOWN':
      case 'RATE_LIMITED':
        return isAr
          ? 'تم إرسال عدة رموز مؤخراً، يرجى الانتظار قليلاً ثم المحاولة.'
          : err.message;
      case 'OTP_EXPIRED':
        return isAr
          ? 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.'
          : 'Verification code expired. Please request a new code.';
      case 'OTP_INVALID':
        return isAr
          ? 'رمز التحقق غير صحيح، يرجى التأكد والمحاولة مرة أخرى.'
          : 'Incorrect verification code. Please check and try again.';
      case 'OTP_TOO_MANY_ATTEMPTS':
        return isAr
          ? 'تجاوزت عدد المحاولات المسموحة. اطلب رمز تحقق جديداً.'
          : 'Too many incorrect attempts. Please request a new code.';
      case 'VERIFIED_PHONE_NOT_FOUND':
        return isAr
          ? 'لا يوجد حساب موثّق بهذا الرقم. ادخل بالبريد أولاً ووثّق رقمك من تبويب الأمان.'
          : 'No account has this verified phone number. Sign in with email and verify your phone in Security first.';
      case 'PHONE_OTP_REQUIRED':
        return isAr
          ? 'يرجى تأكيد رقم هاتفك عبر رمز واتساب/SMS قبل إنشاء الحساب.'
          : 'Please verify your mobile number with the WhatsApp/SMS code before creating your account.';
      case 'WEAK_PASSWORD':
        return isAr
          ? 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.'
          : 'New password must be at least 8 characters.';
      default:
        return err.message;
    }
  }
  return isAr
    ? 'حدث خطأ أثناء الاتصال بخدمة التحقق.'
    : 'An error occurred contacting the verification service.';
}

export function usePhoneOtpFlow(
  locale: LocaleCode,
  initialConfig?: OtpPublicConfig | null
) {
  const [otpConfig, setOtpConfig] = useState<OtpPublicConfig>(
    initialConfig ?? {
      configured: false,
      provider: 'whatsapp-sms',
      requiredOnRegister: true,
    }
  );

  useEffect(() => {
    if (initialConfig) {
      setOtpConfig(initialConfig);
      return;
    }
    let active = true;
    apiRequest<OtpPublicConfig>('/api/auth/otp/config')
      .then((res) => {
        if (active && typeof res?.configured === 'boolean') {
          setOtpConfig(res);
        }
      })
      .catch(() => {
        // Keep safe defaults
      });
    return () => {
      active = false;
    };
  }, [initialConfig]);

  // Registration phone verification state
  const [regChallengeId, setRegChallengeId] = useState<string | null>(null);
  const [regMaskedPhone, setRegMaskedPhone] = useState<string | null>(null);
  const [regCode, setRegCode] = useState('');
  const [regSending, setRegSending] = useState(false);
  const [regVerifying, setRegVerifying] = useState(false);
  const [regCooldown, setRegCooldown] = useState(0);
  const [verifiedPhoneToken, setVerifiedPhoneToken] = useState<string | null>(null);
  const [verifiedPhoneDigits, setVerifiedPhoneDigits] = useState<string | null>(null);
  const [regOtpNotice, setRegOtpNotice] = useState<string | null>(null);
  const [regOtpError, setRegOtpError] = useState<string | null>(null);

  // Login / Reset password via OTP state
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [otpLoginPurpose, setOtpLoginPurpose] = useState<'login' | 'reset_password'>('login');
  const [otpPhone, setOtpPhone] = useState('');
  const [loginChallengeId, setLoginChallengeId] = useState<string | null>(null);
  const [loginMaskedPhone, setLoginMaskedPhone] = useState<string | null>(null);
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [loginSending, setLoginSending] = useState(false);
  const [loginVerifying, setLoginVerifying] = useState(false);
  const [loginCooldown, setLoginCooldown] = useState(0);

  useEffect(() => {
    if (regCooldown <= 0) return;
    const t = window.setInterval(() => {
      setRegCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [regCooldown]);

  useEffect(() => {
    if (loginCooldown <= 0) return;
    const t = window.setInterval(() => {
      setLoginCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [loginCooldown]);

  const syncPhoneDraft = useCallback(
    (rawPhone: string) => {
      const normalized = normalizePhonePreview(rawPhone);
      if (verifiedPhoneDigits && normalized !== verifiedPhoneDigits) {
        setVerifiedPhoneToken(null);
        setVerifiedPhoneDigits(null);
        setRegChallengeId(null);
        setRegMaskedPhone(null);
        setRegCode('');
        setRegOtpNotice(null);
      }
      setRegOtpError(null);
    },
    [verifiedPhoneDigits]
  );

  const sendRegisterOtp = useCallback(
    async (rawPhone: string) => {
      setRegOtpError(null);
      setRegOtpNotice(null);
      setRegSending(true);
      try {
        const res = await apiRequest<{
          challengeId: string;
          maskedPhone: string;
          cooldownSec: number;
        }>('/api/auth/otp/send-register', {
          method: 'POST',
          body: { phoneNumber: rawPhone },
        });
        setRegChallengeId(res.challengeId);
        setRegMaskedPhone(res.maskedPhone);
        setRegCooldown(res.cooldownSec || 45);
        setRegCode('');
        setRegOtpNotice(
          locale === 'ar'
            ? `تم إرسال رمز التحقق إلى ${res.maskedPhone}`
            : `Verification code sent to ${res.maskedPhone}`
        );
      } catch (err) {
        setRegOtpError(formatOtpError(err, locale));
      } finally {
        setRegSending(false);
      }
    },
    [locale]
  );

  const verifyRegisterOtp = useCallback(async () => {
    if (!regChallengeId) return;
    setRegOtpError(null);
    setRegVerifying(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        phoneNumber: string;
        maskedPhone: string;
        verificationToken: string;
      }>('/api/auth/otp/verify-register', {
        method: 'POST',
        body: { challengeId: regChallengeId, code: regCode },
      });
      setVerifiedPhoneToken(res.verificationToken);
      setVerifiedPhoneDigits(res.phoneNumber);
      setRegMaskedPhone(res.maskedPhone);
      setRegChallengeId(null);
      setRegCode('');
      setRegOtpNotice(
        locale === 'ar'
          ? `تم تأكيد الرقم ${res.maskedPhone} بنجاح.`
          : `Phone ${res.maskedPhone} verified.`
      );
    } catch (err) {
      setRegOtpError(formatOtpError(err, locale));
    } finally {
      setRegVerifying(false);
    }
  }, [regChallengeId, regCode, locale]);

  const sendLoginOtp = useCallback(
    async (setFormError: (msg: string | null) => void) => {
      setFormError(null);
      setLoginSending(true);
      try {
        const res = await apiRequest<{
          challengeId: string;
          maskedPhone: string;
          cooldownSec: number;
        }>('/api/auth/otp/send-login', {
          method: 'POST',
          body: { phoneNumber: otpPhone, purpose: otpLoginPurpose },
        });
        setLoginChallengeId(res.challengeId);
        setLoginMaskedPhone(res.maskedPhone);
        setLoginCooldown(res.cooldownSec || 45);
        setLoginOtpCode('');
      } catch (err) {
        setFormError(formatOtpError(err, locale));
      } finally {
        setLoginSending(false);
      }
    },
    [otpPhone, otpLoginPurpose, locale]
  );

  const verifyLoginOtp = useCallback(
    async (
      onAuthenticated: (token: string, summary: UserSummary) => void,
      setFormError: (msg: string | null) => void
    ) => {
      if (!loginChallengeId) return;
      setFormError(null);
      setLoginVerifying(true);
      try {
        const res = await apiRequest<{ token: string } & UserSummary>('/api/auth/otp/verify-login', {
          method: 'POST',
          body: {
            challengeId: loginChallengeId,
            code: loginOtpCode,
            newPassword: otpLoginPurpose === 'reset_password' ? resetNewPassword : undefined,
          },
        });
        onAuthenticated(res.token, res);
      } catch (err) {
        setFormError(formatOtpError(err, locale));
      } finally {
        setLoginVerifying(false);
      }
    },
    [loginChallengeId, loginOtpCode, otpLoginPurpose, resetNewPassword, locale]
  );

  return {
    otpConfig,
    // Register OTP
    regChallengeId,
    regMaskedPhone,
    regCode,
    setRegCode,
    regSending,
    regVerifying,
    regCooldown,
    verifiedPhoneToken,
    verifiedPhoneDigits,
    regOtpNotice,
    regOtpError,
    syncPhoneDraft,
    sendRegisterOtp,
    verifyRegisterOtp,
    // Login / Reset OTP
    loginMethod,
    setLoginMethod,
    otpLoginPurpose,
    setOtpLoginPurpose,
    otpPhone,
    setOtpPhone,
    loginChallengeId,
    setLoginChallengeId,
    loginMaskedPhone,
    loginOtpCode,
    setLoginOtpCode,
    resetNewPassword,
    setResetNewPassword,
    loginSending,
    loginVerifying,
    loginCooldown,
    sendLoginOtp,
    verifyLoginOtp,
  };
}
