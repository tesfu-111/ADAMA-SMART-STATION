import type { LanguageCode } from '../types';

export interface ExitFeeStrings {
  // Core gate messages (exact wording requested)
  scanning: string;
  paymentSuccessful: string;
  exitVerified: string;
  insufficientBalance: string;
  // Wallet & top-up
  driverWalletTitle: string;
  walletBalance: string;
  topUpWallet: string;
  amountEtb: string;
  paymentMethod: string;
  testModeNote: string;
  simulateFailureLabel: string;
  paymentHistory: string;
  noTransactions: string;
  noExitTickets: string;
  exitTicketsTitle: string;
  printTicket: string;
  reprintTicket: string;
  digitalCopyNote: string;
  // Gate manual payment
  barrierClosedLowBalance: string;
  requiredFee: string;
  currentBalance: string;
  shortfall: string;
  manualPaymentTitle: string;
  overrideReasonPlaceholder: string;
  approveManualExit: string;
  // Police road check
  roadCheckTitle: string;
  roadCheckSubtitle: string;
  scanTicketQr: string;
  verifyTicket: string;
  ticketPlaceholder: string;
  verdictValid: string;
  verdictInvalid: string;
  verdictFake: string;
  verdictExpired: string;
  verdictReused: string;
  verdictRefunded: string;
  paidBadge: string;
  stationLabel: string;
  exitTimeLabel: string;
  driverLabel: string;
  plateLabel: string;
  feeLabel: string;
  destinationLabel: string;
  // Admin exit fees
  adminTabTitle: string;
  dailyIncome: string;
  totalWallets: string;
  ticketsIssued: string;
  failedPayments: string;
  refundsLabel: string;
  feeRulesTab: string;
  walletsTab: string;
  ticketsTab: string;
  failedTab: string;
  reportsTab: string;
  exportCsv: string;
  officeTopUp: string;
  refundToWallet: string;
}

