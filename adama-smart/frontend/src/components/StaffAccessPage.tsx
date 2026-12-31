import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bus,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { getManagingAgencyName } from '../lib/agency';
import { apiUrl } from '../lib/api';
import type { LanguageCode, StationSettings, UserAccount } from '../types';

interface StaffAccessPageProps {
  language: LanguageCode;
  settings?: StationSettings;
  onAuthenticated: (token: string, user: UserAccount) => void;
  onBackHome: () => void;
}

interface LoginSuccessResponse {
  token: string;
  user: UserAccount;
}

interface TwoFactorChallengeResponse {
  requiresTwoFactor: true;
  challengeToken: string;
  setupRequired: boolean;
  otpauthUri?: string;
  manualKey?: string;
}

const COPY: Record<
  'en' | 'om' | 'am',
  {
    heading: string;
    subtitle: string;
    identifierLabel: string;
    identifierPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    showPassword: string;
    hidePassword: string;
    signInBtn: string;
    signingIn: string;
    incorrectDetails: string;
    rateLimited: string;
    networkError: string;
    twoFactorHeading: string;
    twoFactorSetupSubtitle: string;
    twoFactorVerifySubtitle: string;
    codeLabel: string;
    codePlaceholder: string;
    verifyBtn: string;
    verifying: string;
    invalidCode: string;
    manualKeyLabel: string;
    copyKey: string;
    copiedKey: string;
    backToSignIn: string;
    backToPublic: string;
    privateNotice: string;
  }
