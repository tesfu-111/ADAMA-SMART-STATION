import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bus,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Minus,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Ticket as TicketIcon,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiRequest,
  formatDateTimeEAT,
  formatTimeEAT,
  type BookingAvailabilityResponse,
  type BookingMinibusOption,
  type QueueEntry,
} from '../lib/api';
import type {
  LanguageCode,
  PaymentAccountSettings,
  PaymentProvider,
  SeatHold,
  Ticket,
  TicketPayment,
  UserAccount,
} from '../types';

interface PassengerBookingFlowProps {
  language: LanguageCode;
  user: UserAccount | null;
  token: string | null;
  initialDestination?: string;
  preselectedScheduleId?: string;
  compact?: boolean;
  onBackToMinibuses?: () => void;
  onTicketConfirmed?: (ticket: Ticket) => void;
  onRefreshPublic?: () => void;
}

type BookingStep =
  | 'destination'
  | 'minibus'
  | 'seats'
  | 'passenger'
  | 'review'
  | 'payment'
  | 'ticket';

interface CopyStrings {
  badge: string;
  title: string;
  subtitle: string;
  stepLabels: Record<BookingStep, string>;
  searchPlaceholder: string;
  noDestinations: string;
  minibusesAvailable: string;
  fromFare: string;
  freeSeats: string;
  km: string;
  chooseMinibus: string;
  plateNumber: string;
  officialFare: string;
  distance: string;
  status: string;
  gate: string;
  selectBtn: string;
  soldOut: string;
  held: string;
  reserved: string;
  available: string;
  selected: string;
  seatsTitle: string;
  seatsHelp: string;
  howManySeats: string;
  tapSeats: string;
  continueBtn: string;
  backBtn: string;
  passengerTitle: string;
  passengerHelp: string;
  fullName: string;
  fullNamePlaceholder: string;
  phoneNumber: string;
  phonePlaceholder: string;
  noPinNotice: string;
  reviewTitle: string;
  reviewHelp: string;
  serverPriceNote: string;
  holdSeatsBtn: string;
  subtotal: string;
  totalPrice: string;
  seatsLabel: string;
  holdTimerLabel: string;
  holdExpiredTitle: string;
  holdExpiredMsg: string;
  restartBtn: string;
  paymentTitle: string;
  paymentHelp: string;
  testModeBadge: string;
  payWith: string;
  confirmTestPayment: string;
  simulateFailure: string;
  paymentFailedTitle: string;
  retryPaymentBtn: string;
  ticketReadyTitle: string;
  ticketReadyMsg: string;
  ticketNumber: string;
  departureTime: string;
  amountPaid: string;
  paymentRef: string;
  providerLabel: string;
  queueNumber: string;
  downloadTicket: string;
  printTicket: string;
  scanOnceNote: string;
  bookAnother: string;
  refreshBtn: string;
  ticketingDisabled: string;
  nameRequired: string;
  phoneRequired: string;
  minOneSeat: string;
  releaseHold: string;
  processing: string;
  bookBtn: string;
  bookingNumber: string;
  copyBtn: string;
  copiedBtn: string;
  payInstructions: string;
  accountName: string;
  accountNumber: string;
  exactAmount: string;
  uploadReceiptTitle: string;
  uploadReceiptHelp: string;
  refNumberLabel: string;
  refNumberPlaceholder: string;
  submitReceiptBtn: string;
  waitingTitle: string;
  waitingMsg: string;
  rejectedTitle: string;
  reuploadHelp: string;
  confirmedTitle: string;
  confirmedMsg: string;
  expiredTitle: string;
  demoAccountsBadge: string;
  manualTabLabel: string;
  demoInstantBtn: string;
}

