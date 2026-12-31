import {
  ArrowUp,
  BusFront,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Phone,
  Shield,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useMemo, useState } from 'react';
import { getManagedByLabel, getManagingAgencyName } from '../lib/agency';
import type { HelpSectionId } from '../lib/helpI18n';
import type { LanguageCode, StationSettings } from '../types';

interface SiteFooterProps {
  language: LanguageCode;
  settings?: StationSettings;
  onLanguageChange: (lang: LanguageCode) => void;
  onNavigateHome: () => void;
  onNavigateCheckLive: () => void;
  onNavigateStation: () => void;
  onNavigateFares: () => void;
  onNavigateNews: () => void;
  onNavigateCities: () => void;
  onOpenHelpSection: (section: HelpSectionId) => void;
}

type GroupKey = 'quick' | 'services' | 'contact';
type PolicyKey = 'privacy' | 'terms' | null;

function safeHttpsUrl(raw?: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface FooterCopy {
  brandName: string;
  slogan: string;
  description: string;
  quickLinksTitle: string;
  home: string;
  checkLive: string;
  station: string;
  news: string;
  officialFares: string;
  servicesTitle: string;
  bookTicket: string;
  oromiaCities: string;
  visitOromia: string;
  reportProblem: string;
  faq: string;
  contactTitle: string;
  addressLabel: string;
  phoneLabel: string;
  emailLabel: string;
  hoursLabel: string;
  viewOnMap: string;
  socialLabel: string;
  noContactNote: string;
  rights: (year: number) => string;
  privacyPolicy: string;
  termsOfUse: string;
  backToTop: string;
  languageLabel: string;
  closeLabel: string;
  privacyTitle: string;
  privacyBody: string[];
  termsTitle: string;
  termsBody: string[];
  externalNote: string;
}

const COPY_BASE: Record<'en' | 'om' | 'am', FooterCopy> = {
  en: {
    brandName: 'ADAMA Smart Station',
    slogan: 'Your Station. Your Journey. Your Safety.',
    description:
      'Official digital transport portal for Adama regional bus station — live gate departures, verified ETB tariffs, digital QR tickets, and Oromia city guides.',
    quickLinksTitle: 'Quick Links',
    home: 'Home',
    checkLive: 'Check Live Departures',
    station: 'Station',
    news: 'News',
    officialFares: 'Official Fares',
    servicesTitle: 'Passenger Services',
    bookTicket: 'Book a Ticket',
    oromiaCities: 'Oromia Cities',
    visitOromia: 'Visit Oromia',
    reportProblem: 'Report a Problem',
    faq: 'FAQ',
    contactTitle: 'Contact',
    addressLabel: 'Station address',
    phoneLabel: 'Phone',
    emailLabel: 'Email',
    hoursLabel: 'Opening hours',
    viewOnMap: 'View station on map',
    socialLabel: 'Social media',
    noContactNote: 'Contact details can be updated by Adama City Transport Agency.',
    rights: (year) => `© ${year} ADAMA Smart Station · Adama City Transport Agency. All rights reserved.`,
    privacyPolicy: 'Privacy Policy',
    termsOfUse: 'Terms of Use',
    backToTop: 'Back to top',
    languageLabel: 'Language',
    closeLabel: 'Close',
    privacyTitle: 'Privacy Policy',
    privacyBody: [
      'Passenger sign-in stores only your basic name and email needed to manage tickets and reservations. Passwords for social sign-in providers are never requested or stored.',
      'Uploaded payment receipts are kept strictly private for authorized station staff to verify bookings and issue QR tickets.',
      'Station assistant chat conversations are not saved after your session ends.',
      'Language preference is stored only in your own browser and resets to English when you sign out.',
    ],
    termsTitle: 'Terms of Use',
    termsBody: [
      'Official fares published on this portal follow approved regional tariffs. Confirm live departure times and assigned gates before traveling to the terminal.',
      'Seat holds reserve seats temporarily while payment proof is submitted and reviewed by station staff. Confirmed digital QR tickets are valid for a single boarding scan.',
      'Do not share your QR ticket code publicly. Report fare violations, safety concerns, or service issues through the official Help & Rules desk.',
    ],
    externalNote: '(opens in a new tab)',
  },
  om: {
    brandName: 'Buufata Ismaartii Adaamaa',
    slogan: 'Buufata Kee. Imala Kee. Nageenya Kee.',
    description:
      'Fuula geejjiba dijitaalaa buufata Adaamaa — bobbaatii kallattii, taarifa seeraa ETB, tikkeettii QR fi qajeelfama magaalota Oromiyaa.',
    quickLinksTitle: 'Geessituu Saffisaa',
    home: 'Fuula Duraa',
    checkLive: 'Bobbaatii Kallattii',
    station: 'Buufata',
    news: 'Oduu',
    officialFares: 'Gatii Seeraa',
    servicesTitle: 'Tajaajila Imaltootaa',
    bookTicket: 'Tikkeettii Qabadhu',
    oromiaCities: 'Magaalota Oromiyaa',
    visitOromia: 'Oromiyaa Daawwadhu',
    reportProblem: 'Rakkoo Gabaasi',
    faq: 'Gaaffilee',
    contactTitle: 'Nu Qunnamaa',
    addressLabel: 'Teessoo buufataa',
    phoneLabel: 'Bilbila',
    emailLabel: 'Imeelii',
    hoursLabel: 'Saʼaatii hojii',
    viewOnMap: 'Kaartaa irratti ilaali',
    socialLabel: 'Miidiyaa hawaasummaa',
    noContactNote: 'Odeeffannoon qunnamtii Ejensii Geejjiba Magaalaa Adaamaatiin haaromfamuu dandaʼa.',
    rights: (year) => `© ${year} ADAMA Smart Station · Ejensii Geejjiba Magaalaa Adaamaa. Mirgi hundi seeraan eegamaa dha.`,
    privacyPolicy: 'Imaammata Dhuunfaa',
    termsOfUse: 'Haala Itti Fayyadamaa',
    backToTop: 'Ol deebiʼi',
    languageLabel: 'Afaan',
    closeLabel: 'Cufi',
    privacyTitle: 'Imaammata Dhuunfaa',
    privacyBody: [
      'Seensi imaltootaa tikkeettii fi qabannaa teessoo bulchuuf maqaa fi imeelii buʼuuraa qofa qabaata. Jecha icciitii Gonkumaa hin gaafannu hin kuusnus.',
      'Ragaan kaffaltii olkaaʼamu hojjettoota hayyama qabaniin qofa mirkaneessuuf icciitiin eegama.',
      'Haasaan gargaaraa buufataa yeroo xumuramu hin kuufamu.',
      'Filannoon afaanii kee biraawzarii kee keessatti qofa kuufama.',
    ],
    termsTitle: 'Haala Itti Fayyadamaa',
    termsBody: [
      'Gatiin seeraa asitti maxxanfame taarifa naannoo raggaʼe hordofa. Osoo gara buufataa hin deemne dura saʼaatii bobbaatii mirkaneessi.',
      'Qabannaan teessoo yeroo murtaaʼeef eegama; tikkeettiin QR mirkanaaʼe al tokko qofa iskaanii taasifama.',
      'Koodii tikkeettii QR kee nama biraaf hin qoodin. Rakkoo gatii ykn nageenyaa karaa fuula Gargaarsaa gabaasi.',
    ],
    externalNote: '(caasaa haaraa keessatti banama)',
  },
  am: {
    brandName: 'አዳማ ስማርት መናኸሪያ',
    slogan: 'መናኸሪያዎ። ጉዞዎ። ደህንነትዎ።',
    description:
      'የአዳማ ክልላዊ አውቶቡስ መናኸሪያ ይፋዊ ዲጂታል መግቢያ — ቀጥታ መነሻዎች፣ ይፋዊ የታሪፍ ዝርዝር፣ የQR ትኬቶች እና የኦሮሚያ ከተሞች መመሪያ።',
    quickLinksTitle: 'ፈጣን አገናኞች',
    home: 'መነሻ',
    checkLive: 'ቀጥታ መነሻዎች',
    station: 'መናኸሪያ',
    news: 'ዜና',
    officialFares: 'ይፋዊ ታሪፍ',
    servicesTitle: 'የተሳፋሪ አገልግሎቶች',
    bookTicket: 'ትኬት ይቁረጡ',
    oromiaCities: 'የኦሮሚያ ከተሞች',
    visitOromia: 'ኦሮሚያን ይጎብኙ',
    reportProblem: 'ችግር ሪፖርት ያድርጉ',
    faq: 'ተደጋጋሚ ጥያቄዎች',
    contactTitle: 'ያግኙን',
    addressLabel: 'የመናኸሪያ አድራሻ',
    phoneLabel: 'ስልክ',
    emailLabel: 'ኢሜይል',
    hoursLabel: 'የሥራ ሰዓት',
    viewOnMap: 'መናኸሪያውን በካርታ ይመልከቱ',
    socialLabel: 'ማህበራዊ ሚዲያ',
    noContactNote: 'የመገናኛ መረጃዎች በአዳማ ከተማ ትራንስፖርት ኤጀንሲ ይዘመናሉ።',
    rights: (year) => `© ${year} ADAMA Smart Station · የአዳማ ከተማ ትራንስፖርት ኤጀንሲ. መብቱ በሕግ የተጠበቀ ነው።`,
    privacyPolicy: 'የግላዊነት ፖሊሲ',
    termsOfUse: 'የአጠቃቀም ደንብ',
    backToTop: 'ወደ ላይ ተመለስ',
    languageLabel: 'ቋንቋ',
    closeLabel: 'ዝጋ',
    privacyTitle: 'የግላዊነት ፖሊሲ',
    privacyBody: [
      'የተሳፋሪ መግቢያ ትኬቶችን እና ቦታ ማስያዝን ለማስተዳደር ስምዎን እና ኢሜይልዎን ብቻ ይጠቀማል። የይለፍ ቃሎች በፍጹም አይጠየቁም።',
      'የተጫኑ የክፍያ ደረሰኞች በተፈቀደላቸው የመናኸሪያው ሠራተኞች ብቻ ለማረጋገጥ በሚስጥር ይጠበቃሉ።',
      'ከረዳት ቻቱ ጋር የሚደረጉ ውይይቶች ከቆይታዎ በኋላ አይቀመጡም።',
      'የቋንቋ ምርጫዎ በመሣሪያዎ ላይ ብቻ ይቀመጣል።',
    ],
    termsTitle: 'የአጠቃቀም ደንብ',
    termsBody: [
      'በዚህ ድረ-ገጽ ላይ የሚታዩ ይፋዊ ታሪፎች የጸደቁ ክልላዊ ታሪፎችን ይከተላሉ። ከመጓዝዎ በፊት የመነሻ ሰዓት እና በር ያረጋግጡ።',
      'የቦታ ማስያዝ ክፍያው እስኪረጋገጥ ድረስ ወንበሮችን ለተወሰነ ጊዜ ይይዛል። የተረጋገጡ የQR ትኬቶች ለአንድ ጊዜ ብቻ ያገለግላሉ።',
      'የQR ትኬትዎን ለሌሎች አያጋሩ። ማንኛውንም የታሪፍ ወይም የደህንነት ችግር በእገዛ ገጹ ሪፖርት ያድርጉ።',
    ],
    externalNote: '(በአዲስ ትር ይከፈታል)',
  },
};

const COPY: Record<LanguageCode, FooterCopy> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

const LANG_OPTIONS: ReadonlyArray<{ code: LanguageCode; label: string; aria: string }> = [
  { code: 'en', label: 'EN', aria: 'English' },
  { code: 'om', label: 'OM', aria: 'Afaan Oromoo' },
  { code: 'am', label: 'አማ', aria: 'አማርኛ' },
];

const TelegramIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
  </svg>
);

const FacebookIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const TikTokIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

const YouTubeIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const SiteFooter: React.FC<SiteFooterProps> = ({
  language,
  settings,
  onLanguageChange,
  onNavigateHome,
  onNavigateCheckLive,
  onNavigateStation,
  onNavigateFares,
  onNavigateNews,
  onNavigateCities,
  onOpenHelpSection,
}) => {
  const copy = COPY[language] || COPY.en;
  const currentYear = new Date().getFullYear();
  const agencyName = getManagingAgencyName(settings, language);
  const managedByText = getManagedByLabel(settings, language);
  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    quick: false,
    services: false,
    contact: false,
  });
  const [policyModal, setPolicyModal] = useState<PolicyKey>(null);

  useEffect(() => {
    if (!policyModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPolicyModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [policyModal]);

  const tourismUrl = useMemo(
    () => safeHttpsUrl(settings?.oromiaTourismUrl),
    [settings?.oromiaTourismUrl]
  );
  const mapUrl = useMemo(
    () => safeHttpsUrl(settings?.stationMapUrl),
    [settings?.stationMapUrl]
  );

  const address = (settings?.stationAddress || '').trim();
  const phone = (settings?.emergencyDeskPhone || '').trim();
  const email = (settings?.contactEmail || '').trim();
  const hours = (settings?.openingHours || '').trim();

  const socialLinks = useMemo(
    () =>
      [
        { key: 'telegram', label: 'Telegram', url: safeHttpsUrl(settings?.telegramUrl), icon: <TelegramIcon /> },
        { key: 'facebook', label: 'Facebook', url: safeHttpsUrl(settings?.facebookUrl), icon: <FacebookIcon /> },
        { key: 'tiktok', label: 'TikTok', url: safeHttpsUrl(settings?.tiktokUrl), icon: <TikTokIcon /> },
        { key: 'youtube', label: 'YouTube', url: safeHttpsUrl(settings?.youtubeUrl), icon: <YouTubeIcon /> },
      ].filter((item): item is { key: string; label: string; url: string; icon: React.ReactElement } =>
        Boolean(item.url)
      ),
    [settings?.telegramUrl, settings?.facebookUrl, settings?.tiktokUrl, settings?.youtubeUrl]
  );

  const hasAnyContact = Boolean(address || phone || email || hours || mapUrl || socialLinks.length > 0);

  const toggleGroup = (key: GroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const linkClass =
    'group min-h-[44px] md:min-h-0 py-2 md:py-1 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-[#22D3EE] transition-colors cursor-pointer text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] rounded-md';

  const groupContent = (key: GroupKey, title: string, content: React.ReactNode) => {
    const isOpen = openGroups[key];
    const panelId = `footer-group-${key}`;
    return (
      <div className="border-b border-white/10 md:border-b-0">
        {/* Mobile Accordion Button */}
        <button
          type="button"
          onClick={() => toggleGroup(key)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="md:hidden w-full min-h-[52px] flex items-center justify-between gap-2 py-3 text-left text-sm font-bold tracking-wide text-white cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded-md"
        >
          <span>{title}</span>
          <ChevronDown
            className={`w-4 h-4 text-[#22D3EE] shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* Desktop Heading */}
        <h3 className="hidden md:block text-xs font-bold uppercase tracking-[0.14em] text-[#22D3EE] mb-4">
          {title}
        </h3>

        {/* Mobile Collapsible Content */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              id={panelId}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden overflow-hidden pb-4"
            >
              {content}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop Always-Visible Content */}
        <div className="hidden md:block">{content}</div>
      </div>
    );
  };

  return (
    <footer
      aria-label={copy.brandName}
      className="relative bg-gradient-to-b from-[#0F2342] via-[#0B1B36] to-[#081325] text-white"
    >
      {/* Thin Electric Blue & Cyan Top Accent Line */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full bg-gradient-to-r from-[#1D6BFF] via-[#22D3EE] to-[#1D6BFF]"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-8">
        {/* 4-Column Desktop Grid / Single-Column Mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 md:gap-10 lg:gap-10">
          {/* Column 1: Brand */}
          <div className="space-y-4 pb-6 md:pb-0 border-b border-white/10 md:border-b-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-3 text-left group cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] rounded-xl"
            >
              {settings?.stationLogoDataUrl ? (
                <img
                  src={settings.stationLogoDataUrl}
                  alt={`${copy.brandName} logo`}
                  loading="lazy"
                  decoding="async"
                  className="w-11 h-11 rounded-full object-contain bg-white/10 border border-[#22D3EE]/40 p-0.5 shrink-0"
                />
              ) : (
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-gradient-to-br from-[#22D3EE] to-[#1D6BFF] text-[#0A1628] shadow-lg shadow-[#1D6BFF]/25 shrink-0">
                  <BusFront className="w-5 h-5" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold tracking-tight text-white group-hover:text-[#22D3EE] transition-colors">
                  ADAMA Smart Station
                </span>
                {language !== 'en' && (
                  <span className="block text-[11px] font-medium text-[#22D3EE]/90">
                    {copy.brandName}
                  </span>
                )}
              </div>
            </button>

            <p className="text-sm font-semibold text-[#22D3EE] border-l-2 border-[#1D6BFF] pl-3">
              {copy.slogan}
            </p>
            <p className="text-sm leading-relaxed text-slate-300 max-w-xs">
              {copy.description}
            </p>
            <p className="text-xs font-semibold text-slate-200 max-w-xs">
              {managedByText}
            </p>
          </div>

          {/* Column 2: Quick Links */}
          {groupContent(
            'quick',
            copy.quickLinksTitle,
            <ul className="flex flex-col space-y-1 md:space-y-2">
              <li>
                <button type="button" onClick={onNavigateHome} className={linkClass}>
                  <span>{copy.home}</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onNavigateCheckLive} className={linkClass}>
                  <span>{copy.checkLive}</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onNavigateStation} className={linkClass}>
                  <span>{copy.station}</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onNavigateNews} className={linkClass}>
                  <span>{copy.news}</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onNavigateFares} className={linkClass}>
                  <span>{copy.officialFares}</span>
                </button>
              </li>
            </ul>
          )}

          {/* Column 3: Passenger Services */}
          {groupContent(
            'services',
            copy.servicesTitle,
            <ul className="flex flex-col space-y-1 md:space-y-2">
              <li>
                <button type="button" onClick={onNavigateCheckLive} className={linkClass}>
                  <span>{copy.bookTicket}</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onNavigateCities} className={linkClass}>
                  <span>{copy.oromiaCities}</span>
                </button>
              </li>
              {tourismUrl && (
                <li>
                  <a
                    href={tourismUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} text-[#67E8F9] hover:text-white`}
                  >
                    <span>{copy.visitOromia}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="sr-only">{copy.externalNote}</span>
                  </a>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => onOpenHelpSection('rights_rules')}
                  className={linkClass}
                >
                  <span>{copy.reportProblem}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenHelpSection('tips_faqs')}
                  className={linkClass}
                >
                  <span>{copy.faq}</span>
                </button>
              </li>
            </ul>
          )}

          {/* Column 4: Contact (strictly from Admin Dashboard Settings) */}
          {groupContent(
            'contact',
            copy.contactTitle,
            <div className="space-y-3 text-sm text-slate-300">
              {hasAnyContact ? (
                <>
                  {address && (
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#22D3EE] shrink-0 mt-1" aria-hidden="true" />
                      <span className="leading-snug break-words" aria-label={`${copy.addressLabel}: ${address}`}>
                        {address}
                      </span>
                    </div>
                  )}

                  {phone && (
                    <div className="flex items-center gap-2.5">
                      <Phone className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
                      <a
                        href={`tel:${phone.replace(/\s+/g, '')}`}
                        aria-label={`${copy.phoneLabel}: ${phone}`}
                        className="font-mono text-white hover:text-[#22D3EE] transition-colors py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded"
                      >
                        {phone}
                      </a>
                    </div>
                  )}

                  {email && (
                    <div className="flex items-center gap-2.5">
                      <Mail className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
                      <a
                        href={`mailto:${email}`}
                        aria-label={`${copy.emailLabel}: ${email}`}
                        className="text-slate-200 hover:text-[#22D3EE] transition-colors break-all py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded"
                      >
                        {email}
                      </a>
                    </div>
                  )}

                  {hours && (
                    <div className="flex items-start gap-2.5">
                      <Clock className="w-4 h-4 text-[#22D3EE] shrink-0 mt-1" aria-hidden="true" />
                      <span className="leading-snug" aria-label={`${copy.hoursLabel}: ${hours}`}>
                        {hours}
                      </span>
                    </div>
                  )}

                  {mapUrl && (
                    <div className="pt-1">
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#22D3EE]/35 bg-white/5 hover:bg-[#1D6BFF] hover:border-[#1D6BFF] px-3.5 py-2 text-xs font-semibold text-[#22D3EE] hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.viewOnMap}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="sr-only">{copy.externalNote}</span>
                      </a>
                    </div>
                  )}

                  {socialLinks.length > 0 && (
                    <div className="pt-2">
                      <span className="sr-only">{copy.socialLabel}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {socialLinks.map((social) => (
                          <a
                            key={social.key}
                            href={social.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${social.label} ${copy.externalNote}`}
                            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-[#1D6BFF] border border-white/15 hover:border-[#22D3EE] text-slate-200 hover:text-white inline-flex items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                          >
                            {social.icon}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">{copy.noContactNote}</p>
              )}
            </div>
          )}
        </div>

        {/* Bottom Legal, Language & Back-to-Top Bar */}
        <div className="mt-8 md:mt-12 pt-6 border-t border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-5 gap-y-2 text-xs text-slate-300">
            <span>© {currentYear} ADAMA Smart Station · {agencyName}.</span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button
                type="button"
                onClick={() => setPolicyModal('privacy')}
                className="min-h-[40px] sm:min-h-0 py-1 inline-flex items-center gap-1 text-slate-300 hover:text-[#22D3EE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded"
              >
                <span>{copy.privacyPolicy}</span>
              </button>
              <span className="text-white/25" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setPolicyModal('terms')}
                className="min-h-[40px] sm:min-h-0 py-1 inline-flex items-center gap-1 text-slate-300 hover:text-[#22D3EE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded"
              >
                <span>{copy.termsOfUse}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-start lg:justify-end gap-3">
            {/* Language Switcher */}
            <div
              role="group"
              aria-label={copy.languageLabel}
              className="inline-flex items-center gap-1 rounded-xl bg-white/5 border border-white/15 p-1"
            >
              <Globe className="w-3.5 h-3.5 text-[#22D3EE] ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
              {LANG_OPTIONS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    aria-label={opt.aria}
                    aria-pressed={active}
                    onClick={() => onLanguageChange(opt.code)}
                    className={`min-h-[36px] min-w-[40px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                      active
                        ? 'bg-[#22D3EE] text-[#0A1628]'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Back to Top Button */}
            <button
              type="button"
              onClick={scrollToTop}
              className="min-h-[44px] px-4 rounded-xl border border-[#22D3EE]/40 bg-white/5 hover:bg-[#1D6BFF] hover:border-[#1D6BFF] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
            >
              <ArrowUp className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
              <span>{copy.backToTop}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Privacy Policy & Terms of Use Accessible Modal */}
      <AnimatePresence>
        {policyModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-policy-title"
            onClick={() => setPolicyModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-[#0F2342] border border-[#22D3EE]/35 shadow-2xl text-white overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <Shield className="w-5 h-5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                  <h2 id="footer-policy-title" className="font-display text-lg font-bold">
                    {policyModal === 'privacy' ? copy.privacyTitle : copy.termsTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  aria-label={copy.closeLabel}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="px-5 py-5 space-y-3 text-sm leading-relaxed text-slate-200 max-h-[65vh] overflow-y-auto">
                {(policyModal === 'privacy' ? copy.privacyBody : copy.termsBody).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
              <div className="px-5 py-3.5 border-t border-white/10 flex justify-end">
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] text-sm font-bold text-[#0A1628] cursor-pointer"
                >
                  {copy.closeLabel}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </footer>
  );
};
