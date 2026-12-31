import {
  Accessibility,
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  HelpCircle,
  Info,
  LifeBuoy,
  MapPin,
  MessageSquareText,
  Phone,
  PhoneCall,
  Printer,
  QrCode,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Wallet,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { PublicStationBundle } from '../lib/api';
import {
  HELP_TRANSLATIONS,
  type HelpFaqItem,
  type HelpSectionId,
} from '../lib/helpI18n';
import type { LanguageCode } from '../types';

interface HelpCenterViewProps {
  section: HelpSectionId;
  onSectionChange: (section: HelpSectionId) => void;
  station: PublicStationBundle;
  language: LanguageCode;
  onOpenLiveDepartures: () => void;
  onOpenStationInfo: () => void;
  onOpenNews: () => void;
}

const SECTION_ICONS: Record<HelpSectionId, React.ElementType> = {
  help_info: Info,
  disabilities: Accessibility,
  payments_tickets: CreditCard,
  tips_faqs: HelpCircle,
  rights_rules: Scale,
  contact: PhoneCall,
};

const ROAD_CHECK_TONES: Record<string, string> = {
  VALID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REUSED: 'bg-amber-50 text-amber-800 border-amber-200',
  EXPIRED: 'bg-orange-50 text-orange-800 border-orange-200',
  REFUNDED: 'bg-sky-50 text-sky-800 border-sky-200',
  'FAKE / INVALID': 'bg-red-50 text-red-800 border-red-200',
};

function normalizeTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({
  section,
  onSectionChange,
  station,
  language,
  onOpenLiveDepartures,
  onOpenStationInfo,
  onOpenNews,
}) => {
  const h = HELP_TRANSLATIONS[language];
  const [searchQuery, setSearchQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState<'all' | HelpFaqItem['category']>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(h.tipsFaqs.faqs[0]?.id ?? null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingFaqs = useMemo(() => {
    return h.tipsFaqs.faqs.filter((faq) => {
      if (faqCategory !== 'all' && faq.category !== faqCategory) return false;
      if (!normalizedQuery) return true;
      return (
        faq.question.toLowerCase().includes(normalizedQuery) ||
        faq.answer.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [h.tipsFaqs.faqs, faqCategory, normalizedQuery]);

  const searchResultSections = useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{ id: HelpSectionId; label: string; snippet: string }> = [];
    const check = (id: HelpSectionId, label: string, textPool: string[]) => {
      const hit = textPool.find((txt) => txt.toLowerCase().includes(normalizedQuery));
      if (hit) {
        results.push({ id, label, snippet: hit });
      }
    };

    check('help_info', h.menuItems[0].label, [
      h.helpInfo.intro,
      ...h.helpInfo.overviewCards.flatMap((c) => [c.title, c.description, ...(c.bullets || [])]),
      ...h.helpInfo.gateFlowSteps.flatMap((s) => [s.title, s.detail]),
      ...h.helpInfo.rules,
    ]);
    check('disabilities', h.menuItems[1].label, [
      h.disabilities.intro,
      h.disabilities.commitmentBody,
      ...h.disabilities.features.flatMap((c) => [c.title, c.description, ...(c.bullets || [])]),
      ...h.disabilities.requestSteps.flatMap((s) => [s.title, s.detail]),
      h.disabilities.companionBody,
    ]);
    check('payments_tickets', h.menuItems[2].label, [
      h.paymentsTickets.intro,
      ...h.paymentsTickets.passengerCards.flatMap((c) => [c.title, c.description, ...(c.bullets || [])]),
      h.paymentsTickets.walletIntro,
      ...h.paymentsTickets.walletSteps.flatMap((s) => [s.title, s.detail]),
      h.paymentsTickets.roadCheckBody,
      ...h.paymentsTickets.securityPoints,
    ]);
    check('tips_faqs', h.menuItems[3].label, [
      h.tipsFaqs.intro,
      ...h.tipsFaqs.tips.flatMap((c) => [c.title, c.description]),
      h.tipsFaqs.corridorsBody,
      ...h.tipsFaqs.faqs.flatMap((f) => [f.question, f.answer]),
    ]);
    check('rights_rules', h.menuItems[4].label, [
      h.rightsRules.intro,
      ...h.rightsRules.rightsCards.flatMap((c) => [c.title, c.description, ...(c.bullets || [])]),
      ...h.rightsRules.rulesCards.flatMap((c) => [c.title, c.description]),
      ...h.rightsRules.prohibitedItems,
      ...h.rightsRules.reportSteps.flatMap((s) => [s.title, s.detail]),
    ]);
    check('contact', h.menuItems[5].label, [
      h.contact.intro,
      h.contact.stationAddress,
      ...h.contact.serviceDesks.flatMap((d) => [d.name, d.location, d.detail]),
    ]);

    return results;
  }, [h, normalizedQuery]);

  const liveTariffRows = useMemo(() => {
    const routeById = new Map(station.routes.map((r) => [r.id, r]));
    return station.tariffs.slice(0, 14).map((tariff) => {
      const route = routeById.get(tariff.routeId);
      return {
        id: tariff.id,
        destination: route?.destination || tariff.routeId,
        vehicleType: tariff.vehicleType,
        fare: tariff.officialFareEtb,
        distanceKm: route?.distanceKm ?? null,
      };
    });
  }, [station.routes, station.tariffs]);

  const emergencyPhone = station.settings.emergencyDeskPhone || '+251 22 111 0911';
  const cityPolicePhone = station.settings.cityPolicePhone || '+251 22 111 0199';
  const trafficPolicePhone = station.settings.trafficPolicePhone || '+251 22 111 0299';
  const smsGateway = station.settings.smsEmergencyGatewayNumber || '9911';
  const openingHours = station.settings.openingHours || '05:00 – 21:00 EAT (Daily)';

  const ActiveIcon = SECTION_ICONS[section];
  const activeMenuItem = h.menuItems.find((m) => m.id === section) || h.menuItems[0];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* Compact Navy Help Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0F2342] text-white border border-slate-800/40 px-6 py-7 sm:px-9 sm:py-9 shadow-sm">
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-[#4FB3DA]/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#4FB3DA]">
              <LifeBuoy className="w-4 h-4 shrink-0" />
              <span>{h.navLabel} · {station.settings.stationName || 'ADAMA Smart Station'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {h.hubTitle}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">{h.hubSubtitle}</p>
          </div>

          <div className="w-full lg:w-96 shrink-0">
            <label htmlFor="help-center-search" className="sr-only">
              {h.searchPlaceholder}
            </label>
            <div className="relative flex items-center bg-white rounded-xl border border-slate-200 shadow-sm focus-within:ring-2 focus-within:ring-[#4FB3DA]">
              <Search className="w-4 h-4 text-slate-400 ml-3.5 shrink-0 pointer-events-none" />
              <input
                id="help-center-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={h.searchPlaceholder}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent border-0 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={h.clearSearch}
                  className="p-2 mr-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Instant Search Match Strip */}
        {normalizedQuery && (
          <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
            {searchResultSections.length === 0 ? (
              <p className="text-xs text-white/80">{h.noSearchResults}</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {searchResultSections.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      onSectionChange(res.id);
                      if (res.id === 'tips_faqs') {
                        setFaqCategory('all');
                      }
                    }}
                    className={`text-left rounded-xl px-3.5 py-2.5 border transition-colors cursor-pointer ${
                      section === res.id
                        ? 'bg-[#4FB3DA] border-[#4FB3DA] text-[#0F2342]'
                        : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between gap-2">
                      <span>{res.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p
                      className={`text-[11px] line-clamp-1 mt-0.5 ${
                        section === res.id ? 'text-[#0F2342]/80' : 'text-white/75'
                      }`}
                    >
                      {res.snippet}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Mobile Horizontal Section Tabs */}
      <div className="lg:hidden flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {h.menuItems.map((item) => {
          const Icon = SECTION_ICONS[item.id];
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSectionChange(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#4FB3DA] border-[#4FB3DA] text-[#0F2342] shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split Layout */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-24">
          <nav
            aria-label={h.menuTitle}
            className="bg-white border border-slate-200 rounded-2xl p-2 shadow-xs space-y-1"
          >
            {h.menuItems.map((item) => {
              const Icon = SECTION_ICONS[item.id];
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSectionChange(item.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#4FB3DA]/15 text-[#0F2342] border border-[#4FB3DA]/40'
                      : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${
                      active ? 'bg-[#4FB3DA] text-[#0F2342]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[13px] leading-snug ${active ? 'font-bold' : 'font-semibold'}`}>
                      {item.label}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{item.shortDesc}</p>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Compact Emergency Phone Card */}
          <div className="bg-[#0F2342] text-white rounded-2xl p-4 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4FB3DA]">
              {h.contact.deskEmergencyLabel}
            </div>
            <a
              href={`tel:${normalizeTel(emergencyPhone)}`}
              className="text-lg font-bold tracking-tight tabular-nums text-white hover:text-[#4FB3DA] inline-flex items-center gap-2"
            >
              <Phone className="w-4 h-4 text-[#4FB3DA]" />
              <span>{emergencyPhone}</span>
            </a>
            <div className="text-[11px] text-white/75 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{openingHours}</span>
            </div>
          </div>
        </aside>

        {/* Active Help Section Body */}
        <div className="lg:col-span-9 space-y-6">
          {/* Section Header Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-xs">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#4FB3DA] text-[#0F2342] shrink-0">
                <ActiveIcon className="w-5 h-5" />
              </span>
              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F2342] leading-tight">
                  {activeMenuItem.label}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {section === 'help_info' && h.helpInfo.intro}
                  {section === 'disabilities' && h.disabilities.intro}
                  {section === 'payments_tickets' && h.paymentsTickets.intro}
                  {section === 'tips_faqs' && h.tipsFaqs.intro}
                  {section === 'rights_rules' && h.rightsRules.intro}
                  {section === 'contact' && h.contact.intro}
                </p>
              </div>
            </div>
          </div>

          {/* 1. HELP & INFO */}
          {section === 'help_info' && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                {h.helpInfo.overviewCards.map((card) => (
                  <article
                    key={card.title}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-xs"
                  >
                    <h3 className="text-base font-bold text-[#0F2342]">{card.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{card.description}</p>
                    {card.bullets && (
                      <ul className="space-y-1.5 pt-1">
                        {card.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#3A9BC2] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-[#3A9BC2]" />
                  <h3 className="text-lg font-bold text-[#0F2342]">{h.helpInfo.gateFlowTitle}</h3>
                </div>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {h.helpInfo.gateFlowSteps.map((s) => (
                    <div
                      key={s.step}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                    >
                      <span className="font-mono text-xs font-bold text-[#0F2342] bg-[#4FB3DA]/30 px-2 py-0.5 rounded">
                        {s.step}
                      </span>
                      <h4 className="text-sm font-bold text-[#0F2342] pt-1">{s.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
                <h3 className="text-base font-bold text-[#0F2342] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.helpInfo.rulesTitle}</span>
                </h3>
                <ul className="space-y-2">
                  {h.helpInfo.rules.map((rule) => (
                    <li key={rule} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {h.helpInfo.linksTitle}
                </h3>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenLiveDepartures}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{h.helpInfo.openLiveDepartures}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenStationInfo}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-[#0F2342] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{h.helpInfo.openStationInfo}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNews}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-[#0F2342] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{h.helpInfo.openNews}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </section>
            </>
          )}

          {/* 2. CUSTOMERS WITH DISABILITIES */}
          {section === 'disabilities' && (
            <>
              <div className="rounded-2xl bg-[#4FB3DA]/15 border border-[#4FB3DA]/40 p-5 sm:p-6 space-y-1.5">
                <h3 className="text-base font-bold text-[#0F2342]">{h.disabilities.commitmentTitle}</h3>
                <p className="text-sm text-[#0F2342]/85 leading-relaxed">
                  {h.disabilities.commitmentBody}
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {h.disabilities.features.map((feat) => (
                  <article
                    key={feat.title}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-xs"
                  >
                    <h3 className="text-base font-bold text-[#0F2342]">{feat.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{feat.description}</p>
                    {feat.bullets && (
                      <ul className="space-y-1.5 pt-1">
                        {feat.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#3A9BC2] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <h3 className="text-lg font-bold text-[#0F2342]">{h.disabilities.requestStepsTitle}</h3>
                <div className="grid sm:grid-cols-3 gap-3.5">
                  {h.disabilities.requestSteps.map((s) => (
                    <div
                      key={s.step}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                    >
                      <span className="font-mono text-xs font-bold text-[#0F2342] bg-[#4FB3DA]/30 px-2 py-0.5 rounded">
                        {s.step}
                      </span>
                      <h4 className="text-sm font-bold text-[#0F2342] pt-1">{s.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 shadow-xs">
                  <h3 className="text-base font-bold text-[#0F2342]">{h.disabilities.companionTitle}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{h.disabilities.companionBody}</p>
                </div>
                <div className="bg-[#0F2342] text-white rounded-2xl p-5 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-white">
                      {h.disabilities.assistanceBannerTitle}
                    </h3>
                    <p className="text-xs text-white/80 leading-relaxed">
                      {h.disabilities.assistanceBannerBody}
                    </p>
                  </div>
                  <a
                    href={`tel:${normalizeTel(emergencyPhone)}`}
                    className="inline-flex items-center gap-2 self-start px-4 py-2 rounded-xl bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-bold tabular-nums transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{emergencyPhone}</span>
                  </a>
                </div>
              </div>
            </>
          )}

          {/* 3. PAYMENTS & TICKETS */}
          {section === 'payments_tickets' && (
            <>
              <section className="space-y-3">
                <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.paymentsTickets.passengerTitle}</span>
                </h3>
                <div className="grid sm:grid-cols-3 gap-4">
                  {h.paymentsTickets.passengerCards.map((card) => (
                    <article
                      key={card.title}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 shadow-xs"
                    >
                      <h4 className="text-sm font-bold text-[#0F2342]">{card.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{card.description}</p>
                      {card.bullets && (
                        <ul className="space-y-1 pt-1">
                          {card.bullets.map((b) => (
                            <li key={b} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                              <CheckCircle2 className="w-3 h-3 text-[#3A9BC2] shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                    <Wallet className="w-5 h-5 text-[#3A9BC2]" />
                    <span>{h.paymentsTickets.walletTitle}</span>
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{h.paymentsTickets.walletIntro}</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {h.paymentsTickets.walletSteps.map((s) => (
                    <div
                      key={s.step}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                    >
                      <span className="font-mono text-xs font-bold text-[#0F2342] bg-[#4FB3DA]/30 px-2 py-0.5 rounded">
                        {s.step}
                      </span>
                      <h4 className="text-sm font-bold text-[#0F2342] pt-1">{s.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0F2342] flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-[#3A9BC2]" />
                    <span>{h.paymentsTickets.roadCheckTitle}</span>
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{h.paymentsTickets.roadCheckBody}</p>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {h.paymentsTickets.roadCheckStatuses.map((st) => (
                    <div
                      key={st.label}
                      className={`rounded-xl border p-3 space-y-1 ${
                        ROAD_CHECK_TONES[st.label] || 'bg-slate-50 text-slate-800 border-slate-200'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold">{st.label}</div>
                      <p className="text-[11px] leading-snug opacity-90">{st.meaning}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
                <h3 className="text-base font-bold text-[#0F2342] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <span>{h.paymentsTickets.securityTitle}</span>
                </h3>
                <ul className="space-y-2">
                  {h.paymentsTickets.securityPoints.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Live Published Route Tariffs */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
                  <h3 className="text-base font-bold text-[#0F2342]">
                    {h.paymentsTickets.liveTariffsTitle}
                  </h3>
                </div>
                {liveTariffRows.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">{h.paymentsTickets.liveTariffsEmpty}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="py-3 px-5">{h.paymentsTickets.colDestination}</th>
                          <th className="py-3 px-4">{h.paymentsTickets.colVehicleType}</th>
                          <th className="py-3 px-4 text-right">{h.paymentsTickets.colDistance}</th>
                          <th className="py-3 px-5 text-right">{h.paymentsTickets.colOfficialFare}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {liveTariffRows.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-5 font-semibold text-[#0F2342]">{row.destination}</td>
                            <td className="py-2.5 px-4 text-slate-600">{row.vehicleType}</td>
                            <td className="py-2.5 px-4 text-right text-slate-500 tabular-nums">
                              {row.distanceKm ? `${row.distanceKm} km` : '—'}
                            </td>
                            <td className="py-2.5 px-5 text-right font-bold text-[#0F2342] tabular-nums">
                              {row.fare} ETB
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* 4. TIPS FOR YOUR JOURNEY & FAQS */}
          {section === 'tips_faqs' && (
            <>
              <section className="space-y-3">
                <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.tipsFaqs.tipsTitle}</span>
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {h.tipsFaqs.tips.map((tip) => (
                    <article
                      key={tip.title}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5 shadow-xs"
                    >
                      <h4 className="text-sm font-bold text-[#0F2342]">{tip.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{tip.description}</p>
                    </article>
                  ))}
                </div>
              </section>

              <div className="rounded-2xl bg-[#4FB3DA]/15 border border-[#4FB3DA]/40 p-5 space-y-1.5">
                <h3 className="text-sm font-bold text-[#0F2342]">{h.tipsFaqs.corridorsTitle}</h3>
                <p className="text-xs sm:text-sm text-[#0F2342]/85 leading-relaxed">
                  {h.tipsFaqs.corridorsBody}
                </p>
              </div>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-[#0F2342]">{h.tipsFaqs.faqsTitle}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFaqCategory('all')}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        faqCategory === 'all'
                          ? 'bg-[#4FB3DA] border-[#4FB3DA] text-[#0F2342]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {h.tipsFaqs.allCategories}
                    </button>
                    {(Object.keys(h.tipsFaqs.categoryLabels) as HelpFaqItem['category'][]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFaqCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          faqCategory === cat
                            ? 'bg-[#4FB3DA] border-[#4FB3DA] text-[#0F2342]'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {h.tipsFaqs.categoryLabels[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                {matchingFaqs.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">{h.noSearchResults}</p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    {matchingFaqs.map((faq) => {
                      const isOpen = openFaqId === faq.id;
                      return (
                        <div key={faq.id} className="bg-white">
                          <button
                            type="button"
                            onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                            aria-expanded={isOpen}
                            className="w-full px-4 sm:px-5 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <span className="text-sm font-semibold text-[#0F2342]">{faq.question}</span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                                isOpen ? 'rotate-180 text-[#0F2342]' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="px-4 sm:px-5 pb-4 pt-0 text-sm text-slate-600 leading-relaxed">
                              {faq.answer}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* 5. YOUR RIGHTS AND RULES ON BOARD */}
          {section === 'rights_rules' && (
            <>
              <section className="space-y-3">
                <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                  <Scale className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.rightsRules.rightsTitle}</span>
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {h.rightsRules.rightsCards.map((card) => (
                    <article
                      key={card.title}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-xs"
                    >
                      <h4 className="text-base font-bold text-[#0F2342]">{card.title}</h4>
                      <p className="text-sm text-slate-600 leading-relaxed">{card.description}</p>
                      {card.bullets && (
                        <ul className="space-y-1.5 pt-1">
                          {card.bullets.map((b) => (
                            <li key={b} className="flex items-start gap-2 text-xs text-slate-700">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.rightsRules.rulesTitle}</span>
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {h.rightsRules.rulesCards.map((card) => (
                    <article
                      key={card.title}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5 shadow-xs"
                    >
                      <h4 className="text-sm font-bold text-[#0F2342]">{card.title}</h4>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{card.description}</p>
                    </article>
                  ))}
                </div>
              </section>

              <section className="bg-red-50/80 border border-red-200 rounded-2xl p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold text-red-900 flex items-center gap-2">
                  <Ban className="w-5 h-5 text-red-700 shrink-0" />
                  <span>{h.rightsRules.prohibitedTitle}</span>
                </h3>
                <ul className="space-y-2">
                  {h.rightsRules.prohibitedItems.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-red-950/90">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0F2342]">{h.rightsRules.reportTitle}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{h.rightsRules.reportBody}</p>
                </div>
                <div className="grid sm:grid-cols-3 gap-3.5">
                  {h.rightsRules.reportSteps.map((s) => (
                    <div
                      key={s.step}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                    >
                      <span className="font-mono text-xs font-bold text-[#0F2342] bg-[#4FB3DA]/30 px-2 py-0.5 rounded">
                        {s.step}
                      </span>
                      <h4 className="text-sm font-bold text-[#0F2342] pt-1">{s.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onSectionChange('contact')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{h.contact.heading}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            </>
          )}

          {/* 6. CONTACT US */}
          {section === 'contact' && (
            <>
              <section className="space-y-3">
                <div>
                  <h3 className="text-lg font-bold text-[#0F2342]">{h.contact.emergencyTitle}</h3>
                  <p className="text-xs text-slate-500">{h.contact.emergencySubtitle}</p>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {[
                    {
                      label: h.contact.deskEmergencyLabel,
                      value: emergencyPhone,
                      href: `tel:${normalizeTel(emergencyPhone)}`,
                      accent: true,
                    },
                    {
                      label: h.contact.deskCityPoliceLabel,
                      value: cityPolicePhone,
                      href: `tel:${normalizeTel(cityPolicePhone)}`,
                    },
                    {
                      label: h.contact.deskTrafficPoliceLabel,
                      value: trafficPolicePhone,
                      href: `tel:${normalizeTel(trafficPolicePhone)}`,
                    },
                    {
                      label: h.contact.deskSmsLabel,
                      value: smsGateway,
                      href: `sms:${normalizeTel(smsGateway)}`,
                      isSms: true,
                    },
                  ].map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-md ${
                        item.accent
                          ? 'bg-[#0F2342] border-[#0F2342] text-white'
                          : 'bg-white border-slate-200 text-[#0F2342]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div
                          className={`text-[11px] font-semibold uppercase tracking-wide ${
                            item.accent ? 'text-[#4FB3DA]' : 'text-slate-500'
                          }`}
                        >
                          {item.label}
                        </div>
                        <div className="text-base font-bold tabular-nums break-words">{item.value}</div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          item.accent ? 'text-[#4FB3DA]' : 'text-[#3A9BC2]'
                        }`}
                      >
                        {item.isSms ? (
                          <MessageSquareText className="w-3.5 h-3.5" />
                        ) : (
                          <Phone className="w-3.5 h-3.5" />
                        )}
                        <span>{h.contact.callNow}</span>
                      </span>
                    </a>
                  ))}
                </div>
              </section>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-xs">
                  <h3 className="text-base font-bold text-[#0F2342] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#3A9BC2]" />
                    <span>{h.contact.stationLocationTitle}</span>
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{h.contact.stationAddress}</p>
                  <div className="pt-1 flex items-center gap-2 text-xs text-slate-600">
                    <Clock className="w-4 h-4 text-[#3A9BC2] shrink-0" />
                    <span>
                      <strong className="text-[#0F2342]">{h.contact.openingHoursLabel}:</strong>{' '}
                      {openingHours}
                    </span>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2.5">
                  <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>{h.contact.deskEmergencyLabel}</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                    {h.contact.responseNote}
                  </p>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{h.contact.printSummary}</span>
                  </button>
                </div>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-[#0F2342] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#3A9BC2]" />
                  <span>{h.contact.serviceDesksTitle}</span>
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {h.contact.serviceDesks.map((desk) => (
                    <article
                      key={desk.name}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5 shadow-xs"
                    >
                      <h4 className="text-sm font-bold text-[#0F2342]">{desk.name}</h4>
                      <div className="text-xs text-[#3A9BC2] font-semibold">{desk.location}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{desk.hours}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed pt-1">{desk.detail}</p>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