> = {
  en: {
    heading: 'Staff Access',
    subtitle: 'Enter your assigned account credentials to continue.',
    identifierLabel: 'Username or Email',
    identifierPlaceholder: 'Enter username or email',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    signInBtn: 'Sign In',
    signingIn: 'Signing in...',
    incorrectDetails: 'Incorrect details',
    rateLimited: 'Too many failed attempts. Please try again later.',
    networkError: 'Unable to reach the server. Please try again.',
    twoFactorHeading: 'Two-Step Verification',
    twoFactorSetupSubtitle:
      'Scan this QR code with your authenticator app, then enter the 6-digit code to finish setup and sign in.',
    twoFactorVerifySubtitle: 'Enter the 6-digit code from your authenticator app to continue.',
    codeLabel: '6-Digit Verification Code',
    codePlaceholder: '000000',
    verifyBtn: 'Verify & Continue',
    verifying: 'Verifying...',
    invalidCode: 'Incorrect details',
    manualKeyLabel: 'Manual setup key',
    copyKey: 'Copy',
    copiedKey: 'Copied',
    backToSignIn: 'Use another account',
    backToPublic: 'Return to homepage',
    privateNotice: 'Accounts are issued exclusively by agency administration.',
  },
  om: {
    heading: 'Seensa Hojjettootaa',
    subtitle: 'Itti fufuuf odeeffannoo herrega keessanii galchaa.',
    identifierLabel: 'Maqaa Fayyadamaa ykn Imeelii',
    identifierPlaceholder: 'Maqaa fayyadamaa ykn imeelii galchi',
    passwordLabel: 'Jecha Icciitii',
    passwordPlaceholder: 'Jecha icciitii galchi',
    showPassword: 'Jecha icciitii agarsiisi',
    hidePassword: 'Jecha icciitii dhoksi',
    signInBtn: 'Seeni',
    signingIn: 'Seenaa jira...',
    incorrectDetails: 'Incorrect details',
    rateLimited: 'Yaalii dogoggoraa baayʼeen taasifameera. Booda irra deebiʼaa yaalaa.',
    networkError: 'Sarvara qunnamuu hin dandeenye. Irra deebiʼaa yaalaa.',
    twoFactorHeading: 'Mirkaneessa Tarkaanfii Lamaa',
    twoFactorSetupSubtitle:
      'Koodii QR kana appii mirkaneessaan iskaanii godhaa, sana booda koodii dijiitii 6 galchaa.',
    twoFactorVerifySubtitle: 'Itti fufuuf koodii dijiitii 6 appii mirkaneessaa keessanii galchaa.',
    codeLabel: 'Koodii Mirkaneessaa Dijiitii 6',
    codePlaceholder: '000000',
    verifyBtn: 'Mirkaneessi & Itti Fufi',
    verifying: 'Mirkaneessaa jira...',
    invalidCode: 'Incorrect details',
    manualKeyLabel: 'Furtuu qindaaʼinaa',
    copyKey: 'Garagalchi',
    copiedKey: 'Garagalfameera',
    backToSignIn: 'Herrega biraa fayyadami',
    backToPublic: 'Gara fuula duraatti deebiʼi',
    privateNotice: 'Herregni ejensii geejjibaatiin qofa kennama.',
  },
  am: {
    heading: 'የሰራተኞች መግቢያ',
    subtitle: 'ለመቀጠል የተመደበልዎትን መለያ መረጃ ያስገቡ።',
    identifierLabel: 'የተጠቃሚ ስም ወይም ኢሜይል',
    identifierPlaceholder: 'የተጠቃሚ ስም ወይም ኢሜይል ያስገቡ',
    passwordLabel: 'የይለፍ ቃል',
    passwordPlaceholder: 'የይለፍ ቃል ያስገቡ',
    showPassword: 'የይለፍ ቃል አሳይ',
    hidePassword: 'የይለፍ ቃል ደብቅ',
    signInBtn: 'ግባ',
    signingIn: 'በመግባት ላይ...',
    incorrectDetails: 'Incorrect details',
    rateLimited: 'ብዙ የተሳሳቱ ሙከራዎች ተደርገዋል። እባክዎ ቆይተው እንደገና ይሞክሩ።',
    networkError: 'ከሰርቨር ጋር መገናኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
    twoFactorHeading: 'ባለሁለት ደረጃ ማረጋገጫ',
    twoFactorSetupSubtitle:
      'ይህን QR ኮድ በአውቴንቲኬተር መተግበሪያዎ ይቃኙ እና ለማጠናቀቅ ባለ 6 አሃዝ ኮዱን ያስገቡ።',
    twoFactorVerifySubtitle: 'ለመቀጠል ከአውቴንቲኬተር መተግበሪያዎ ባለ 6 አሃዝ ኮድ ያስገቡ።',
    codeLabel: 'ባለ 6 አሃዝ ማረጋገጫ ኮድ',
    codePlaceholder: '000000',
    verifyBtn: 'አረጋግጥና ቀጥል',
    verifying: 'በማረጋገጥ ላይ...',
    invalidCode: 'Incorrect details',
    manualKeyLabel: 'የእጅ ማዋቀሪያ ቁልፍ',
    copyKey: 'ቅዳ',
    copiedKey: 'ተቀድቷል',
    backToSignIn: 'ሌላ መለያ ይጠቀሙ',
    backToPublic: 'ወደ መነሻ ገጽ ተመለስ',
    privateNotice: 'መለያዎች የሚሰጡት በኤጀንሲው አስተዳደር ብቻ ነው።',
  },
};