const COPY_BASE: Record<'en' | 'om' | 'am', CopyStrings> = {
  en: {
    badge: 'ADAMA SMART STATION · DIGITAL BOOKING',
    title: 'Book Your Seat & Pay Safely',
    subtitle: 'Official station fares, 30-minute seat hold, Telebirr/CBE receipt check, and QR ticket.',
    stepLabels: {
      destination: 'Destination',
      minibus: 'Minibus',
      seats: 'Seats',
      passenger: 'Details',
      review: 'Review',
      payment: 'Pay',
      ticket: 'QR Ticket',
    },
    searchPlaceholder: 'Search city (e.g. Addis Ababa, Hawassa, Bishoftu)...',
    noDestinations: 'No departures match your search.',
    minibusesAvailable: 'minibus(es)',
    fromFare: 'From',
    freeSeats: 'free seats',
    km: 'km',
    chooseMinibus: 'Available Minibuses',
    plateNumber: 'Plate',
    officialFare: 'Official Fare',
    distance: 'Distance',
    status: 'Status',
    gate: 'Gate',
    selectBtn: 'Select',
    soldOut: 'Full',
    held: 'Held',
    reserved: 'Taken',
    available: 'Free',
    selected: 'Selected',
    seatsTitle: 'Choose Your Seats',
    seatsHelp: 'Seats are held for 30 minutes once you tap Book.',
    howManySeats: 'Number of seats',
    tapSeats: 'Tap seats below or use + / - (max 8 seats per ticket)',
    continueBtn: 'Continue',
    backBtn: 'Back',
    passengerTitle: 'Passenger Information',
    passengerHelp: 'Enter your name and phone number for the digital ticket.',
    fullName: 'Full Name',
    fullNamePlaceholder: 'e.g. Abebe Bikila',
    phoneNumber: 'Phone Number',
    phonePlaceholder: 'e.g. 0911223344',
    noPinNotice: 'Security promise: We never ask for or store your PIN, password, or card details.',
    reviewTitle: 'Review Total Price',
    reviewHelp: 'Confirm your trip details before locking your seats for 30 minutes.',
    serverPriceNote: 'Calculated by the station server from the official ETB tariff.',
    holdSeatsBtn: 'Book & Hold Seats (30 Min)',
    subtotal: 'Official Fare × Seats',
    totalPrice: 'Total to Pay',
    seatsLabel: 'Seats',
    holdTimerLabel: 'Seats held for',
    holdExpiredTitle: 'Booking expired',
    holdExpiredMsg: 'Your 30-minute hold ended without payment and the seats were released.',
    restartBtn: 'Start New Booking',
    paymentTitle: 'Pay via Telebirr or CBE',
    paymentHelp: 'Transfer the exact amount in your Telebirr or CBE app, then upload your receipt.',
    testModeBadge: 'DEMO ACCOUNTS · EDITABLE IN ADMIN',
    payWith: 'Pay with',
    confirmTestPayment: 'Confirm Payment (Demo)',
    simulateFailure: 'Test Failed Payment',
    paymentFailedTitle: 'Payment Failed',
    retryPaymentBtn: 'Try Payment Again',
    ticketReadyTitle: 'Payment confirmed',
    ticketReadyMsg: 'Your QR ticket is ready. Show it at boarding or download it below.',
    ticketNumber: 'Ticket No.',
    departureTime: 'Departure',
    amountPaid: 'Paid',
    paymentRef: 'Payment Ref',
    providerLabel: 'Provider',
    queueNumber: 'Queue No.',
    downloadTicket: 'Download Ticket (PNG)',
    printTicket: 'Print / Save PDF',
    scanOnceNote: 'This QR ticket is scanned ONCE at boarding. Used, cancelled, or altered tickets are rejected.',
    bookAnother: 'Book Another Ticket',
    refreshBtn: 'Refresh',
    ticketingDisabled: 'Online ticketing is temporarily paused by Adama City Transport Agency.',
    nameRequired: 'Please enter your full name (at least 2 characters).',
    phoneRequired: 'Please enter a valid Ethiopian phone number (9–15 digits).',
    minOneSeat: 'Please select at least 1 free seat.',
    releaseHold: 'Release Hold',
    processing: 'Processing...',
    bookBtn: 'Book',
    bookingNumber: 'Booking No.',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    payInstructions: 'Pay in your Telebirr or CBE app using these official station details:',
    accountName: 'Account Name',
    accountNumber: 'Account / Phone Number',
    exactAmount: 'Exact Amount (ETB)',
    uploadReceiptTitle: 'Upload Payment Receipt',
    uploadReceiptHelp: 'Upload a screenshot or photo of your receipt (JPG, PNG, or PDF, up to 5 MB).',
    refNumberLabel: 'Transaction Reference Number',
    refNumberPlaceholder: 'e.g. TXN12345678 or FT26001ABCD',
    submitReceiptBtn: 'Submit Receipt for Confirmation',
    waitingTitle: 'Waiting for confirmation',
    waitingMsg: 'Your receipt has been submitted. Your seats stay held while station staff verify your payment. This page updates automatically.',
    rejectedTitle: 'Receipt rejected',
    reuploadHelp: 'Please check the reason above and upload a clear, valid payment receipt below.',
    confirmedTitle: 'Payment confirmed',
    confirmedMsg: 'Your ticket has been sent by notification, email, or SMS (demo mode).',
    expiredTitle: 'Booking expired',
    demoAccountsBadge: 'DEMO PAYMENT ACCOUNTS',
    manualTabLabel: 'Manual Receipt Upload',
    demoInstantBtn: 'Quick Demo Approve',
  },
  om: {
    badge: 'BUUFATA ADAAMAA ISMAART · TIKKEETTII DIJITAALAA',
    title: 'Teessoo Qabadhu, Nageenyaan Kaffali',
    subtitle: 'Gatii seeraa buufataa, teessoo daqiiqaa 30 qabachuu, Telebirr/CBE fi tikkeettii QR.',
    stepLabels: {
      destination: 'Imala',
      minibus: 'Minibaasii',
      seats: 'Teessoo',
      passenger: 'Odeeffannoo',
      review: 'Irra Deebi\'i',
      payment: 'Kaffaltii',
      ticket: 'Tikkeettii QR',
    },
    searchPlaceholder: 'Magaalaa barbaadi (fkn. Finfinnee, Hawaasaa, Bishooftuu)...',
    noDestinations: 'Imalli barbaadame hin argamne.',
    minibusesAvailable: 'minibaasii',
    fromFare: 'Jalqaba',
    freeSeats: 'teessoo duwwaa',
    km: 'km',
    chooseMinibus: 'Minibaasota Jiran',
    plateNumber: 'Gabatee',
    officialFare: 'Gatii Seeraa',
    distance: 'Fageenya',
    status: 'Haala',
    gate: 'Karra',
    selectBtn: 'Filadhu',
    soldOut: 'Guutuu',
    held: 'Qabameera',
    reserved: 'Fudhatameera',
    available: 'Duwwaa',
    selected: 'Filatame',
    seatsTitle: 'Teessoo Keessan Filadhaa',
    seatsHelp: 'Yeroo Book cuqaastan teessoon daqiiqaa 30 qabamanii turu.',
    howManySeats: 'Baay\'ina teessoo',
    tapSeats: 'Teessoo tuqaa ykn + / - fayyadamaa (hanga 8)',
    continueBtn: 'Itti Fufi',
    backBtn: 'Duubatti',
    passengerTitle: 'Odeeffannoo Imalaa',
    passengerHelp: 'Maqaa fi lakkoofsa bilbilaa keessan galchaa.',
    fullName: 'Maqaa Guutuu',
    fullNamePlaceholder: 'fkn. Ababee Biqilaa',
    phoneNumber: 'Lakkoofsa Bilbilaa',
    phonePlaceholder: 'fkn. 0911223344',
    noPinNotice: 'Nageenya: PIN, jecha icciitii ykn odeeffannoo kaardii gonkumaa hin gaafannu hin kuusnus.',
    reviewTitle: 'Gatii Waliigalaa Mirkaneessi',
    reviewHelp: 'Teessoo daqiiqaa 30 qabachuu dura odeeffannoo imalaa mirkaneeffadhaa.',
    serverPriceNote: 'Gatiin sarvarii buufataan taarifaa seeraa ETB irraa shallagama.',
    holdSeatsBtn: 'Book & Teessoo Qabadhu (Daq. 30)',
    subtotal: 'Gatii Seeraa × Teessoo',
    totalPrice: 'Waliigala Kaffalamu',
    seatsLabel: 'Teessoo',
    holdTimerLabel: 'Teessoon qabamee kan turu',
    holdExpiredTitle: 'Booking expired',
    holdExpiredMsg: 'Daqiiqaan 30 waan darbeef teessoon gad-dhiifamaniiru.',
    restartBtn: 'Jalqabarraa Eegali',
    paymentTitle: 'Telebirr ykn CBE\'n Kaffali',
    paymentHelp: 'Appii Telebirr ykn CBE keessaniin kaffaltii ergiitii nagahee fe\'aa.',
    testModeBadge: 'HERREGA YAALII',
    payWith: 'Kaffali:',
    confirmTestPayment: 'Kaffaltii Mirkaneessi (Yaalii)',
    simulateFailure: 'Kaffaltii Kufe Yaali',
    paymentFailedTitle: 'Kaffaltiin Hin Milkoofne',
    retryPaymentBtn: 'Irra Deebi\'ii Yaali',
    ticketReadyTitle: 'Payment confirmed',
    ticketReadyMsg: 'Tikkeettiin QR keessan qophaa\'eera. Yeroo yaabbattan agarsiisaa ykn buufadhaa.',
    ticketNumber: 'Lakk. Tikkeettii',
    departureTime: 'Yeroo Ka\'umsaa',
    amountPaid: 'Kaffalame',
    paymentRef: 'Lakk. Kaffaltii',
    providerLabel: 'Dhaabbata',
    queueNumber: 'Tartiiba',
    downloadTicket: 'Tikkeettii Buufadhu (PNG)',
    printTicket: 'Maxxansi / PDF',
    scanOnceNote: 'Tikkeettiin QR kun yeroo yaabbattan AL-TOKKO qofa skaan ta\'a.',
    bookAnother: 'Tikkeettii Biraa Qabadhu',
    refreshBtn: 'Haaromsi',
    ticketingDisabled: 'Tikkeettiin dijitaalaa yeroodhaaf dhaabbateera.',
    nameRequired: 'Maaloo maqaa guutuu galchaa.',
    phoneRequired: 'Maaloo lakkoofsa bilbilaa sirrii galchaa.',
    minOneSeat: 'Maaloo yoo xiqqaate teessoo 1 filadhaa.',
    releaseHold: 'Gad-dhiisi',
    processing: 'Hojjechaa jira...',
    bookBtn: 'Book',
    bookingNumber: 'Lakk. Qabannaa',
    copyBtn: 'Garagalchi',
    copiedBtn: 'Garagalfame',
    payInstructions: 'Appii Telebirr ykn CBE keessaniin herrega buufataa armaan gadiitti ergaa:',
    accountName: 'Maqaa Herregaa',
    accountNumber: 'Lakkoofsa Herregaa / Bilbilaa',
    exactAmount: 'Hanga Sirrii (ETB)',
    uploadReceiptTitle: 'Nagahee Kaffaltii Fe\'i',
    uploadReceiptHelp: 'Suuraa ykn PDF nagahee keessanii fe\'aa (hanga 5 MB).',
    refNumberLabel: 'Lakkoofsa Wabii Kaffaltii (Ref)',
    refNumberPlaceholder: 'fkn. TXN12345678',
    submitReceiptBtn: 'Nagahee Ergi',
    waitingTitle: 'Waiting for confirmation',
    waitingMsg: 'Nagaheen keessan ergameera. Hojjetaan buufataa mirkaneessutti teessoon keessan qabamanii turu.',
    rejectedTitle: 'Receipt rejected',
    reuploadHelp: 'Sababa armaan olii ilaalaatii nagahee sirrii irra deebi\'aa fe\'aa.',
    confirmedTitle: 'Payment confirmed',
    confirmedMsg: 'Tikkeettiin beeksisa, imeelii ykn SMS (moodii yaalii) dhaan ergameera.',
    expiredTitle: 'Booking expired',
    demoAccountsBadge: 'HERREGA YAALII',
    manualTabLabel: 'Nagahee Fe\'uu',
    demoInstantBtn: 'Mirkaneessa Yaalii',
  },
  am: {
    badge: 'አዳማ ስማርት መናኸሪያ · ዲጂታል ቦታ ማስያዣ',
    title: 'ወንበር ይያዙ፣ በደህንነት ይክፈሉ',
    subtitle: 'ህጋዊ ታሪፍ፣ የ30 ደቂቃ ወንበር ማቆያ፣ ቴሌብር/CBE ደረሰኝ ማረጋገጫ እና QR ቲኬት።',
    stepLabels: {
      destination: 'መዳረሻ',
      minibus: 'ሚኒባስ',
      seats: 'ወንበር',
      passenger: 'መረጃ',
      review: 'ክለሳ',
      payment: 'ክፍያ',
      ticket: 'QR ቲኬት',
    },
    searchPlaceholder: 'ከተማ ይፈልጉ (ለምሳሌ አዲስ አበባ፣ ሀዋሳ፣ ቢሾፍቱ)...',
    noDestinations: 'ከፍለጋዎ ጋር የሚዛመድ ጉዞ የለም።',
    minibusesAvailable: 'ሚኒባስ',
    fromFare: 'ከ',
    freeSeats: 'ክፍት ወንበሮች',
    km: 'ኪ.ሜ',
    chooseMinibus: 'ያሉ ሚኒባሶች',
    plateNumber: 'ታርጋ',
    officialFare: 'ህጋዊ ታሪፍ',
    distance: 'ርቀት',
    status: 'ሁኔታ',
    gate: 'በር',
    selectBtn: 'ምረጥ',
    soldOut: 'ሞልቷል',
    held: 'ተይዟል',
    reserved: 'ተወስዷል',
    available: 'ክፍት',
    selected: 'ተመርጧል',
    seatsTitle: 'ወንበርዎን ይምረጡ',
    seatsHelp: 'Book ሲጫኑ ወንበሮችዎ ለ30 ደቂቃ ይቆዩልዎታል።',
    howManySeats: 'የወንበር ብዛት',
    tapSeats: 'ወንበሮችን ይንኩ ወይም + / - ይጠቀሙ (እስከ 8 ወንበሮች)',
    continueBtn: 'ቀጥል',
    backBtn: 'ተመለስ',
    passengerTitle: 'የተጓዥ መረጃ',
    passengerHelp: 'ለዲጂታል ቲኬቱ ስምዎን እና ስልክ ቁጥርዎን ያስገቡ።',
    fullName: 'ሙሉ ስም',
    fullNamePlaceholder: 'ለምሳሌ አበበ ቢቂላ',
    phoneNumber: 'ስልክ ቁጥር',
    phonePlaceholder: 'ለምሳሌ 0911223344',
    noPinNotice: 'ደህንነት፡ ፒን (PIN)፣ የይለፍ ቃል ወይም የካርድ መረጃ በፍጹም አንጠይቅም።',
    reviewTitle: 'ጠቅላላ ዋጋ ያረጋግጡ',
    reviewHelp: 'ወንበሮቹን ለ30 ደቂቃ ከመያዝዎ በፊት የጉዞ መረጃዎን ያረጋግጡ።',
    serverPriceNote: 'ዋጋው በመናኸሪያው ሰርቨር ከህጋዊው ETB ታሪፍ ይሰላል።',
    holdSeatsBtn: 'ወንበር ያዝ (30 ደቂቃ)',
    subtotal: 'ህጋዊ ታሪፍ × ወንበሮች',
    totalPrice: 'ጠቅላላ የሚከፈል',
    seatsLabel: 'ወንበሮች',
    holdTimerLabel: 'ወንበሮች የተያዙት ለ',
    holdExpiredTitle: 'Booking expired',
    holdExpiredMsg: 'የ30 ደቂቃ ጊዜው ስላለቀ ወንበሮቹ ተለቀዋል።',
    restartBtn: 'አዲስ ምዝገባ ጀምር',
    paymentTitle: 'በቴሌብር ወይም CBE ይክፈሉ',
    paymentHelp: 'በቴሌብር ወይም CBE መተግበሪያዎ ትክክለኛውን መጠን ከፍለው ደረሰኝዎን ይላኩ።',
    testModeBadge: 'የሙከራ ሂሳቦች',
    payWith: 'ክፈል በ',
    confirmTestPayment: 'ክፍያ አረጋግጥ (ሙከራ)',
    simulateFailure: 'ያልተሳካ ክፍያ ሞክር',
    paymentFailedTitle: 'ክፍያ አልተሳካም',
    retryPaymentBtn: 'እንደገና ይሞክሩ',
    ticketReadyTitle: 'Payment confirmed',
    ticketReadyMsg: 'የQR ቲኬትዎ ዝግጁ ነው። ሲሳፈሩ ያሳዩ ወይም ያውርዱት።',
    ticketNumber: 'የቲኬት ቁ.',
    departureTime: 'መነሻ ሰዓት',
    amountPaid: 'የተከፈለ',
    paymentRef: 'የክፍያ ማጣቀሻ',
    providerLabel: 'አቅራቢ',
    queueNumber: 'ተራ ቁ.',
    downloadTicket: 'ቲኬት አውርድ (PNG)',
    printTicket: 'አትም / PDF',
    scanOnceNote: 'ይህ QR ቲኬት ሲሳፈሩ አንድ ጊዜ ብቻ ይቃኛል።',
    bookAnother: 'ሌላ ቲኬት ይያዙ',
    refreshBtn: 'አድስ',
    ticketingDisabled: 'የኦንላይን ቲኬት አገልግሎት ለጊዜው ተቋርጧል።',
    nameRequired: 'እባክዎ ሙሉ ስምዎን ያስገቡ።',
    phoneRequired: 'እባክዎ ትክክለኛ ስልክ ቁጥር ያስገቡ።',
    minOneSeat: 'እባክዎ ቢያንስ 1 ክፍት ወንበር ይምረጡ።',
    releaseHold: 'ማቆያ ልቀቅ',
    processing: 'በሂደት ላይ...',
    bookBtn: 'Book',
    bookingNumber: 'የቦታ ማስያዣ ቁ.',
    copyBtn: 'ቅዳ',
    copiedBtn: 'ተቀድቷል',
    payInstructions: 'በቴሌብር ወይም CBE መተግበሪያዎ ወደ ሚከተሉት ህጋዊ የመናኸሪያ ሂሳቦች ይክፈሉ:',
    accountName: 'የሂሳብ ስም',
    accountNumber: 'የሂሳብ / ስልክ ቁጥር',
    exactAmount: 'ትክክለኛ መጠን (ETB)',
    uploadReceiptTitle: 'የክፍያ ደረሰኝ ይላኩ',
    uploadReceiptHelp: 'የደረሰኝዎን ፎቶ ወይም PDF ይጫኑ (እስከ 5 MB)።',
    refNumberLabel: 'የግብይት ማጣቀሻ ቁጥር (Reference)',
    refNumberPlaceholder: 'ለምሳሌ TXN12345678',
    submitReceiptBtn: 'ደረሰኝ ለማረጋገጫ ላክ',
    waitingTitle: 'Waiting for confirmation',
    waitingMsg: 'ደረሰኝዎ ደርሶናል። ሰራተኛው እስኪያረጋግጥ ወንበሮችዎ ተይዘው ይቆያሉ።',
    rejectedTitle: 'Receipt rejected',
    reuploadHelp: 'ምክንያቱን አይተው ትክክለኛ ደረሰኝ እንደገና ይጫኑ።',
    confirmedTitle: 'Payment confirmed',
    confirmedMsg: 'ቲኬቱ በማሳወቂያ፣ ኢሜይል ወይም SMS (ሙከራ) ተልኳል።',
    expiredTitle: 'Booking expired',
    demoAccountsBadge: 'የሙከራ ሂሳቦች',
    manualTabLabel: 'ደረሰኝ መላኪያ',
    demoInstantBtn: 'ፈጣን ሙከራ ማረጋገጫ',
  },
};

