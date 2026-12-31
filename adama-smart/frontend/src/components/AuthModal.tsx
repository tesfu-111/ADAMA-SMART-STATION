import {
  AlertCircle,
  Bus,
  Loader2,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { getManagingAgencyName } from '../lib/agency';
import { apiUrl } from '../lib/api';
import type { LanguageCode, StationSettings, UserAccount } from '../types';

interface AuthModalProps {
  open: boolean;
  language?: LanguageCode;
  settings?: StationSettings;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserAccount) => void;
}

type SocialProvider = 'google' | 'apple';

interface AuthCopy {
  closeLabel: string;
  brandSubtitle: string;
  footerLine: string;
  passengerHeading: string;
  passengerSubtitle: string;
  continueGoogle: string;
  continueApple: string;
  connectingProvider: string;
  passengerPrivacyNote: string;
  passengerAccountNote: string;
  providerNotConfiguredGoogle: string;
  providerNotConfiguredApple: string;
  errorCancelled: string;
  errorPopupBlocked: string;
  errorVerifyFailed: string;
  errorNetwork: string;
  errorExpired: string;
  errorSuspended: string;
  managedBy: string;
}

const AUTH_COPY_BASE: Record<'en' | 'om' | 'am', AuthCopy> = {
  en: {
    closeLabel: 'Close sign in dialog',
    brandSubtitle: 'Oromia Transit Portal',
    footerLine: 'Live QR Entry & Exit Verification · Oromia Regional Transit',
    passengerHeading: 'Passenger Sign-In',
    passengerSubtitle:
      'Sign in or create your passenger account automatically using only your name and email. No password required.',
    continueGoogle: 'Continue with Google',
    continueApple: 'Continue with Apple',
    connectingProvider: 'Connecting...',
    passengerPrivacyNote: 'We only receive your name and email. We never ask for or store social passwords.',
    passengerAccountNote: 'This sign-in creates or opens a passenger travel account.',
    providerNotConfiguredGoogle: 'Google sign-in is not configured on this server yet.',
    providerNotConfiguredApple: 'Apple sign-in is not configured on this server yet.',
    errorCancelled: 'Sign-in was cancelled.',
    errorPopupBlocked: 'Pop-up window was blocked. Please allow pop-ups and try again.',
    errorVerifyFailed: 'Could not verify your account. Please try again.',
    errorNetwork: 'Network error during sign-in. Please check your connection and try again.',
    errorExpired: 'Sign-in session expired. Please try again.',
    errorSuspended: 'This account is suspended. Please contact the transport agency.',
    managedBy: 'Managed by',
  },
  om: {
    closeLabel: 'Fuula seensaa cufi',
    brandSubtitle: 'Poortaalii Geejjiba Oromiyaa',
    footerLine: 'Mirkaneessa QR Seensaa fi Bahumsaa · Geejjiba Oromiyaa',
    passengerHeading: 'Seensa Imaltootaa',
    passengerSubtitle:
      'Maqaa fi imeelii keessan qofaan herrega imaltootaa ofumaan uumaa ykn seenaa. Jechi icciitii hin barbaachisu.',
    continueGoogle: 'Google waliin itti fufi',
    continueApple: 'Apple waliin itti fufi',
    connectingProvider: 'Wal-qabsiisaa jira...',
    passengerPrivacyNote: 'Maqaa fi imeelii qofa fudhanna. Jecha icciitii gonkumaa hin gaafannu hin kuusnus.',
    passengerAccountNote: 'Seensi kun herrega imalaa imaltootaa qofa uuma ykn bana.',
    providerNotConfiguredGoogle: 'Seensi Google sarvara kana irratti ammaaf hin qindaa’in.',
    providerNotConfiguredApple: 'Seensi Apple sarvara kana irratti ammaaf hin qindaa’in.',
    errorCancelled: 'Seensi addaan citeera.',
    errorPopupBlocked: 'Foddaan pop-up dhorkameera. Maaloo pop-up hayyamiitii irra deebi’i yaali.',
    errorVerifyFailed: 'Herrega keessan mirkaneessuu hin dandeenye. Irra deebi’aa yaalaa.',
    errorNetwork: 'Dogoggora neetworkii. Maaloo intarneeta keessan ilaalaatii irra deebi’aa.',
    errorExpired: 'Yeroon seensaa darbeera. Irra deebi’aa yaalaa.',
    errorSuspended: 'Herregni kun uggurameera. Maaloo ejensii geejjibaa qunnamaa.',
    managedBy: 'Kan bulchamu:',
  },
  am: {
    closeLabel: 'የመግቢያ መስኮቱን ዝጋ',
    brandSubtitle: 'የኦሮሚያ ትራንዚት ፖርታል',
    footerLine: 'ቀጥታ የQR መግቢያ እና መውጫ ማረጋገጫ · ኦሮሚያ ትራንዚት',
    passengerHeading: 'የተጓዥ መግቢያ',
    passengerSubtitle:
      'ስምዎን እና ኢሜይልዎን ብቻ በመጠቀም በራስ-ሰር የተጓዥ መለያ ይፍጠሩ ወይም ይግቡ። የይለፍ ቃል አያስፈልግም።',
    continueGoogle: 'በGoogle ይቀጥሉ',
    continueApple: 'በApple ይቀጥሉ',
    connectingProvider: 'በመገናኘት ላይ...',
    passengerPrivacyNote: 'ስምዎን እና ኢሜይልዎን ብቻ እንቀበላለን። የማህበራዊ የይለፍ ቃል በፍጹም አንጠይቅም፣ አናስቀምጥም።',
    passengerAccountNote: 'ይህ መግቢያ የተጓዥ የጉዞ መለያ ብቻ ይፈጥራል ወይም ይከፍታል።',
    providerNotConfiguredGoogle: 'የGoogle መግቢያ በዚህ ሰርቨር ላይ ገና አልተዋቀረም።',
    providerNotConfiguredApple: 'የApple መግቢያ በዚህ ሰርቨር ላይ ገና አልተዋቀረም።',
    errorCancelled: 'መግባት ተሰርዟል።',
    errorPopupBlocked: 'ብቅ-ባይ መስኮቱ ተዘግቷል። እባክዎ ፖፕ-አፕ ይፍቀዱና እንደገና ይሞክሩ።',
    errorVerifyFailed: 'መለያዎን ማረጋገጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
    errorNetwork: 'የኔትወርክ ስህተት ተፈጥሯል። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።',
    errorExpired: 'የመግቢያ ጊዜው አልቋል። እባክዎ እንደገና ይሞክሩ።',
    errorSuspended: 'ይህ መለያ ታግዷል። እባክዎ የትራንስፖርት ኤጀንሲውን ያግኙ።',
    managedBy: 'የሚተዳደረው በ',
  },
};