export const StaffAccessPage: React.FC<StaffAccessPageProps> = ({
  language,
  settings,
  onAuthenticated,
  onBackHome,
}) => {
  const c = language === 'om' ? COPY.om : language === 'am' ? COPY.am : COPY.en;
  const agencyName = getManagingAgencyName(settings, language);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [challenge, setChallenge] = useState<TwoFactorChallengeResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    if (!challenge?.otpauthUri) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(challenge.otpauthUri, {
      width: 220,
      margin: 2,
      color: { dark: '#0F2342', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [challenge?.otpauthUri]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resp = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const payload = (await resp.json().catch(() => ({}))) as Partial<
        LoginSuccessResponse & TwoFactorChallengeResponse & { error?: string }
      >;
      if (resp.status === 429) {
        setError(payload.error || c.rateLimited);
        return;
      }
      if (!resp.ok) {
        setError(c.incorrectDetails);
        return;
      }
      if (payload.requiresTwoFactor && payload.challengeToken) {
        setChallenge({
          requiresTwoFactor: true,
          challengeToken: payload.challengeToken,
          setupRequired: Boolean(payload.setupRequired),
          otpauthUri: payload.otpauthUri,
          manualKey: payload.manualKey,
        });
        setTotpCode('');
        setPassword('');
        return;
      }
      if (payload.token && payload.user) {
        onAuthenticated(payload.token, payload.user);
        return;
      }
      setError(c.incorrectDetails);
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }

  async function handleTwoFactorSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    setLoading(true);
    try {
      const resp = await fetch(apiUrl('/api/auth/2fa/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken: challenge.challengeToken,
          code: totpCode.trim(),
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as Partial<
        LoginSuccessResponse & { error?: string }
      >;
      if (resp.status === 429) {
        setError(payload.error || c.rateLimited);
        setChallenge(null);
        return;
      }
      if (!resp.ok || !payload.token || !payload.user) {
        setError(payload.error || c.invalidCode);
        return;
      }
      onAuthenticated(payload.token, payload.user);
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyManualKey() {
    if (!challenge?.manualKey) return;
    try {
      await navigator.clipboard.writeText(challenge.manualKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="min-h-[100svh] bg-[#081325] text-white flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-3">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#4FB3DA]/20 border border-[#22D3EE]/40 text-[#22D3EE]">
            <Bus className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="text-left">
            <p className="font-display text-lg font-bold leading-tight text-white">
              Adama Smart Station
            </p>
            <p className="text-xs font-medium text-[#22D3EE]">{agencyName}</p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#0F2342] border border-[#22D3EE]/25 shadow-2xl p-6 sm:p-8 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-950/75 border border-red-400/40 text-xs text-red-100"
            >
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {!challenge ? (
            <>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  {c.heading}
                </h1>
                <p className="text-xs leading-relaxed text-slate-300">{c.subtitle}</p>
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="private-staff-identifier"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {c.identifierLabel}
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-[#4FB3DA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="private-staff-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={c.identifierPlaceholder}
                      className="w-full min-h-[48px] pl-11 pr-4 py-2.5 text-base sm:text-sm bg-white/10 text-white placeholder:text-slate-400 rounded-xl border border-white/15 focus:border-[#22D3EE] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]/25 transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="private-staff-password"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {c.passwordLabel}
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-[#4FB3DA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="private-staff-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={c.passwordPlaceholder}
                      className="w-full min-h-[48px] pl-11 pr-12 py-2.5 text-base sm:text-sm bg-white/10 text-white placeholder:text-slate-400 rounded-xl border border-white/15 focus:border-[#22D3EE] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]/25 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? c.hidePassword : c.showPassword}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] py-2.5 px-6 bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-sm font-semibold rounded-xl shadow-lg shadow-black/25 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? c.signingIn : c.signInBtn}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <p className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                <span>{c.privateNotice}</span>
              </p>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-[#22D3EE] text-xs font-semibold">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{c.twoFactorHeading}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {challenge.setupRequired ? c.twoFactorSetupSubtitle : c.twoFactorVerifySubtitle}
                </p>
              </div>

              {challenge.setupRequired && qrDataUrl && (
                <div className="rounded-xl bg-white p-4 flex flex-col items-center gap-3 text-slate-900">
                  <img
                    src={qrDataUrl}
                    alt="Authenticator setup QR code"
                    className="w-44 h-44 object-contain"
                  />
                  {challenge.manualKey && (
                    <div className="w-full rounded-lg bg-slate-100 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {c.manualKeyLabel}
                        </span>
                        <span className="block font-mono text-xs font-bold text-slate-900 break-all">
                          {challenge.manualKey}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyManualKey}
                        className="shrink-0 min-h-[36px] px-2.5 rounded-md bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey ? c.copiedKey : c.copyKey}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="staff-2fa-code"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {c.codeLabel}
                  </label>
                  <input
                    id="staff-2fa-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/[^\d\s]/g, ''))}
                    placeholder={c.codePlaceholder}
                    className="w-full min-h-[50px] px-4 py-2.5 text-center font-mono text-xl tracking-[0.3em] bg-white/10 text-white placeholder:text-slate-500 rounded-xl border border-white/15 focus:border-[#22D3EE] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] py-2.5 px-6 bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-sm font-semibold rounded-xl shadow-lg shadow-black/25 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? c.verifying : c.verifyBtn}</span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setError(null);
                  setTotpCode('');
                }}
                className="w-full text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                {c.backToSignIn}
              </button>
            </>
          )}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#22D3EE] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{c.backToPublic}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