const COPY: Record<LanguageCode, CopyStrings> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

const STEP_ORDER: BookingStep[] = [
  'destination',
  'minibus',
  'seats',
  'passenger',
  'review',
  'payment',
  'ticket',
];

const PROVIDER_META: Record<PaymentProvider, { label: string; tag: string; accent: string }> = {
  telebirr: { label: 'Telebirr', tag: 'Mobile Money', accent: 'from-[#06B6D4] to-[#1D6FEB]' },
  cbe_birr: { label: 'CBE Birr', tag: 'Bank Wallet', accent: 'from-[#1D6FEB] to-[#0B3B8C]' },
  chapa: { label: 'Chapa', tag: 'Cards & Wallets', accent: 'from-[#22D3EE] to-[#0284C7]' },
};

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PassengerBookingFlow: React.FC<PassengerBookingFlowProps> = ({
  language,
  user,
  token,
  initialDestination = '',
  preselectedScheduleId,
  compact = false,
  onBackToMinibuses,
  onTicketConfirmed,
  onRefreshPublic,
}) => {
  const c = COPY[language] || COPY.en;
  const [step, setStep] = useState<BookingStep>(preselectedScheduleId ? 'seats' : 'destination');
  const [availability, setAvailability] = useState<BookingAvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [destSearch, setDestSearch] = useState(initialDestination);
  const [selectedDest, setSelectedDest] = useState<string>(initialDestination);
  const [selectedBus, setSelectedBus] = useState<BookingMinibusOption | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);

  const [passengerName, setPassengerName] = useState(user?.fullName || '');
  const [passengerPhone, setPassengerPhone] = useState(user?.phone || '');

  const [hold, setHold] = useState<SeatHold | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [provider, setProvider] = useState<PaymentProvider>('telebirr');
  const [payment, setPayment] = useState<TicketPayment | null>(null);
  const [paymentFailure, setPaymentFailure] = useState<string | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<Ticket | null>(null);
  const [confirmedQueue, setConfirmedQueue] = useState<QueueEntry | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccountSettings | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [receiptSizeBytes, setReceiptSizeBytes] = useState(0);
  const idemKeyRef = useRef<string>('');
  const appliedPreselectRef = useRef<string | null>(null);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<BookingAvailabilityResponse>('/api/booking/availability');
      setAvailability(data);
      if (data.paymentAccounts) setPaymentAccounts(data.paymentAccounts);
      if (preselectedScheduleId && appliedPreselectRef.current !== preselectedScheduleId) {
        const matchedBus = data.minibuses.find((m) => m.scheduleId === preselectedScheduleId);
        if (matchedBus) {
          appliedPreselectRef.current = preselectedScheduleId;
          setSelectedDest(matchedBus.destination);
          setSelectedBus(matchedBus);
          setSelectedSeats(matchedBus.freeSeatNumbers.slice(0, 1));
          setHold(null);
          setPayment(null);
          setPaymentFailure(null);
          setConfirmedTicket(null);
          setStep('seats');
        }
      } else if (initialDestination && !selectedDest) {
        const match = data.destinations.find(
          (d) => d.destination.toLowerCase() === initialDestination.trim().toLowerCase()
        );
        if (match) {
          setSelectedDest(match.destination);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load available minibuses.');
    } finally {
      setLoading(false);
    }
  }, [initialDestination, preselectedScheduleId, selectedDest]);

  useEffect(() => {
    if (preselectedScheduleId && appliedPreselectRef.current !== preselectedScheduleId) {
      setSelectedBus(null);
      setSelectedSeats([]);
      setHold(null);
      setPayment(null);
      setPaymentFailure(null);
      setConfirmedTicket(null);
      setStep('seats');
    }
    loadAvailability();
  }, [loadAvailability, preselectedScheduleId]);

  // Countdown timer for active 30-minute seat hold (paused while waiting for staff confirmation)
  useEffect(() => {
    if (!hold || hold.status !== 'ACTIVE' || step === 'ticket' || payment?.status === 'AWAITING_REVIEW') {
      return;
    }
    const update = () => {
      const remaining = Math.floor((new Date(hold.expiresAt).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        setHold((prev) => (prev ? { ...prev, status: 'EXPIRED' } : null));
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [hold, step, payment?.status]);

  // Poll booking status automatically while receipt is Waiting for confirmation
  useEffect(() => {
    if (!hold?.id || payment?.status !== 'AWAITING_REVIEW' || step === 'ticket') return;
    let active = true;
    const poll = async () => {
      try {
        const res = await apiRequest<{
          hold: SeatHold;
          payment: TicketPayment | null;
          ticket: Ticket | null;
          queueEntry: QueueEntry | null;
          statusMessage: string;
        }>(`/api/booking/status/${encodeURIComponent(hold.id)}`);
        if (!active) return;
        if (res.hold) setHold(res.hold);
        if (res.payment) setPayment(res.payment);
        if (res.ticket && res.payment?.status === 'CONFIRMED') {
          setConfirmedTicket(res.ticket);
          setConfirmedQueue(res.queueEntry || null);
          onTicketConfirmed?.(res.ticket);
          onRefreshPublic?.();
          setStep('ticket');
        }
      } catch {
        // Silent retry on next interval
      }
    };
    const timer = window.setInterval(poll, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hold?.id, payment?.status, step, onTicketConfirmed, onRefreshPublic]);

  // Render QR code when ticket is confirmed
  useEffect(() => {
    if (!confirmedTicket?.qrPayload) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(confirmedTicket.qrPayload, {
      width: 360,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: { dark: '#0A1628', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [confirmedTicket?.qrPayload]);

  const filteredDestinations = useMemo(() => {
    if (!availability) return [];
    const q = destSearch.trim().toLowerCase();
    return availability.destinations.filter(
      (d) => !q || d.destination.toLowerCase().includes(q)
    );
  }, [availability, destSearch]);

  const minibusesForDest = useMemo(() => {
    if (!availability || !selectedDest) return [];
    return availability.minibuses.filter(
      (m) => m.destination.toLowerCase() === selectedDest.toLowerCase()
    );
  }, [availability, selectedDest]);

  const currentStepIndex = STEP_ORDER.indexOf(step);

  const handleSelectDestination = (dest: string) => {
    setSelectedDest(dest);
    setSelectedBus(null);
    setSelectedSeats([]);
    setError(null);
    setStep('minibus');
  };

  const handleSelectBus = (bus: BookingMinibusOption) => {
    setSelectedBus(bus);
    setSelectedSeats(bus.freeSeatNumbers.slice(0, 1));
    setError(null);
    setStep('seats');
  };

  const toggleSeat = (seatNum: number) => {
    if (!selectedBus) return;
    if (!selectedBus.freeSeatNumbers.includes(seatNum)) return;
    setSelectedSeats((prev) => {
      if (prev.includes(seatNum)) {
        return prev.filter((s) => s !== seatNum);
      }
      if (prev.length >= 8) return prev;
      return [...prev, seatNum].sort((a, b) => a - b);
    });
  };

  const adjustSeatCount = (delta: number) => {
    if (!selectedBus) return;
    const maxAllowed = Math.min(8, selectedBus.freeSeatNumbers.length);
    const nextCount = Math.max(1, Math.min(maxAllowed, selectedSeats.length + delta));
    if (nextCount <= selectedSeats.length) {
      setSelectedSeats((prev) => prev.slice(0, nextCount));
    } else {
      const next = [...selectedSeats];
      for (const s of selectedBus.freeSeatNumbers) {
        if (!next.includes(s)) {
          next.push(s);
          if (next.length >= nextCount) break;
        }
      }
      setSelectedSeats(next.sort((a, b) => a - b));
    }
  };

  const handleContinueFromSeats = () => {
    if (selectedSeats.length < 1) {
      setError(c.minOneSeat);
      return;
    }
    setError(null);
    setStep('passenger');
  };

  const handleContinueFromPassenger = () => {
    if (passengerName.trim().length < 2) {
      setError(c.nameRequired);
      return;
    }
    const cleanPhone = passengerPhone.replace(/[\s()-]+/g, '');
    if (!/^\+?[0-9]{9,15}$/.test(cleanPhone)) {
      setError(c.phoneRequired);
      return;
    }
    setError(null);
    setStep('review');
  };

  const handleCopyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Fallback noop if clipboard denied
    }
  };

  const handleBookSeats = async () => {
    if (!selectedBus) return;
    if (selectedSeats.length < 1) {
      setError(c.minOneSeat);
      return;
    }
    if (passengerName.trim().length < 2) {
      setError(c.nameRequired);
      return;
    }
    const cleanPhone = passengerPhone.replace(/[\s()-]+/g, '');
    if (!/^\+?[0-9]{9,15}$/.test(cleanPhone)) {
      setError(c.phoneRequired);
      return;
    }
    setBusy(true);
    setError(null);
    setPaymentFailure(null);
    try {
      const holdRes = await apiRequest<{
        hold: SeatHold;
        paymentAccounts?: PaymentAccountSettings;
      }>('/api/booking/holds', {
        method: 'POST',
        token,
        body: {
          scheduleId: selectedBus.scheduleId,
          seatNumbers: selectedSeats,
          passengerName: passengerName.trim(),
          passengerPhone: passengerPhone.trim(),
        },
      });
      setHold(holdRes.hold);
      if (holdRes.paymentAccounts) setPaymentAccounts(holdRes.paymentAccounts);
      setPayment(null);
      setReceiptRef('');
      setReceiptBase64(null);
      setReceiptFileName('');
      setReceiptSizeBytes(0);
      setSecondsLeft(Math.max(0, Math.floor((new Date(holdRes.hold.expiresAt).getTime() - Date.now()) / 1000)));
      if (provider === 'chapa') setProvider('telebirr');
      setStep('payment');
      onRefreshPublic?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not hold seats.');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Receipt file must be 5 MB or smaller.');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (file.type && !allowed.includes(file.type)) {
      setError('Only JPG, PNG, or PDF receipt files are accepted.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptBase64(reader.result);
        setReceiptFileName(file.name);
        setReceiptSizeBytes(file.size);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hold) return;
    if (!receiptBase64) {
      setError('Please upload a JPG, PNG, or PDF screenshot/photo of your receipt.');
      return;
    }
    if (!receiptRef.trim()) {
      setError('Please enter your transaction reference number.');
      return;
    }
    setBusy(true);
    setError(null);
    setPaymentFailure(null);
    try {
      const res = await apiRequest<{
        payment: TicketPayment;
        hold: SeatHold;
        statusMessage: string;
      }>('/api/booking/manual-receipt', {
        method: 'POST',
        token,
        body: {
          holdId: hold.id,
          provider: provider === 'cbe_birr' ? 'cbe' : 'telebirr',
          referenceNumber: receiptRef.trim(),
          fileBase64: receiptBase64,
        },
      });
      setPayment(res.payment);
      setHold(res.hold);
      setReceiptBase64(null);
      setReceiptFileName('');
      setReceiptSizeBytes(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload receipt.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPay = async (simulateOutcome: 'success' | 'fail') => {
    if (!selectedBus) return;
    if (selectedSeats.length < 1) {
      setError(c.minOneSeat);
      return;
    }
    if (passengerName.trim().length < 2) {
      setError(c.nameRequired);
      return;
    }
    const cleanPhone = passengerPhone.replace(/[\s()-]+/g, '');
    if (!/^\+?[0-9]{9,15}$/.test(cleanPhone)) {
      setError(c.phoneRequired);
      return;
    }

    setBusy(true);
    setError(null);
    setPaymentFailure(null);
    try {
      // Create or reuse active background seat hold automatically (no extra screen)
      let activeHold = hold && hold.status === 'ACTIVE' && hold.scheduleId === selectedBus.scheduleId ? hold : null;
      const sameSeats =
        activeHold &&
        activeHold.seatNumbers.length === selectedSeats.length &&
        activeHold.seatNumbers.every((s, i) => s === selectedSeats[i]);

      if (!activeHold || !sameSeats) {
        const holdRes = await apiRequest<{ hold: SeatHold }>('/api/booking/holds', {
          method: 'POST',
          token,
          body: {
            scheduleId: selectedBus.scheduleId,
            seatNumbers: selectedSeats,
            passengerName: passengerName.trim(),
            passengerPhone: passengerPhone.trim(),
          },
        });
        activeHold = holdRes.hold;
        setHold(activeHold);
        setSecondsLeft(Math.max(0, Math.floor((new Date(activeHold.expiresAt).getTime() - Date.now()) / 1000)));
        idemKeyRef.current = `idem-${activeHold.id}-${provider}-${Date.now()}`;
      }

      const idemKey =
        payment?.status === 'FAILED'
          ? `idem-${activeHold.id}-${provider}-${Date.now()}`
          : idemKeyRef.current || `idem-${activeHold.id}-${provider}`;
      idemKeyRef.current = idemKey;

      const initRes = await apiRequest<{
        payment: TicketPayment;
        ticket?: Ticket;
      }>('/api/booking/payments/initiate', {
        method: 'POST',
        body: {
          holdId: activeHold.id,
          provider,
          idempotencyKey: idemKey,
        },
      });

      setPayment(initRes.payment);

      if (initRes.ticket) {
        setConfirmedTicket(initRes.ticket);
        onTicketConfirmed?.(initRes.ticket);
        onRefreshPublic?.();
        setStep('ticket');
        return;
      }

      const confirmRes = await apiRequest<{
        payment: TicketPayment;
        ticket: Ticket;
        queueEntry?: QueueEntry;
      }>('/api/booking/payments/confirm', {
        method: 'POST',
        body: {
          paymentRef: initRes.payment.paymentRef,
          simulateOutcome,
        },
      });

      setPayment(confirmRes.payment);
      setConfirmedTicket(confirmRes.ticket);
      setConfirmedQueue(confirmRes.queueEntry || null);
      onTicketConfirmed?.(confirmRes.ticket);
      onRefreshPublic?.();
      setStep('ticket');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment failed. Please try again.';
      setPaymentFailure(msg);
      if (msg.toLowerCase().includes('expired')) {
        setHold(null);
        loadAvailability();
      }
      setPayment((prev) => (prev ? { ...prev, status: 'FAILED', failureReason: msg } : null));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTicketPng = async () => {
    if (!confirmedTicket || !qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dark navy card header
    ctx.fillStyle = '#0A1628';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle electric blue header gradient band
    const grad = ctx.createLinearGradient(0, 0, canvas.width, 200);
    grad.addColorStop(0, '#0B1F3A');
    grad.addColorStop(1, '#1D6FEB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, 190);

    // Cyan accent bar
    ctx.fillStyle = '#06B6D4';
    ctx.fillRect(0, 190, canvas.width, 8);

    // White ticket body
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(36, 232, canvas.width - 72, 768);

    // Header text
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText('ADAMA SMART STATION · DIGITAL TICKET', 48, 72);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
    ctx.fillText(confirmedTicket.destination || selectedDest || 'Intercity', 48, 128);

    ctx.fillStyle = '#E0F2FE';
    ctx.font = '22px monospace';
    ctx.fillText(confirmedTicket.ticketCode, 48, 166);

    // QR Code
    const qrImg = new Image();
    qrImg.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => resolve();
    });
    ctx.drawImage(qrImg, 230, 270, 300, 300);

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCAN ONCE AT BOARDING', 380, 598);

    // Details rows
    ctx.textAlign = 'left';
    const seatList = confirmedTicket.seatNumbers?.join(', ') || String(confirmedTicket.seatNumber);
    const rows: [string, string][] = [
      ...(confirmedTicket.bookingCode ? ([['Booking No.', confirmedTicket.bookingCode]] as [string, string][]) : []),
      ['Passenger', confirmedTicket.passengerName],
      ['Minibus Plate', confirmedTicket.vehiclePlate || selectedBus?.vehiclePlate || 'TBA'],
      ['Seat(s)', seatList],
      ['Departure', formatDateTimeEAT(confirmedTicket.departureTime || selectedBus?.departureTime || confirmedTicket.createdAt)],
      ['Amount Paid', `${confirmedTicket.totalAmountEtb ?? confirmedTicket.fareEtb} ETB`],
      ['Payment', `${confirmedTicket.paymentStatus} (${confirmedTicket.paymentRef || 'Verified'})`],
      ['Queue No.', confirmedQueue?.queueNumber || confirmedTicket.queueNumber || '—'],
    ];

    let y = 656;
    rows.forEach(([label, val]) => {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(72, y + 12, canvas.width - 144, 1);
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(label, 72, y);
      ctx.fillStyle = '#0A1628';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(val), canvas.width - 72, y);
      ctx.textAlign = 'left';
      y += 46;
    });

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${confirmedTicket.ticketCode}.png`;
    link.click();
  };

  const resetAll = () => {
    setStep('destination');
    setSelectedBus(null);
    setSelectedSeats([]);
    setHold(null);
    setPayment(null);
    setPaymentFailure(null);
    setConfirmedTicket(null);
    setConfirmedQueue(null);
    setReceiptRef('');
    setReceiptBase64(null);
    setReceiptFileName('');
    setReceiptSizeBytes(0);
    setCopiedKey(null);
    setError(null);
    loadAvailability();
  };

  const visibleSteps: BookingStep[] = preselectedScheduleId
    ? ['seats', 'ticket']
    : ['destination', 'minibus', 'seats', 'ticket'];
  const visibleStepIndex = visibleSteps.indexOf(step === 'ticket' ? 'ticket' : step === 'destination' || step === 'minibus' ? step : 'seats');
  const previewTotalEtb = selectedBus ? selectedBus.officialFareEtb * selectedSeats.length : 0;

  return (
    <div className="w-full rounded-2xl overflow-hidden border border-cyan-500/25 bg-[#0A1628] text-white shadow-xl">
      {/* Header Banner */}
      <div
        className={`bg-gradient-to-r from-[#0A1628] via-[#0F2A54] to-[#1D6FEB] border-b border-cyan-400/25 ${
          compact ? 'px-4 py-3.5' : 'px-4 sm:px-7 py-5 sm:py-6'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
              <TicketIcon className="w-3.5 h-3.5" />
              {compact && selectedBus
                ? `${selectedBus.vehiclePlate} · Adama → ${selectedBus.destination}`
                : c.badge}
            </span>
            {!compact && (
              <>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  {c.title}
                </h2>
                <p className="text-xs sm:text-sm text-sky-100/85 max-w-2xl">
                  {c.subtitle}
                </p>
              </>
            )}
          </div>
          {step !== 'ticket' && (
            <button
              type="button"
              onClick={loadAvailability}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/15 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{c.refreshBtn}</span>
            </button>
          )}
        </div>

        {/* Step Progress Strip */}
        <div className={`${compact ? 'mt-3' : 'mt-5'} flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar`}>
          {visibleSteps.map((s, idx) => {
            const done = idx < visibleStepIndex;
            const active = idx === visibleStepIndex;
            return (
              <div
                key={s}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-cyan-400 text-[#0A1628]'
                    : done
                    ? 'bg-[#1D6FEB]/60 text-white'
                    : 'bg-white/10 text-sky-200/60'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-black/20 flex items-center justify-center text-[10px]">
                  {done ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                <span>{c.stepLabels[s]}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content Surface */}
      <div className="p-4 sm:p-7 bg-[#0A1628]">
        {availability && !availability.digitalTicketingEnabled && (
          <div className="mb-4 p-4 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-sm font-medium">
            {c.ticketingDisabled}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: DESTINATION */}
        {step === 'destination' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-cyan-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={destSearch}
                onChange={(e) => setDestSearch(e.target.value)}
                placeholder={c.searchPlaceholder}
                autoComplete="off"
                className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0F213D] border border-cyan-400/30 text-white placeholder-sky-200/50 text-sm focus:outline-none focus:border-cyan-300"
              />
            </div>

            {loading && !availability ? (
              <div className="py-12 text-center text-sky-200/70 text-sm">Loading destinations...</div>
            ) : filteredDestinations.length === 0 ? (
              <div className="py-12 text-center text-sky-200/70 text-sm">{c.noDestinations}</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredDestinations.map((d) => (
                  <button
                    key={d.destination}
                    type="button"
                    onClick={() => handleSelectDestination(d.destination)}
                    className="group text-left p-4 rounded-xl bg-[#0F213D] hover:bg-[#14305A] border border-cyan-400/20 hover:border-cyan-300 transition-all cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-white font-bold text-base">
                          <MapPin className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>{d.destination}</span>
                        </div>
                        <span className="text-xs text-sky-200/75 mt-1 block">
                          {d.distanceKm} {c.km} · {d.availableCount} {c.minibusesAvailable}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-cyan-400 group-hover:translate-x-1 transition-transform shrink-0 mt-1" />
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-xs tabular-nums">
                      <span className="text-cyan-300 font-semibold">
                        {d.freeSeatsTotal} {c.freeSeats}
                      </span>
                      <span className="font-mono font-bold text-white">
                        {c.fromFare} {d.minFareEtb} ETB
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 2: AVAILABLE MINIBUSES */}
        {step === 'minibus' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep('destination')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {c.backBtn}
              </button>
              <span className="text-sm font-bold text-white">
                {c.chooseMinibus}: <span className="text-cyan-300">{selectedDest}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {minibusesForDest.map((bus) => {
                const isFull = bus.freeSeatsCount <= 0;
                return (
                  <div
                    key={bus.scheduleId}
                    className={`rounded-xl p-4 border transition-all ${
                      isFull
                        ? 'bg-[#0F213D]/60 border-white/10 opacity-70'
                        : 'bg-[#0F213D] border-cyan-400/25 hover:border-cyan-300'
                    } space-y-3`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Bus className="w-4 h-4 text-cyan-400" />
                          <span className="font-mono font-bold text-white text-base">
                            {bus.vehiclePlate}
                          </span>
                        </div>
                        <p className="text-xs text-sky-200/75 mt-0.5">
                          {bus.vehicleType} · {bus.companyName} · {c.gate} {bus.gateNumber}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#1D6FEB]/30 border border-cyan-400/30 text-[11px] font-bold text-cyan-200">
                        {bus.departureStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      <div className="rounded-lg bg-[#0A1628] p-2">
                        <span className="text-[10px] text-sky-200/60 block">{c.officialFare}</span>
                        <span className="font-mono text-sm font-bold text-white">{bus.officialFareEtb} ETB</span>
                      </div>
                      <div className="rounded-lg bg-[#0A1628] p-2">
                        <span className="text-[10px] text-sky-200/60 block">{c.freeSeats}</span>
                        <span className={`font-mono text-sm font-bold ${isFull ? 'text-red-300' : 'text-cyan-300'}`}>
                          {bus.freeSeatsCount}/{bus.totalSeats}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#0A1628] p-2">
                        <span className="text-[10px] text-sky-200/60 block">{c.distance}</span>
                        <span className="font-mono text-sm font-bold text-white">{bus.distanceKm} {c.km}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/10">
                      <span className="text-xs text-sky-200/80 font-mono">
                        {formatTimeEAT(bus.departureTime)}
                      </span>
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => handleSelectBus(bus)}
                        className="min-h-[42px] px-5 rounded-xl bg-[#1D6FEB] hover:bg-cyan-500 hover:text-[#0A1628] disabled:bg-slate-600 disabled:text-slate-300 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isFull ? c.soldOut : c.selectBtn}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: SEATS */}
        {step === 'seats' && preselectedScheduleId && !selectedBus && loading && (
          <div className="py-10 text-center text-sky-200/80 text-sm">
            Loading seats for selected minibus...
          </div>
        )}
        {step === 'seats' && preselectedScheduleId && !selectedBus && !loading && (
          <div className="py-8 text-center space-y-2 text-sky-100/85 text-xs">
            <p>Online payment is not open for this departure yet. You can pick another minibus above or pay at the station desk.</p>
          </div>
        )}
        {step === 'seats' && selectedBus && (
          <div className="space-y-5 max-w-2xl mx-auto">
            <div className="flex items-center justify-between">
              {(!preselectedScheduleId || onBackToMinibuses) ? (
                <button
                  type="button"
                  onClick={() => (onBackToMinibuses ? onBackToMinibuses() : setStep('minibus'))}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {c.backBtn}
                </button>
              ) : (
                <span className="text-xs font-semibold text-cyan-300">
                  {selectedBus.freeSeatsCount} / {selectedBus.totalSeats} {c.freeSeats}
                </span>
              )}
              <span className="font-mono text-xs text-cyan-200 font-bold">
                {selectedBus.vehiclePlate} · {selectedBus.officialFareEtb} ETB
              </span>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">{c.seatsTitle}</h3>
              <p className="text-xs text-sky-200/80">{c.seatsHelp}</p>
            </div>

            {/* Seat count stepper */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#0F213D] border border-cyan-400/25">
              <div>
                <span className="text-sm font-bold text-white block">{c.howManySeats}</span>
                <span className="text-[11px] text-sky-200/70">{c.tapSeats}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => adjustSeatCount(-1)}
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono text-xl font-extrabold text-cyan-300 w-7 text-center">
                  {selectedSeats.length}
                </span>
                <button
                  type="button"
                  onClick={() => adjustSeatCount(1)}
                  className="w-10 h-10 rounded-xl bg-[#1D6FEB] hover:bg-cyan-400 hover:text-[#0A1628] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Visual seat grid */}
            <div className="p-4 rounded-xl bg-[#0F213D] border border-white/10 space-y-3">
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {Array.from({ length: selectedBus.totalSeats }, (_, i) => i + 1).map((seatNum) => {
                  const isReserved = selectedBus.reservedSeats.includes(seatNum);
                  const isFree = selectedBus.freeSeatNumbers.includes(seatNum);
                  const isHeldByOther = !isReserved && !isFree;
                  const isPicked = selectedSeats.includes(seatNum);
                  return (
                    <button
                      key={seatNum}
                      type="button"
                      disabled={!isFree}
                      onClick={() => toggleSeat(seatNum)}
                      className={`min-h-[46px] rounded-xl font-mono text-sm font-bold border transition-all cursor-pointer disabled:cursor-not-allowed ${
                        isPicked
                          ? 'bg-cyan-400 text-[#0A1628] border-cyan-200 shadow-md shadow-cyan-500/30'
                          : isFree
                          ? 'bg-[#0A1628] text-white border-cyan-400/30 hover:border-cyan-300'
                          : isHeldByOther
                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                          : 'bg-slate-800 text-slate-500 border-slate-700'
                      }`}
                    >
                      {seatNum}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-sky-200/80 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-[#0A1628] border border-cyan-400/50" /> {c.available}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-cyan-400" /> {c.selected}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-500/30 border border-amber-400/50" /> {c.held}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-slate-700" /> {c.reserved}
                </span>
              </div>
            </div>

            {/* Passenger Name & Phone + Payment Method — All on One Fast Screen */}
            <div className="grid sm:grid-cols-2 gap-3 bg-[#0F213D] p-4 rounded-xl border border-cyan-400/20">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> {c.fullName}
                </span>
                <input
                  type="text"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  placeholder={c.fullNamePlaceholder}
                  autoComplete="name"
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#0A1628] border border-cyan-400/30 text-white placeholder-sky-200/40 text-sm focus:outline-none focus:border-cyan-300"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> {c.phoneNumber}
                </span>
                <input
                  type="tel"
                  value={passengerPhone}
                  onChange={(e) => setPassengerPhone(e.target.value)}
                  placeholder={c.phonePlaceholder}
                  autoComplete="tel"
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#0A1628] border border-cyan-400/30 text-white placeholder-sky-200/40 text-sm font-mono focus:outline-none focus:border-cyan-300"
                />
              </label>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{c.paymentTitle}</span>
                {paymentAccounts?.isDemoPaymentAccounts && (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-bold text-cyan-200">
                    {c.demoAccountsBadge}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['telebirr', 'cbe_birr'] as PaymentProvider[]).map((id) => {
                  const meta = PROVIDER_META[id];
                  const active = provider === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setProvider(id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-br ' + meta.accent + ' border-white text-white shadow-lg'
                          : 'bg-[#0F213D] border-cyan-400/25 text-white hover:border-cyan-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        {id === 'telebirr' ? (
                          <Smartphone className="w-4 h-4" />
                        ) : (
                          <Building2 className="w-4 h-4" />
                        )}
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </div>
                      <span className="font-extrabold text-xs sm:text-sm block">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentFailure && (
              <div className="p-3.5 rounded-xl bg-red-500/20 border border-red-400/50 text-red-100 space-y-1">
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-red-300" />
                  {c.paymentFailedTitle}
                </div>
                <p className="text-xs leading-relaxed">{paymentFailure}</p>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-cyan-200/80">
              <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>{c.noPinNotice}</span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="tabular-nums">
                <span className="text-[11px] text-sky-200/70 block">
                  {c.totalPrice} ({selectedSeats.length} × {selectedBus.officialFareEtb} ETB)
                </span>
                <span className="font-mono text-2xl font-black text-white">
                  {previewTotalEtb} ETB
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBookSeats()}
                  className="min-h-[50px] px-7 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-600 text-[#0A1628] text-sm font-extrabold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Clock className="w-4 h-4" />
                  <span>
                    {busy ? c.processing : `${c.bookBtn} (${previewTotalEtb} ETB)`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: PASSENGER DETAILS */}
        {step === 'passenger' && (
          <div className="space-y-4 max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => setStep('seats')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {c.backBtn}
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">{c.passengerTitle}</h3>
              <p className="text-xs text-sky-200/80">{c.passengerHelp}</p>
            </div>

            <div className="space-y-3 bg-[#0F213D] p-5 rounded-xl border border-cyan-400/20">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> {c.fullName}
                </span>
                <input
                  type="text"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  placeholder={c.fullNamePlaceholder}
                  autoComplete="name"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0A1628] border border-cyan-400/30 text-white placeholder-sky-200/40 text-sm focus:outline-none focus:border-cyan-300"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> {c.phoneNumber}
                </span>
                <input
                  type="tel"
                  value={passengerPhone}
                  onChange={(e) => setPassengerPhone(e.target.value)}
                  placeholder={c.phonePlaceholder}
                  autoComplete="tel"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0A1628] border border-cyan-400/30 text-white placeholder-sky-200/40 text-sm font-mono focus:outline-none focus:border-cyan-300"
                />
              </label>

              <div className="flex items-start gap-2 p-3 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-[11px] text-cyan-100">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>{c.noPinNotice}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleContinueFromPassenger}
              className="w-full min-h-[50px] rounded-xl bg-[#1D6FEB] hover:bg-cyan-400 hover:text-[#0A1628] text-white text-sm font-bold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{c.continueBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 5: REVIEW TOTAL */}
        {step === 'review' && selectedBus && (
          <div className="space-y-4 max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => setStep('passenger')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {c.backBtn}
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">{c.reviewTitle}</h3>
              <p className="text-xs text-sky-200/80">{c.reviewHelp}</p>
            </div>

            <div className="bg-white text-[#0A1628] rounded-2xl p-5 space-y-3 shadow-lg">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <span className="text-[11px] font-bold text-[#1D6FEB] uppercase">Adama → {selectedBus.destination}</span>
                  <h4 className="text-lg font-extrabold">{selectedBus.vehiclePlate}</h4>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#0A1628] text-cyan-300 text-xs font-mono font-bold">
                  {formatTimeEAT(selectedBus.departureTime)}
                </span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">{c.fullName}</span>
                  <span className="font-bold">{passengerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{c.phoneNumber}</span>
                  <span className="font-mono font-semibold">{passengerPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{c.seatsLabel}</span>
                  <span className="font-mono font-bold">{selectedSeats.join(', ')} ({selectedSeats.length})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{c.subtotal}</span>
                  <span className="font-mono font-semibold">
                    {selectedBus.officialFareEtb} × {selectedSeats.length} ETB
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t-2 border-dashed border-slate-300 flex items-baseline justify-between">
                <span className="text-sm font-bold text-slate-700">{c.totalPrice}</span>
                <span className="font-mono text-3xl font-black text-[#1D6FEB]">
                  {previewTotalEtb} <span className="text-base">ETB</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500">{c.serverPriceNote}</p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleBookSeats()}
              className="w-full min-h-[52px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-600 text-[#0A1628] text-sm font-extrabold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>{busy ? c.processing : c.bookBtn}</span>
            </button>
          </div>
        )}

        {/* STEP 6: 30-MIN HOLD, TELEBIRR/CBE PAYMENT DETAILS & RECEIPT UPLOAD */}
        {step === 'payment' && hold && (
          <div className="space-y-4 max-w-2xl mx-auto">
            {hold.status === 'EXPIRED' && payment?.status !== 'AWAITING_REVIEW' ? (
              <div className="p-6 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-center space-y-3">
                <Clock className="w-10 h-10 text-amber-300 mx-auto" />
                <h3 className="text-lg font-bold text-white">{c.holdExpiredTitle}</h3>
                <p className="text-xs text-amber-100">{c.holdExpiredMsg}</p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-[46px] px-6 rounded-xl bg-cyan-400 text-[#0A1628] font-bold text-sm cursor-pointer"
                >
                  {c.restartBtn}
                </button>
              </div>
            ) : payment?.status === 'AWAITING_REVIEW' ? (
              <div className="p-6 rounded-2xl bg-[#0F213D] border-2 border-cyan-400/50 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-cyan-400/20 border border-cyan-300 flex items-center justify-center mx-auto">
                  <Clock className="w-7 h-7 text-cyan-300 animate-pulse" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-white">{c.waitingTitle}</h3>
                  <p className="text-xs text-sky-200 max-w-md mx-auto leading-relaxed">
                    {c.waitingMsg}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A1628] border border-white/10 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-left text-xs">
                  <div>
                    <span className="text-sky-200/70 block">{c.bookingNumber}</span>
                    <span className="font-mono font-bold text-cyan-300">
                      {hold.bookingCode || payment.paymentRef}
                    </span>
                  </div>
                  <div>
                    <span className="text-sky-200/70 block">{c.paymentRef}</span>
                    <span className="font-mono font-bold text-white break-all">
                      {payment.receiptReferenceNumber}
                    </span>
                  </div>
                  <div>
                    <span className="text-sky-200/70 block">{c.exactAmount}</span>
                    <span className="font-mono font-bold text-white">{payment.amountEtb} ETB</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                >
                  {c.bookAnother}
                </button>
              </div>
            ) : (
              <>
                {/* Booking Number + Countdown Banner */}
                <div className="rounded-2xl bg-[#0F213D] border border-cyan-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-cyan-300 block uppercase">
                      {c.bookingNumber}
                    </span>
                    <span className="font-mono text-xl font-black text-white">
                      {hold.bookingCode || hold.id}
                    </span>
                    <span className="block text-[11px] text-sky-200/80 mt-0.5">
                      {hold.seatCount} seat(s) · #{hold.seatNumbers.join(', ')}
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-[11px] text-sky-200/80 block">{c.holdTimerLabel}</span>
                    <span className="font-mono text-2xl font-black text-cyan-300">
                      {formatCountdown(secondsLeft)}
                    </span>
                  </div>
                </div>

                {/* Rejected Receipt Warning + Allow Re-upload */}
                {payment?.status === 'REJECTED' && (
                  <div className="p-4 rounded-xl bg-red-500/20 border border-red-400/60 text-red-100 space-y-1">
                    <div className="font-extrabold text-sm flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
                      <span>{c.rejectedTitle}</span>
                    </div>
                    {payment.rejectionReason && (
                      <p className="text-xs font-semibold">{payment.rejectionReason}</p>
                    )}
                    <p className="text-[11px] text-red-200/90">{c.reuploadHelp}</p>
                  </div>
                )}

                {/* Official Station Payment Accounts from DB (Copy Buttons) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{c.payInstructions}</h3>
                    {paymentAccounts?.isDemoPaymentAccounts && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-bold text-cyan-200">
                        {c.demoAccountsBadge}
                      </span>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    {/* Telebirr Card */}
                    <div
                      onClick={() => setProvider('telebirr')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setProvider('telebirr')}
                      className={`rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                        provider === 'telebirr'
                          ? 'bg-gradient-to-br from-[#0B3B8C] to-[#1D6FEB] border-cyan-300 shadow-lg'
                          : 'bg-[#0F213D] border-white/15 hover:border-cyan-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-sm text-white">
                          <Smartphone className="w-4 h-4 text-cyan-300" /> Telebirr
                        </span>
                        {provider === 'telebirr' && <CheckCircle2 className="w-4 h-4 text-cyan-300" />}
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2 bg-[#0A1628]/60 rounded-lg px-2.5 py-1.5">
                          <div className="min-w-0">
                            <span className="text-[10px] text-sky-200/70 block">{c.accountName}</span>
                            <span className="font-semibold text-white truncate block">
                              {paymentAccounts?.telebirrAccountName || 'Not configured'}
                            </span>
                          </div>
                          {paymentAccounts?.telebirrAccountName && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyValue('tb-name', paymentAccounts.telebirrAccountName);
                              }}
                              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-cyan-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedKey === 'tb-name' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedKey === 'tb-name' ? c.copiedBtn : c.copyBtn}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-[#0A1628]/60 rounded-lg px-2.5 py-1.5">
                          <div className="min-w-0">
                            <span className="text-[10px] text-sky-200/70 block">{c.accountNumber}</span>
                            <span className="font-mono font-bold text-cyan-200">
                              {paymentAccounts?.telebirrNumber || 'Not configured'}
                            </span>
                          </div>
                          {paymentAccounts?.telebirrNumber && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyValue('tb-num', paymentAccounts.telebirrNumber);
                              }}
                              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-cyan-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedKey === 'tb-num' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedKey === 'tb-num' ? c.copiedBtn : c.copyBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* CBE Card */}
                    <div
                      onClick={() => setProvider('cbe_birr')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setProvider('cbe_birr')}
                      className={`rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                        provider === 'cbe_birr'
                          ? 'bg-gradient-to-br from-[#0B3B8C] to-[#1D6FEB] border-cyan-300 shadow-lg'
                          : 'bg-[#0F213D] border-white/15 hover:border-cyan-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-sm text-white">
                          <Building2 className="w-4 h-4 text-cyan-300" /> CBE
                        </span>
                        {provider === 'cbe_birr' && <CheckCircle2 className="w-4 h-4 text-cyan-300" />}
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2 bg-[#0A1628]/60 rounded-lg px-2.5 py-1.5">
                          <div className="min-w-0">
                            <span className="text-[10px] text-sky-200/70 block">{c.accountName}</span>
                            <span className="font-semibold text-white truncate block">
                              {paymentAccounts?.cbeAccountName || 'Not configured'}
                            </span>
                          </div>
                          {paymentAccounts?.cbeAccountName && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyValue('cbe-name', paymentAccounts.cbeAccountName);
                              }}
                              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-cyan-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedKey === 'cbe-name' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedKey === 'cbe-name' ? c.copiedBtn : c.copyBtn}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-[#0A1628]/60 rounded-lg px-2.5 py-1.5">
                          <div className="min-w-0">
                            <span className="text-[10px] text-sky-200/70 block">{c.accountNumber}</span>
                            <span className="font-mono font-bold text-cyan-200">
                              {paymentAccounts?.cbeAccountNumber || 'Not configured'}
                            </span>
                          </div>
                          {paymentAccounts?.cbeAccountNumber && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyValue('cbe-num', paymentAccounts.cbeAccountNumber);
                              }}
                              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-cyan-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedKey === 'cbe-num' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedKey === 'cbe-num' ? c.copiedBtn : c.copyBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Exact Amount Copy Strip */}
                  <div className="rounded-xl bg-white text-[#0A1628] px-4 py-3 flex items-center justify-between gap-2 tabular-nums">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block">{c.exactAmount}</span>
                      <span className="font-mono text-2xl font-black text-[#1D6FEB]">
                        {hold.totalAmountEtb} ETB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyValue('amount', String(hold.totalAmountEtb))}
                      className="px-3.5 py-2 rounded-xl bg-[#0A1628] hover:bg-[#17335E] text-cyan-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'amount' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'amount' ? c.copiedBtn : c.copyBtn}
                    </button>
                  </div>
                </div>

                {/* Upload Receipt Proof Form */}
                <form
                  onSubmit={handleSubmitReceipt}
                  className="rounded-2xl bg-[#0F213D] border border-cyan-400/25 p-4 sm:p-5 space-y-4"
                >
                  <div>
                    <h4 className="text-sm font-bold text-white">{c.uploadReceiptTitle}</h4>
                    <p className="text-[11px] text-sky-200/80">{c.uploadReceiptHelp}</p>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-cyan-200">{c.refNumberLabel} *</span>
                    <input
                      required
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      placeholder={c.refNumberPlaceholder}
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0A1628] border border-cyan-400/30 text-white placeholder-sky-200/40 font-mono text-base sm:text-sm focus:outline-none focus:border-cyan-300"
                    />
                  </label>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-cyan-200 block">
                      Receipt Photo / Screenshot / PDF *
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="min-h-[52px] px-4 py-3 rounded-xl border border-cyan-400/45 bg-[#0A1628] hover:border-cyan-300 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleReceiptFileChange}
                          className="sr-only"
                        />
                        <Upload className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span>Take Photo (Camera)</span>
                      </label>
                      <label className="min-h-[52px] px-4 py-3 rounded-xl border border-dashed border-cyan-400/45 bg-[#0A1628]/70 hover:border-cyan-300 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer">
                        <input
                          type="file"
                          accept="image/jpeg,image/png,application/pdf"
                          onChange={handleReceiptFileChange}
                          className="sr-only"
                        />
                        <FileText className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span>Gallery / PDF File</span>
                      </label>
                    </div>
                    {receiptFileName ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl bg-cyan-400/10 border border-cyan-400/30 px-3 py-2 text-xs text-cyan-200 font-semibold">
                        <FileText className="w-4 h-4 text-cyan-300 shrink-0" />
                        <span className="truncate">{receiptFileName}</span>
                        <span className="text-sky-200/70 shrink-0">
                          ({Math.max(1, Math.round(receiptSizeBytes / 1024))} KB)
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-sky-200/75 text-center">
                        JPG, PNG, or PDF · Max 5 MB
                      </p>
                    )}
                  </div>

                  <div className="flex items-start gap-2 text-[11px] text-cyan-200/80">
                    <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <span>{c.noPinNotice}</span>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[52px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-600 text-[#0A1628] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{busy ? c.processing : c.submitReceiptBtn}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* STEP 7 & 8: CONFIRMED DIGITAL QR TICKET */}
        {step === 'ticket' && confirmedTicket && (
          <div className="space-y-5 max-w-lg mx-auto">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 rounded-full bg-cyan-400/20 border border-cyan-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-cyan-300" />
              </div>
              <h3 className="text-xl font-extrabold text-white">{c.ticketReadyTitle}</h3>
              <p className="text-xs text-sky-200/80">{c.ticketReadyMsg}</p>
              <p className="text-[11px] text-cyan-200/90">{c.confirmedMsg}</p>
            </div>

            <div className="bg-white text-[#0A1628] rounded-2xl overflow-hidden shadow-2xl border-2 border-cyan-400">
              <div className="bg-gradient-to-r from-[#0A1628] to-[#1D6FEB] px-5 py-4 text-white flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold tracking-widest text-cyan-300 uppercase block">
                    ADAMA SMART STATION
                  </span>
                  <span className="text-lg font-extrabold">{confirmedTicket.destination || selectedDest}</span>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-white/15">
                  {confirmedTicket.ticketCode}
                </span>
              </div>

              <div className="p-5 flex flex-col items-center gap-4">
                <div className="p-4 rounded-2xl border-2 border-cyan-400 bg-white shadow-inner">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR ticket ${confirmedTicket.ticketCode}`}
                      className="w-60 h-60 sm:w-64 sm:h-64 object-contain"
                    />
                  ) : (
                    <div className="w-60 h-60 sm:w-64 sm:h-64 flex items-center justify-center text-slate-400">
                      <QrCode className="w-16 h-16" />
                    </div>
                  )}
                </div>

                <div className="w-full grid grid-cols-2 gap-3 text-xs border-t border-slate-200 pt-4">
                  <div>
                    <span className="text-slate-500 block">{c.ticketNumber}</span>
                    <span className="font-mono font-bold text-[#0A1628]">{confirmedTicket.ticketCode}</span>
                    {confirmedTicket.bookingCode && (
                      <span className="block font-mono text-[10px] text-slate-500">
                        {c.bookingNumber}: {confirmedTicket.bookingCode}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block">{c.plateNumber}</span>
                    <span className="font-mono font-bold text-[#0A1628]">
                      {confirmedTicket.vehiclePlate || selectedBus?.vehiclePlate || 'TBA'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{c.seatsLabel}</span>
                    <span className="font-mono font-bold text-[#1D6FEB]">
                      {(confirmedTicket.seatNumbers || [confirmedTicket.seatNumber]).join(', ')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block">{c.amountPaid}</span>
                    <span className="font-mono font-bold text-[#0A1628]">
                      {confirmedTicket.totalAmountEtb ?? confirmedTicket.fareEtb} ETB
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{c.departureTime}</span>
                    <span className="font-mono font-semibold text-[#0A1628]">
                      {formatDateTimeEAT(confirmedTicket.departureTime || confirmedTicket.createdAt)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block">{c.providerLabel}</span>
                    <span className="font-semibold text-emerald-700">{confirmedTicket.paymentStatus}</span>
                  </div>
                  {(confirmedQueue?.queueNumber || confirmedTicket.queueNumber) && (
                    <div>
                      <span className="text-slate-500 block">{c.queueNumber}</span>
                      <span className="font-mono font-bold text-[#0A1628]">
                        {confirmedQueue?.queueNumber || confirmedTicket.queueNumber}
                      </span>
                    </div>
                  )}
                  {confirmedTicket.paymentRef && (
                    <div className="text-right">
                      <span className="text-slate-500 block">{c.paymentRef}</span>
                      <span className="font-mono text-[11px] font-semibold text-slate-700">
                        {confirmedTicket.paymentRef}
                      </span>
                    </div>
                  )}
                </div>

                <p className="w-full p-2.5 rounded-lg bg-[#0A1628]/5 text-[11px] text-slate-600 text-center">
                  {c.scanOnceNote}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadTicketPng}
                className="min-h-[48px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#0A1628] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{c.downloadTicket}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[48px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{c.printTicket}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="w-full min-h-[44px] rounded-xl text-cyan-300 hover:text-white text-xs font-bold cursor-pointer"
            >
              {c.bookAnother}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
