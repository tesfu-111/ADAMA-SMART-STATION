import { apiUrl } from '../lib/api';
import {
  AlertCircle,
  Bus,
  CarFront,
  MessageCircle,
  Minus,
  PhoneCall,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

interface StationAssistantWidgetProps {
  language: LanguageCode;
  emergencyPhone?: string;
  onOpenContact: () => void;
  onOpenReportProblem: () => void;
}

const COPY_BASE: Record<
  'en' | 'om' | 'am',
  {
    launcherLabel: string;
    title: string;
    subtitle: string;
    welcome: string;
    placeholder: string;
    send: string;
    minimize: string;
    close: string;
    restore: string;
    quickTitle: string;
    quickQuestions: string[];
    privacyNote: string;
    typing: string;
    unavailableTitle: string;
    unavailableBody: string;
    retry: string;
    contactBtn: string;
    reportBtn: string;
  }
> = {
  en: {
    launcherLabel: 'Ask Adama Smart Station Assistant',
    title: 'Adama Station Assistant',
    subtitle: 'Live station data · EN / OM / አማ',
    welcome:
      'Hello! Ask me about available minibuses, free seats, official ETB fares, road distances, station news, QR tickets, or how to contact us.',
    placeholder: 'Ask about routes, fares, news, QR tickets...',
    send: 'Send message',
    minimize: 'Minimize chat',
    close: 'Close chat',
    restore: 'Open assistant chat',
    quickTitle: 'Quick questions',
    quickQuestions: [
      'Is there a minibus to Addis Ababa?',
      'What is the fare to Hawassa?',
      'Latest station news',
      'How do I report a problem?',
      'How does the QR ticket work?',
    ],
    privacyNote: 'Conversations are not saved. Official station data only.',
    typing: 'Checking station data...',
    unavailableTitle: 'Assistant temporarily unavailable',
    unavailableBody:
      'I could not reach the station assistant right now. You can retry, check Live Departures, or contact the station desk directly.',
    retry: 'Try again',
    contactBtn: 'Contact Desk',
    reportBtn: 'Report a Problem',
  },
  om: {
    launcherLabel: 'Gargaaraa Buufata Ismaartii Adaamaa Gaafadhu',
    title: 'Gargaaraa Buufata Adaamaa',
    subtitle: 'Odeeffannoo kallattii · EN / OM / አማ',
    welcome:
      'Akkam! Minibaasii jiran, teessoo hafe, gatii seeraa ETB, fageenya karaa, oduu buufataa, tikkeettii QR ykn teessoo keenya na gaafachuu dandeessa.',
    placeholder: 'Daandii, gatii, oduu, tikkeettii QR gaafadhu...',
    send: 'Ergi',
    minimize: 'Xiqqeessi',
    close: 'Cufi',
    restore: 'Gargaaraa bani',
    quickTitle: 'Gaaffilee saffisaa',
    quickQuestions: [
      'Minibaasiin gara Finfinnee jiraa?',
      'Gatiin gara Hawaasaa meeqa?',
      'Oduu buufataa haaraa',
      'Rakkoo akkamittan gabaasa?',
      'Tikkeettiin QR akkamitti hojjeta?',
    ],
    privacyNote: 'Haasaan hin kuufamu. Odeeffannoo buufataa qofa.',
    typing: 'Odeeffannoo buufataa ilaalaa jira...',
    unavailableTitle: 'Gargaaraan yeroof hin argamu',
    unavailableBody:
      'Yeroo ammaa deebii argachuu hin dandeenye. Irra deebi’i yaali ykn deeskii buufataa qunnami.',
    retry: 'Irra deebi’i',
    contactBtn: 'Nu Qunnamaa',
    reportBtn: 'Rakkoo Gabaasi',
  },
  am: {
    launcherLabel: 'የአዳማ ስማርት መናኸሪያ ረዳትን ይጠይቁ',
    title: 'የአዳማ መናኸሪያ ረዳት',
    subtitle: 'ቀጥታ መረጃ · EN / OM / አማ',
    welcome:
      'ሰላም! ስለ ሚኒባሶች፣ ቀሪ ወንበሮች፣ ይፋዊ ታሪፍ (ETB)፣ ርቀት፣ ዜና፣ QR ትኬት እና የመገናኛ መረጃ መጠየቅ ይችላሉ።',
    placeholder: 'ስለ መስመር፣ ታሪፍ፣ ዜና፣ QR ትኬት ይጠይቁ...',
    send: 'ላክ',
    minimize: 'አሳንስ',
    close: 'ዝጋ',
    restore: 'ረዳቱን ክፈት',
    quickTitle: 'ፈጣን ጥያቄዎች',
    quickQuestions: [
      'ወደ አዲስ አበባ ሚኒባስ አለ?',
      'ወደ ሀዋሳ ታሪፍ ስንት ነው?',
      'የቅርብ ጊዜ የመናኸሪያ ዜና',
      'ችግር እንዴት ሪፖርት አደርጋለሁ?',
      'የQR ትኬት እንዴት ይሰራል?',
    ],
    privacyNote: 'ውይይቶች አይቀመጡም። ከመናኸሪያው መረጃ ብቻ።',
    typing: 'የመናኸሪያ መረጃ እየተፈተሸ ነው...',
    unavailableTitle: 'ረዳቱ ለጊዜው አይገኝም',
    unavailableBody:
      'አሁን መልስ ማግኘት አልተቻለም። እንደገና ይሞክሩ ወይም የመናኸሪያውን የእገዛ ጠረጴዛ ያግኙ።',
    retry: 'እንደገና ሞክር',
    contactBtn: 'ያግኙን',
    reportBtn: 'ችግር ሪፖርት',
  },
};

const COPY: Record<LanguageCode, (typeof COPY_BASE)['en']> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

export const StationAssistantWidget: React.FC<StationAssistantWidgetProps> = ({
  language,
  emergencyPhone,
  onOpenContact,
  onOpenReportProblem,
}) => {
  const c = COPY[language];
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, isMinimized]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
    window.setTimeout(() => launcherRef.current?.focus(), 60);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const text = rawText.trim().slice(0, 500);
      if (!text || loading) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
      };

      const historyPayload = messages
        .filter((m) => !m.error)
        .slice(-4)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setLastFailedPrompt(null);
      setLoading(true);

      try {
        const res = await fetch(apiUrl('/api/assistant/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            language,
            history: historyPayload,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          setLastFailedPrompt(text);
          setMessages((prev) => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: 'assistant',
              text: data.error || c.unavailableBody,
              error: true,
            },
          ]);
          return;
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.reply || '',
          },
        ]);
      } catch {
        setLastFailedPrompt(text);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: c.unavailableBody,
            error: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [loading, messages, language, c.unavailableBody]
  );

  return (
    <div className="fixed z-40 bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 lg:bottom-6 lg:right-6 flex flex-col items-end gap-3 pointer-events-none">
      {/* Chat Window / Minimized Bar */}
      <AnimatePresence>
        {isOpen && isMinimized && (
          <motion.button
            key="minimized-bar"
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            onClick={() => setIsMinimized(false)}
            aria-label={c.restore}
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full bg-[#0F2342] text-white border border-[#22D3EE]/50 shadow-[0_12px_32px_rgba(15,35,66,0.38)] px-4 py-2.5 hover:bg-[#132C52] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#22D3EE] text-[#0F2342]">
              <CarFront className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-wide">{c.title}</span>
            <span
              role="button"
              tabIndex={0}
              aria-label={c.close}
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  handleClose();
                }
              }}
              className="ml-1 p-0.5 rounded-full text-white/75 hover:text-white hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          </motion.button>
        )}

        {isOpen && !isMinimized && (
          <motion.section
            key="chat-window"
            role="dialog"
            aria-label={c.title}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto fixed inset-x-3 top-16 bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:static sm:inset-auto sm:w-[388px] sm:h-[560px] sm:max-h-[calc(100svh-8rem)] flex flex-col rounded-2xl overflow-hidden bg-white border border-[#1D6BFF]/30 shadow-[0_22px_60px_rgba(11,27,54,0.34)]"
          >
            {/* Dark Navy + Electric Blue + Cyan Header */}
            <header className="shrink-0 bg-gradient-to-r from-[#0B1B36] via-[#0F2342] to-[#11428F] text-white px-4 py-3.5 flex items-center justify-between gap-2 border-b border-[#22D3EE]/30">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-[#22D3EE] to-[#1D6BFF] text-white shadow-inner shrink-0">
                  <Bus className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight truncate">{c.title}</h2>
                  <p className="text-[11px] text-[#67E8F9] truncate">{c.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsMinimized(true)}
                  aria-label={c.minimize}
                  title={c.minimize}
                  className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={c.close}
                  title={c.close}
                  className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Message Thread */}
            <div
              role="log"
              aria-live="polite"
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#F6F9FC]"
            >
              {/* Welcome Bubble */}
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0F2342] text-[#22D3EE] shrink-0">
                  <CarFront className="w-3.5 h-3.5" />
                </span>
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-800 shadow-xs">
                  {c.welcome}
                </div>
              </div>

              {/* Quick Question Suggestions */}
              {messages.length === 0 && (
                <div className="pl-9 space-y-2 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {c.quickTitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {c.quickQuestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendQuestion(q)}
                        disabled={loading}
                        className="text-left text-xs font-medium px-3 py-2 rounded-xl bg-white border border-[#1D6BFF]/30 text-[#0F2342] hover:bg-[#EBF4FF] hover:border-[#1D6BFF] transition-colors shadow-2xs cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Conversation Messages */}
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#1D6BFF] text-white px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs whitespace-pre-wrap">
                      {msg.text}
                    </div>
                  </div>
                ) : msg.error ? (
                  <div key={msg.id} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-100 text-amber-700 shrink-0">
                      <AlertCircle className="w-4 h-4" />
                    </span>
                    <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs leading-relaxed text-amber-950 space-y-2.5">
                      <div className="font-bold">{c.unavailableTitle}</div>
                      <p>{msg.text}</p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {lastFailedPrompt && (
                          <button
                            type="button"
                            onClick={() => void sendQuestion(lastFailedPrompt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F2342] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#16345E]"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{c.retry}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenContact}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-[11px] font-semibold cursor-pointer hover:bg-amber-100"
                        >
                          <PhoneCall className="w-3 h-3" />
                          <span>{c.contactBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenReportProblem}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-[11px] font-semibold cursor-pointer hover:bg-amber-100"
                        >
                          <span>{c.reportBtn}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0F2342] text-[#22D3EE] shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-800 shadow-xs whitespace-pre-wrap">
                      {msg.text}
                    </div>
                  </div>
                )
              )}

              {/* Typing Indicator */}
              {loading && (
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0F2342] text-[#22D3EE] shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                  </span>
                  <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-slate-500 shadow-xs">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1D6BFF] animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0F2342] animate-bounce [animation-delay:300ms]" />
                    </span>
                    <span>{c.typing}</span>
                  </div>
                </div>
              )}

              <div ref={endOfMessagesRef} />
            </div>

            {/* Quick Support Strip */}
            <div className="shrink-0 px-4 py-1.5 bg-white border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="truncate">{c.privacyNote}</span>
              <button
                type="button"
                onClick={onOpenContact}
                className="font-semibold text-[#1D6BFF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {emergencyPhone || c.contactBtn}
              </button>
            </div>

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="shrink-0 p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                maxLength={500}
                disabled={loading}
                onChange={(e) => setInput(e.target.value)}
                placeholder={c.placeholder}
                aria-label={c.placeholder}
                className="flex-1 min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1D6BFF] focus:ring-2 focus:ring-[#22D3EE]/35"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={c.send}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-gradient-to-br from-[#1D6BFF] to-[#0F2342] text-white inline-flex items-center justify-center hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Fixed Round Launcher Button */}
      <button
        ref={launcherRef}
        type="button"
        onClick={() => {
          if (isOpen && isMinimized) {
            setIsMinimized(false);
          } else {
            setIsOpen((prev) => !prev);
            setIsMinimized(false);
          }
        }}
        aria-label={isOpen && !isMinimized ? c.close : c.launcherLabel}
        aria-expanded={isOpen && !isMinimized}
        className="pointer-events-auto relative inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-[#0F2342] via-[#1245A8] to-[#22D3EE] text-white shadow-[0_10px_28px_rgba(15,35,66,0.42)] ring-2 ring-white/90 hover:scale-105 active:scale-95 transition-transform cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
      >
        {isOpen && !isMinimized ? (
          <X className="w-6 h-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="w-6 h-6" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};