const EXIT_FEE_BASE: Record<'en' | 'om' | 'am', ExitFeeStrings> = {
  en: {
    scanning: 'Scanning...',
    paymentSuccessful: 'Payment successful',
    exitVerified: 'Exit verified',
    insufficientBalance: 'Insufficient balance',
    driverWalletTitle: 'Driver Prepaid Wallet (ETB)',
    walletBalance: 'Wallet Balance',
    topUpWallet: 'Top Up Wallet',
    amountEtb: 'Amount (ETB)',
    paymentMethod: 'Payment Method',
    testModeNote: 'Test mode active — no real money is charged. PINs and bank details are never stored.',
    simulateFailureLabel: 'Simulate failed payment (test mode)',
    paymentHistory: 'Payment & Fee History',
    noTransactions: 'No wallet transactions recorded yet.',
    noExitTickets: 'No exit tickets issued yet.',
    exitTicketsTitle: 'My Exit Tickets (Digital QR)',
    printTicket: 'Print Ticket',
    reprintTicket: 'Reprint Ticket',
    digitalCopyNote: 'Saved securely on the server — you will never be charged twice.',
    barrierClosedLowBalance: 'Barrier stays CLOSED until the exit fee is paid.',
    requiredFee: 'Official Exit Fee',
    currentBalance: 'Wallet Balance',
    shortfall: 'Shortfall',
    manualPaymentTitle: 'Staff Manual Payment & Exit Override',
    overrideReasonPlaceholder: 'Required reason (e.g. Paid cash at exit booth #2)',
    approveManualExit: 'Record Payment & Open Barrier',
    roadCheckTitle: 'Road Check · Exit Ticket QR Verification',
    roadCheckSubtitle: 'Scan or enter a driver exit ticket QR code to verify valid exit fee payment on the road.',
    scanTicketQr: 'Scan QR Camera',
    verifyTicket: 'Verify Ticket',
    ticketPlaceholder: 'Paste QR payload or enter ticket number (e.g. ADM-EXT-2026-0001)',
    verdictValid: 'VALID EXIT TICKET',
    verdictInvalid: 'INVALID TICKET',
    verdictFake: 'INVALID · FAKE SIGNATURE',
    verdictExpired: 'INVALID · EXPIRED TICKET',
    verdictReused: 'WARNING · REUSED TICKET',
    verdictRefunded: 'INVALID · REFUNDED',
    paidBadge: 'PAID',
    stationLabel: 'Station',
    exitTimeLabel: 'Exit Time',
    driverLabel: 'Driver',
    plateLabel: 'Plate',
    feeLabel: 'Fee',
    destinationLabel: 'Destination',
    adminTabTitle: 'Automatic Exit-Fee System',
    dailyIncome: 'Daily Exit Income',
    totalWallets: 'Total Wallet Balances',
    ticketsIssued: 'Exit Tickets',
    failedPayments: 'Failed Payments',
    refundsLabel: 'Refunds',
    feeRulesTab: 'Exit Fee Rules',
    walletsTab: 'Driver Wallets',
    ticketsTab: 'Tickets & Refunds',
    failedTab: 'Failed Payments',
    reportsTab: 'Reports & Export',
    exportCsv: 'Export CSV Report',
    officeTopUp: 'Station Office Top-Up',
    refundToWallet: 'Refund to Wallet',
  },
  om: {
    scanning: 'Sakkaanaa jira...',
    paymentSuccessful: "Kaffaltiin milkaa'eera",
    exitVerified: "Bahiinsi mirkanaa'eera",
    insufficientBalance: "Baalansiin ga'aa miti",
    driverWalletTitle: 'Waaleetii Konkolaachisaa (ETB)',
    walletBalance: 'Haftee Waaleetii',
    topUpWallet: 'Maallaqa Guuti',
    amountEtb: 'Hanga (ETB)',
    paymentMethod: 'Mala Kaffaltii',
    testModeNote: 'Haala yaalii — maallaqni dhugaa hin kaffalamu. PIN fi odeeffannoon baankii gonkumaa hin kuufamu.',
    simulateFailureLabel: 'Kaffaltii kufe yaali (test mode)',
    paymentHistory: 'Seenaa Kaffaltii fi Baasii',
    noTransactions: 'Seenaan kaffaltii hin jiru.',
    noExitTickets: 'Tikkeettiin bahiinsaa hin baane.',
    exitTicketsTitle: 'Tikkeettiiwwan Bahiinsaa (QR Dijitaalaa)',
    printTicket: 'Tikkeettii Maxxansi',
    reprintTicket: 'Irra Deebiʼii Maxxansi',
    digitalCopyNote: 'Sarvarii irratti eegamee jira — yeroo lama hin kaffaltan.',
    barrierClosedLowBalance: 'Kaffaltiin bahiinsaa hanga raawwatamutti karri CUUFAA taʼee tura.',
    requiredFee: 'Kaffaltii Bahiinsaa Seeraa',
    currentBalance: 'Haftee Waaleetii',
    shortfall: 'Hirʼina',
    manualPaymentTitle: 'Kaffaltii Hojjetaan Galmaaʼu fi Hayyama Bahiinsaa',
    overrideReasonPlaceholder: 'Sababa dirqamaa (fkn. Kaffaltiin kaashii kellaa #2tti kaffalameera)',
    approveManualExit: 'Kaffaltii Galmeessi fi Karra Bani',
    roadCheckTitle: 'Sakattaʼa Daandii · Mirkaneessa QR Tikkeettii Bahiinsaa',
    roadCheckSubtitle: 'Kaffaltii bahiinsaa mirkaneessuuf QR ykn lakkoofsa tikkeettii galchaa.',
    scanTicketQr: 'Kaameeraan QR Sakattaʼi',
    verifyTicket: 'Tikkeettii Mirkaneessi',
    ticketPlaceholder: 'QR ykn lakkoofsa tikkeettii galchaa (fkn. ADM-EXT-2026-0001)',
    verdictValid: 'TIKKEETTII SIRRII',
    verdictInvalid: 'TIKKEETTII DOGOGGORAA',
    verdictFake: 'DOGOGGORA · MALLATTOO SOBAA',
    verdictExpired: 'DOGOGGORA · YEROON DARBE',
    verdictReused: 'AKEEKACHIISAA · IRRA DEEBIʼAME',
    verdictRefunded: 'DOGOGGORA · DEEBIʼEERA',
    paidBadge: 'KAFFALAMEERA',
    stationLabel: 'Buufata',
    exitTimeLabel: 'Yeroo Bahiinsaa',
    driverLabel: 'Konkolaachisaa',
    plateLabel: 'Lakkoofsa Gabatee',
    feeLabel: 'Kaffaltii',
    destinationLabel: 'Gahumsa',
    adminTabTitle: 'Sirna Kaffaltii Bahiinsaa Ofumaa',
    dailyIncome: 'Galii Bahiinsaa Guyyaa',
    totalWallets: 'Walii-gala Waaleetiiwwanii',
    ticketsIssued: 'Tikkeettiiwwan Bahiinsaa',
    failedPayments: 'Kaffaltii Kufan',
    refundsLabel: 'Deebii Maallaqaa',
    feeRulesTab: 'Seera Kaffaltii Bahiinsaa',
    walletsTab: 'Waaleetii Konkolaachistootaa',
    ticketsTab: 'Tikkeettiiwwan & Deebii',
    failedTab: 'Kaffaltii Kufan',
    reportsTab: 'Gabaasa & CSV Baasi',
    exportCsv: 'Gabaasa CSV Buusi',
    officeTopUp: 'Waajjira Buufataatti Guuti',
    refundToWallet: 'Waaleetiitti Deebisi',
  },
  am: {
    scanning: 'በመቃኘት ላይ...',
    paymentSuccessful: 'ክፍያ ተሳክቷል',
    exitVerified: 'መውጣት ተረጋግጧል',
    insufficientBalance: 'ቀሪ ሂሳብ በቂ አይደለም',
    driverWalletTitle: 'የአሽከርካሪ ቅድመ ክፍያ ዋሌት (ETB)',
    walletBalance: 'የዋሌት ቀሪ ሂሳብ',
    topUpWallet: 'ገንዘብ ሙላ',
    amountEtb: 'መጠን (ETB)',
    paymentMethod: 'የክፍያ ዘዴ',
    testModeNote: 'የሙከራ ሁነታ — እውነተኛ ገንዘብ አይቆረጥም። ፒን ወይም የባንክ መረጃ አይቀመጥም።',
    simulateFailureLabel: 'ያልተሳካ ክፍያ ሞክር (test mode)',
    paymentHistory: 'የክፍያ እና የክፍያ ታሪክ',
    noTransactions: 'እስካሁን ምንም የዋሌት እንቅስቃሴ የለም።',
    noExitTickets: 'እስካሁን ምንም የመውጫ ቲኬት አልተሰጠም።',
    exitTicketsTitle: 'የእኔ የመውጫ ቲኬቶች (ዲጂታል QR)',
    printTicket: 'ቲኬት አትም',
    reprintTicket: 'እንደገና አትም',
    digitalCopyNote: 'በሰርቨር ላይ ተቀምጧል — ሁለት ጊዜ አይከፍሉም።',
    barrierClosedLowBalance: 'የመውጫ ክፍያ እስኪከፈል ድረስ በሩ ዝግ ሆኖ ይቆያል።',
    requiredFee: 'ይፋዊ የመውጫ ክፍያ',
    currentBalance: 'የዋሌት ቀሪ ሂሳብ',
    shortfall: 'ጉድለት',
    manualPaymentTitle: 'በሰራተኛ የሚመዘገብ ክፍያ እና የመውጫ ፈቃድ',
    overrideReasonPlaceholder: 'አስፈላጊ ምክንያት (ለምሳሌ፡ በመውጫ በር #2 በጥሬ ገንዘብ ተከፍሏል)',
    approveManualExit: 'ክፍያ መዝግብ እና በር ክፈት',
    roadCheckTitle: 'የመንገድ ቁጥጥር · የመውጫ ቲኬት QR ማረጋገጫ',
    roadCheckSubtitle: 'ክፍያው ትክክል መሆኑን ለማረጋገጥ የመውጫ ቲኬት QR ይቃኙ ወይም ቁጥሩን ያስገቡ።',
    scanTicketQr: 'በካሜራ QR ቃኝ',
    verifyTicket: 'ቲኬት አረጋግጥ',
    ticketPlaceholder: 'የQR ኮድ ወይም የቲኬት ቁጥር ያስገቡ (ለምሳሌ ADM-EXT-2026-0001)',
    verdictValid: 'ትክክለኛ የመውጫ ቲኬት',
    verdictInvalid: 'ልክ ያልሆነ ቲኬት',
    verdictFake: 'ልክ ያልሆነ · የውሸት ፊርማ',
    verdictExpired: 'ልክ ያልሆነ · ጊዜው ያለፈበት',
    verdictReused: 'ማስጠንቀቂያ · በድጋሚ ጥቅም ላይ የዋለ',
    verdictRefunded: 'ልክ ያልሆነ · ተመላሽ የተደረገ',
    paidBadge: 'ተከፍሏል',
    stationLabel: 'ጣቢያ',
    exitTimeLabel: 'የመውጫ ሰዓት',
    driverLabel: 'አሽከርካሪ',
    plateLabel: 'ሰሌዳ ቁጥር',
    feeLabel: 'ክፍያ',
    destinationLabel: 'መድረሻ',
    adminTabTitle: 'አውቶማቲክ የመውጫ ክፍያ ስርዓት',
    dailyIncome: 'የቀኑ የመውጫ ገቢ',
    totalWallets: 'ጠቅላላ የዋሌት ቀሪ ሂሳብ',
    ticketsIssued: 'የተሰጡ ቲኬቶች',
    failedPayments: 'ያልተሳኩ ክፍያዎች',
    refundsLabel: 'ተመላሾች',
    feeRulesTab: 'የመውጫ ክፍያ ህጎች',
    walletsTab: 'የአሽከርካሪ ዋሌቶች',
    ticketsTab: 'ቲኬቶች እና ተመላሾች',
    failedTab: 'ያልተሳኩ ክፍያዎች',
    reportsTab: 'ሪፖርቶች እና CSV',
    exportCsv: 'CSV ሪፖርት አውርድ',
    officeTopUp: 'በጣቢያ ቢሮ ገንዘብ ሙላ',
    refundToWallet: 'ወደ ዋሌት መልስ',
  },
};

export const EXIT_FEE_I18N: Record<LanguageCode, ExitFeeStrings> = {
  ...EXIT_FEE_BASE,
  ti: EXIT_FEE_BASE.en,
  wal: EXIT_FEE_BASE.en,
};

export function getExitFeeStrings(lang?: LanguageCode): ExitFeeStrings {
  return EXIT_FEE_I18N[lang || 'en'] || EXIT_FEE_I18N.en;
}