function getAuthCopy(lang: LanguageCode = 'en'): AuthCopy {
  if (lang === 'om') return AUTH_COPY_BASE.om;
  if (lang === 'am') return AUTH_COPY_BASE.am;
  return AUTH_COPY_BASE.en;
}

const BACKDROP_BOKEH = [
  { size: 120, top: '6%', left: '4%', opacity: 0.09 },
  { size: 220, bottom: '-4%', left: '-2%', opacity: 0.1 },
  { size: 90, top: '14%', right: '10%', opacity: 0.07 },
  { size: 180, bottom: '8%', right: '4%', opacity: 0.08 },
  { size: 42, top: '42%', right: '2%', opacity: 0.1 },
];

function GoogleLogo() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg className="w-5 h-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.365 12.64c-.02-2.08 1.7-3.08 1.78-3.13-.97-1.42-2.48-1.61-3.02-1.64-1.28-.13-2.5.76-3.15.76-.66 0-1.66-.74-2.73-.72-1.4.02-2.69.82-3.41 2.07-1.46 2.53-.37 6.27 1.05 8.32.7 1.01 1.53 2.14 2.62 2.1 1.05-.04 1.45-.68 2.72-.68 1.27 0 1.63.68 2.74.66 1.13-.02 1.85-1.03 2.54-2.04.8-1.17 1.13-2.3 1.15-2.36-.03-.01-2.27-.87-2.29-3.34zM14.3 6.53c.58-.7.97-1.68.86-2.66-.83.03-1.84.55-2.44 1.25-.53.62-.99 1.62-.87 2.57.93.07 1.87-.47 2.45-1.16z" />
    </svg>
  );
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  language = 'en',
  settings,
  onClose,
  onAuthenticated,
}) => {
  const c = getAuthCopy(language);
  const agencyName = getManagingAgencyName(settings, language);
  const [socialPending, setSocialPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  function triggerError(message: string) {
    setError(message);
    setShakeKey((k) => k + 1);
  }

  function mapOAuthError(code?: string, fallback?: string): string {
    if (code === 'CANCELLED') return c.errorCancelled;
    if (code === 'INVALID_STATE') return c.errorExpired;
    if (code === 'ACCOUNT_SUSPENDED') return c.errorSuspended;
    if (code === 'PROVIDER_NOT_CONFIGURED') {
      return fallback?.toLowerCase().includes('apple')
        ? c.providerNotConfiguredApple
        : c.providerNotConfiguredGoogle;
    }
    return fallback || c.errorVerifyFailed;
  }

  async function completeSocialExchange(exchangeCode?: string): Promise<boolean> {
    try {
      const resp = await fetch(apiUrl('/api/auth/social/exchange'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exchangeCode ? { exchangeCode } : {}),
      });
      if (!resp.ok) {
        if (exchangeCode) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          triggerError(data.error || c.errorVerifyFailed);
        }
        return false;
      }
      const data = (await resp.json()) as { token: string; user: UserAccount };
      if (!data.token || !data.user) {
        triggerError(c.errorVerifyFailed);
        return false;
      }
      onAuthenticated(data.token, data.user);
      onClose();
      return true;
    } catch {
      if (exchangeCode) {
        triggerError(c.errorNetwork);
      }
      return false;
    }
  }

  useEffect(() => {
    if (!open) {
      stopPolling();
      setSocialPending(null);
      setError(null);
      return;
    }

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const data = event.data as
        | { type?: string; exchangeCode?: string; code?: string; error?: string }
        | undefined;
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        await completeSocialExchange(data.exchangeCode);
        setSocialPending(null);
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setSocialPending(null);
        triggerError(mapOAuthError(data.code, data.error));
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('message', handleMessage);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('message', handleMessage);
      document.removeEventListener('keydown', handleEscape);
      stopPolling();
    };
  }, [open, language]);

  async function handleSocialSignIn(provider: SocialProvider) {
    setError(null);
    setSocialPending(provider);
    try {
      const resp = await fetch(apiUrl(`/api/auth/social/url?provider=${encodeURIComponent(provider)}`), {
        credentials: 'include',
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        url?: string;
        code?: string;
        error?: string;
      };
      if (!resp.ok || !payload.url) {
        setSocialPending(null);
        if (payload.code === 'PROVIDER_NOT_CONFIGURED') {
          triggerError(
            provider === 'google' ? c.providerNotConfiguredGoogle : c.providerNotConfiguredApple
          );
        } else {
          triggerError(payload.error || c.errorVerifyFailed);
        }
        return;
      }

      const popup = window.open(
        payload.url,
        `adama_${provider}_signin`,
        'width=520,height=660,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setSocialPending(null);
        triggerError(c.errorPopupBlocked);
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        const signedIn = await completeSocialExchange();
        setSocialPending(null);
        if (!signedIn) {
          triggerError(c.errorCancelled);
        }
      }, 450);
    } catch {
      setSocialPending(null);
      triggerError(c.errorNetwork);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091529]/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
        >
          <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
            {BACKDROP_BOKEH.map((orb, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: orb.opacity, scale: 0.96 }}
                animate={{
                  opacity: [orb.opacity * 0.7, orb.opacity * 1.25, orb.opacity * 0.7],
                  y: [0, -14, 0],
                }}
                transition={{
                  duration: 10 + idx * 2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                style={{
                  width: orb.size,
                  height: orb.size,
                  top: orb.top,
                  bottom: orb.bottom,
                  left: orb.left,
                  right: orb.right,
                }}
                className="absolute rounded-full bg-[#22D3EE]"
              />
            ))}
          </div>

          <motion.div
            key="auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={c.passengerHeading}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[920px] max-h-[92vh] overflow-y-auto rounded-[28px] bg-[#0F2342] shadow-[0_32px_80px_rgba(6,16,33,0.65)] border border-[#22D3EE]/20 grid md:grid-cols-12"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={c.closeLabel}
              className="absolute top-3.5 right-3.5 z-30 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white/90 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative md:col-span-6 bg-[#0F1B35] flex flex-col justify-between p-5 sm:p-8 min-h-[140px] md:min-h-[520px] overflow-hidden">
              <img
                src="/assets/aistudio/Adama-Monument-1024x985_9cdb5e84.jpg"
                alt=""
                loading="lazy"
                decoding="async"
                className="md:hidden absolute inset-0 w-full h-full object-cover object-center opacity-55 pointer-events-none select-none"
              />
              <video
                src="/assets/aistudio/Station_Gate_Loop_9df33bd6.mp4"
                poster="/assets/aistudio/Adama-Monument-1024x985_9cdb5e84.jpg"
                autoPlay
                loop
                muted
                playsInline
                preload="none"
                aria-label="Adama Smart Station entry and exit gate scanning loop"
                className="hidden md:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0C162C]/80 via-transparent to-[#0C162C]/85 pointer-events-none" />

              <div className="relative z-10 flex items-center gap-2.5 pr-10 md:pr-14">
                <div className="w-10 h-10 rounded-full bg-[#4FB3DA]/20 backdrop-blur-sm border border-[#22D3EE]/40 flex items-center justify-center shrink-0">
                  <Bus className="w-5 h-5 text-[#22D3EE]" aria-hidden="true" />
                </div>
                <div className="leading-tight">
                  <p className="font-display text-sm font-semibold tracking-tight text-white">
                    Adama Smart Station
                  </p>
                  <p className="text-[11px] font-medium text-white/80">{c.brandSubtitle}</p>
                </div>
              </div>

              <div className="relative z-10 text-[11px] leading-snug text-white/85 pr-12">
                <p className="font-semibold text-white">{agencyName}</p>
                <p>{c.footerLine}</p>
              </div>

              <svg
                className="hidden md:block absolute top-0 right-[-1px] h-full w-24 lg:w-28 pointer-events-none z-20"
                viewBox="0 0 120 600"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M28,0 C110,95 4,210 74,315 C140,415 112,520 54,600 L120,600 L120,0 Z"
                  fill="#0F2342"
                />
              </svg>

              <svg
                className="md:hidden absolute bottom-[-1px] left-0 w-full h-8 pointer-events-none z-20"
                viewBox="0 0 400 40"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0,18 C110,42 260,0 400,24 L400,40 L0,40 Z" fill="#0F2342" />
              </svg>
            </div>

            <div className="relative md:col-span-6 bg-[#0F2342] text-white px-6 py-8 sm:px-9 sm:py-10 flex flex-col justify-between">
              <div className="w-full max-w-[360px] mx-auto my-auto space-y-5">
                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      key={`err-${shakeKey}`}
                      initial={{ opacity: 0, y: -6, x: 0 }}
                      animate={{ opacity: 1, y: 0, x: [0, -6, 6, -3, 3, 0] }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.3 }}
                      className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-950/70 border border-red-400/40 text-xs text-red-100"
                      role="alert"
                    >
                      <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                      {c.passengerHeading}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {c.passengerSubtitle}
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    <button
                      type="button"
                      disabled={socialPending !== null}
                      onClick={() => handleSocialSignIn('google')}
                      className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-[#0F2342] text-sm font-semibold shadow-md border border-slate-200 flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                    >
                      {socialPending === 'google' ? (
                        <Loader2 className="w-5 h-5 animate-spin text-[#1D6BFF]" />
                      ) : (
                        <GoogleLogo />
                      )}
                      <span>
                        {socialPending === 'google' ? c.connectingProvider : c.continueGoogle}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={socialPending !== null}
                      onClick={() => handleSocialSignIn('apple')}
                      className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#050B14] hover:bg-black text-white text-sm font-semibold shadow-md border border-white/25 flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                    >
                      {socialPending === 'apple' ? (
                        <Loader2 className="w-5 h-5 animate-spin text-[#22D3EE]" />
                      ) : (
                        <AppleLogo />
                      )}
                      <span>
                        {socialPending === 'apple' ? c.connectingProvider : c.continueApple}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-xl bg-white/6 border border-[#22D3EE]/25 p-3.5 space-y-1.5 text-[11px] leading-relaxed text-slate-300">
                    <p className="flex items-start gap-2">
                      <UserCheck className="w-3.5 h-3.5 text-[#22D3EE] shrink-0 mt-0.5" />
                      <span>{c.passengerPrivacyNote}</span>
                    </p>
                    <p className="flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#4FB3DA] shrink-0 mt-0.5" />
                      <span>{c.passengerAccountNote}</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 text-right text-[11px] leading-snug text-slate-300">
                <p>
                  {c.managedBy}{' '}
                  <span className="font-semibold text-[#22D3EE]">{agencyName}</span>
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
