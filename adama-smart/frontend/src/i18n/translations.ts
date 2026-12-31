import type { LanguageCode } from '../types';

export interface TranslationBundle {
  brandName: string;
  managingAgencyName: string;
  tagline: string;
  navHome: string;
  navCheckFromHome: string;
  navNews: string;
  navParcels: string;
  navSearch: string;
  navMyTrips: string;
  navStation: string;
  navProfile: string;
  navDriver: string;
  navAdmin: string;
  navControlCenter: string;
  navCompany: string;
  navPolice: string;
  signIn: string;
  signOut: string;
  register: string;
  welcomeHeadline: string;
  welcomeSubhead: string;
  searchPlaceholder: string;
  searchDestination: string;
  allDestinations: string;
  allCompanies: string;
  allStatuses: string;
  popularDestinations: string;
  upcomingDepartures: string;
  liveGateBoard: string;
  announcementsTitle: string;
  stationServices: string;
  quickReportEmergency: string;
  officialFareLabel: string;
  seatsAvailable: string;
  boardingGate: string;
  departureTime: string;
  arrivalTime: string;
  reserveSeat: string;
  trackBus: string;
  payAtStationNote: string;
  officialTariffNotice: string;
  locationUnavailableStale: string;
  gpsActiveLabel: string;
  stationMapTitle: string;
  officialTariffsTitle: string;
  lostFoundTitle: string;
  safetyReportsTitle: string;
  reportOvercharging: string;
  reportStolenVehicle: string;
  reportIncident: string;
  driverPortalTitle: string;
  startTrip: string;
  finishTrip: string;
  shareGpsNow: string;
  verifyTicketBtn: string;
  emergencySosBtn: string;
  sosScreenTitle: string;
  sosConfirmBtn: string;
  sosCancelFalseAlarm: string;
  policeInboxTitle: string;
  acknowledgeSos: string;
  escalateSos: string;
  demoNotice: string;
  languageLabel: string;
  loadingLabel: string;
  emptySchedules: string;
  checkFromHomeTitle: string;
  statusLabels: Record<string, string>;
  newsPortalTitle: string;
  newsPortalSubtitle: string;
  newsFeaturedHeading: string;
  newsLatestHeading: string;
  newsAllCategories: string;
  newsSearchPlaceholder: string;
  newsEmptyTitle: string;
  newsEmptyHint: string;
  newsBackToFeed: string;
  newsRelatedHeading: string;
  newsDocumentsHeading: string;
  newsFareHistoryHeading: string;
  newsOfficialFareBadge: string;
  newsEffectiveDate: string;
  newsPreviousFare: string;
  newsNewFare: string;
  newsApprovedBy: string;
  newsAuthorityRef: string;
  newsPublishedLabel: string;
  newsExpiresLabel: string;
  newsViewAllBtn: string;
  newsReadMoreBtn: string;
  newsCategories: Record<string, string>;
  parcelPortalTitle: string;
  parcelPortalSubtitle: string;
  parcelTrackHeading: string;
  parcelTrackPlaceholder: string;
  parcelTrackBtn: string;
  parcelSendHeading: string;
  parcelMyHeading: string;
  parcelIncomingHeading: string;
  parcelEstimatedPrice: string;
  parcelSubmitBtn: string;
  parcelPayBtn: string;
  parcelEmptyTitle: string;
  parcelEmptyHint: string;
  parcelStatusLabels: Record<string, string>;
  parcelCategories: Record<string, string>;
  parcelSizes: Record<string, string>;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: {
    brandName: 'Adama Smart Station',
    managingAgencyName: 'Adama City Transport Agency',
    tagline: 'Your Station. Your Journey. Your Safety.',
    navHome: 'Home',
    navCheckFromHome: 'Check from Home',
    navNews: 'News',
    navParcels: 'Parcels',
    navSearch: 'Search',
    navMyTrips: 'My Trips',
    navStation: 'Station',
    navProfile: 'Profile',
    navDriver: 'Driver',
    navAdmin: 'Admin',
    navControlCenter: 'Control Center',
    navCompany: 'Company',
    navPolice: 'Police',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    register: 'Create Account',
    welcomeHeadline: 'Adama Intercity Transit, Organized in Real Time',
    welcomeSubhead: 'Search verified departures, check official Adama City Transport Agency fares, locate boarding gates, and track active buses across Oromia.',
    searchPlaceholder: 'Search city, route, or transport company...',
    searchDestination: 'Find Buses',
    allDestinations: 'All Destinations',
    allCompanies: 'All Companies',
    allStatuses: 'All Statuses',
    popularDestinations: 'Popular Routes from Adama',
    upcomingDepartures: 'Departures & Gate Schedule',
    liveGateBoard: 'Live Gate Display Board',
    announcementsTitle: 'Station Announcements',
    stationServices: 'Station Services & Safety',
    quickReportEmergency: 'Report Issue / Safety',
    officialFareLabel: 'Official Fare',
    seatsAvailable: 'seats left',
    boardingGate: 'Gate',
    departureTime: 'Departure',
    arrivalTime: 'Est. Arrival',
    reserveSeat: 'Reserve Seat',
    trackBus: 'Track & Details',
    payAtStationNote: 'Pay at station desk before boarding',
    officialTariffNotice: 'Fares are set by the Adama City Transport Agency and may update per official directives.',
    locationUnavailableStale: 'Location unavailable — last updated',
    gpsActiveLabel: 'Active trip GPS',
    stationMapTitle: 'Indoor Station Map & Facilities',
    officialTariffsTitle: 'Official Tariff Directory',
    lostFoundTitle: 'Lost & Found Luggage',
    safetyReportsTitle: 'Safety, Tariff & Vehicle Reports',
    reportOvercharging: 'Report Fare Overcharging',
    reportStolenVehicle: 'Report Stolen Vehicle',
    reportIncident: 'Report Station Incident',
    driverPortalTitle: 'Driver Operations & Trip Control',
    startTrip: 'Start Assigned Trip',
    finishTrip: 'Complete Arrival',
    shareGpsNow: 'Update GPS Location',
    verifyTicketBtn: 'Verify Boarding Ticket',
    emergencySosBtn: 'EMERGENCY SOS — ALERT CITY POLICE',
    sosScreenTitle: 'Urgent Driver Emergency SOS',
    sosConfirmBtn: 'CONFIRM & SEND SOS NOW',
    sosCancelFalseAlarm: 'Report Safe / False Alarm (Requires Reason)',
    policeInboxTitle: 'City Police Urgent SOS & Investigation Inbox',
    acknowledgeSos: 'Acknowledge Alert',
    escalateSos: 'Escalate Alert',
    demoNotice: 'Demo Environment: Sample Adama Smart Station routes, vehicles, and test accounts are active.',
    languageLabel: 'Language',
    loadingLabel: 'Loading station records...',
    emptySchedules: 'No departures match your current filter.',
    checkFromHomeTitle: 'Check Buses from Home',
    statusLabels: {
      Scheduled: 'Scheduled',
      Boarding: 'Boarding',
      'Boarding Closed': 'Boarding Closed',
      Departed: 'Departed',
      'In Transit': 'In Transit',
      Arrived: 'Arrived',
      Cancelled: 'Cancelled',
      Delayed: 'Delayed',
    },
    newsPortalTitle: 'Official Station News & Public Notices',
    newsPortalSubtitle: 'Verified transport fare directives, route adjustments, bus schedule updates, and Adama Smart Station advisories.',
    newsFeaturedHeading: 'Featured Stories',
    newsLatestHeading: 'Latest Announcements & Updates',
    newsAllCategories: 'All Categories',
    newsSearchPlaceholder: 'Search news, fare directives, routes, or notices...',
    newsEmptyTitle: 'No official news articles have been published yet.',
    newsEmptyHint: 'Published station updates, route notices, and authorized transport fare directives will appear here automatically.',
    newsBackToFeed: 'Back to All News',
    newsRelatedHeading: 'Related Station Updates',
    newsDocumentsHeading: 'Official PDF Documents & Directives',
    newsFareHistoryHeading: 'Official Fare Archive & Previous Records',
    newsOfficialFareBadge: 'Official Adama City Transport Agency Fare Directive',
    newsEffectiveDate: 'Effective Date',
    newsPreviousFare: 'Previous Fare',
    newsNewFare: 'Approved Fare',
    newsApprovedBy: 'Authorized Official',
    newsAuthorityRef: 'Approval Ref',
    newsPublishedLabel: 'Published',
    newsExpiresLabel: 'Valid Until',
    newsViewAllBtn: 'All News',
    newsReadMoreBtn: 'Read Notice',
    newsCategories: {
      'Transport Fare Updates': 'Transport Fare Updates',
      'Station News': 'Station News',
      'Route Updates': 'Route Updates',
      'Bus Schedule Changes': 'Bus Schedule Changes',
      'Service Announcements': 'Service Announcements',
      'Station Rules and Regulations': 'Station Rules and Regulations',
      'Safety and Security Updates': 'Safety and Security Updates',
      'Public Notices': 'Public Notices',
      'Events and Special Announcements': 'Events and Special Announcements',
    },
    parcelPortalTitle: 'Intercity Parcel Delivery & Logistics',
    parcelPortalSubtitle: 'Send packages from Adama across Ethiopia via verified transport companies, with live QR tracking and OTP-verified recipient handover.',
    parcelTrackHeading: 'Track a Package by Tracking ID or QR',
    parcelTrackPlaceholder: 'Enter ADM-PKG-2026-XXXXXX or scan QR...',
    parcelTrackBtn: 'Track Package',
    parcelSendHeading: 'Send a New Parcel',
    parcelMyHeading: 'Sent Packages',
    parcelIncomingHeading: 'Incoming to Me',
    parcelEstimatedPrice: 'Estimated Delivery Price',
    parcelSubmitBtn: 'Submit Delivery Request',
    parcelPayBtn: 'Pay & Generate Receipt',
    parcelEmptyTitle: 'No parcel deliveries recorded yet.',
    parcelEmptyHint: 'Create a parcel delivery request to receive an official tracking number, QR code, and price receipt.',
    parcelStatusLabels: {
      'Request Submitted': 'Request Submitted',
      'Pending Approval': 'Pending Approval',
      Approved: 'Approved',
      'Driver Assigned': 'Driver Assigned',
      'Package Received': 'Package Received',
      'Ready for Transport': 'Ready for Transport',
      'In Transit': 'In Transit',
      'Arrived at Destination': 'Arrived at Destination',
      'Ready for Collection': 'Ready for Collection',
      Delivered: 'Delivered',
      Cancelled: 'Cancelled',
      Delayed: 'Delayed',
      'Reported Missing': 'Reported Missing',
    },
    parcelCategories: {
      'Documents & Letters': 'Documents & Letters',
      Electronics: 'Electronics',
      'Clothing & Textiles': 'Clothing & Textiles',
      'Food & Perishables': 'Food & Perishables',
      'Medical & Supplies': 'Medical & Supplies',
      'Commercial Goods': 'Commercial Goods',
      'Household Items': 'Household Items',
      Other: 'Other',
    },
    parcelSizes: {
      Small: 'Small (Up to 30cm)',
      Medium: 'Medium (Box / Bag)',
      Large: 'Large (Carton / Sack)',
      'Extra Large': 'Extra Large (Bulk Cargo)',
    },
  },
  om: {
    brandName: 'Buufata Ammayyaa Adaamaa',
    managingAgencyName: 'Ejensii Geejjiba Magaalaa Adaamaa',
    tagline: 'Buufata Keessan. Imala Keessan. Nageenya Keessan.',
    navHome: 'Mana',
    navCheckFromHome: 'Manarraa Ilaali',
    navNews: 'Oduu',
    navParcels: 'Ergaa',
    navSearch: 'Barbaadi',
    navMyTrips: 'Imala Koo',
    navStation: 'Buufata',
    navProfile: 'Eenyummaa',
    navDriver: 'Konkolaachisaa',
    navAdmin: 'Bulchiinsa',
    navControlCenter: 'Wiirtuu To’annoo',
    navCompany: 'Waldaa',
    navPolice: 'Poolisii',
    signIn: 'Seeni',
    signOut: 'Bahi',
    register: 'Galmaa’i',
    welcomeHeadline: 'Tajaajila Geejjibaa Adaamaa Yeroo Dhugaan Qindaa’e',
    welcomeSubhead: 'Imala mirkanaa’e barbaadi, gatii seeraa Ejensii Geejjiba Magaalaa Adaamaa ilaali, karra itti seentu argadhu, akkasumas imala hordofi.',
    searchPlaceholder: 'Magaalaa, daandii, ykn waldaa geejjibaa barbaadi...',
    searchDestination: 'Konkolaataa Barbaadi',
    allDestinations: 'Bakka Hunda',
    allCompanies: 'Waldaalee Hunda',
    allStatuses: 'Haala Hunda',
    popularDestinations: 'Daandiiwwan Adaamaa Irraa Ka’an',
    upcomingDepartures: 'Sagantaa Ka’umsaa fi Karraa',
    liveGateBoard: 'Gabatee Karraa Kallattii',
    announcementsTitle: 'Beeksisa Buufataa',
    stationServices: 'Tajaajila Buufataa fi Nageenya',
    quickReportEmergency: 'Rakkoo / Nageenya Gabaasi',
    officialFareLabel: 'Gatii Seeraa',
    seatsAvailable: 'teessoon hafe',
    boardingGate: 'Karra',
    departureTime: 'Yeroo Ka’umsaa',
    arrivalTime: 'Yeroo Ga’umsaa',
    reserveSeat: 'Teessoo Qabadhu',
    trackBus: 'Hordofi & Bal’ina',
    payAtStationNote: 'Yeroo yaabbattu buufatatti kaffali',
    officialTariffNotice: 'Gatiin geejjibaa Ejensii Geejjiba Magaalaa Adaamaatiin kan murtaa’u yoo ta’u haala seeraan jijjiiramuu danda’a.',
    locationUnavailableStale: 'Bakki ammaa hin argamne — yeroo dhumaa kan haaromfame',
    gpsActiveLabel: 'GPS imalaa hojii irra jira',
    stationMapTitle: 'Kaartaa Keessoo Buufataa',
    officialTariffsTitle: 'Tarreeffama Gatii Seeraa',
    lostFoundTitle: 'Meeshaa Badee fi Argame',
    safetyReportsTitle: 'Gabaasa Nageenyaa fi Gatii',
    reportOvercharging: 'Gatii Dabalaa Gabaasi',
    reportStolenVehicle: 'Konkolaataa Hatame Gabaasi',
    reportIncident: 'Rakkoo Buufataa Gabaasi',
    driverPortalTitle: 'To’annoo Imala Konkolaachisaa',
    startTrip: 'Imala Jalqabi',
    finishTrip: 'Ga’umsa Xumuri',
    shareGpsNow: 'Bakka GPS Haaromsi',
    verifyTicketBtn: 'Tikeetii Mirkaneessi',
    emergencySosBtn: 'BALAA TASAA SOS — POOLISII MAGAALAA BEEKSISI',
    sosScreenTitle: 'Iyyannoo Balaa Tasaa Konkolaachisaa (SOS)',
    sosConfirmBtn: 'MIRKANEESSI — SOS AMMA ERGI',
    sosCancelFalseAlarm: 'Nageenyaa / Dogoggora (Sababa Barbaachisa)',
    policeInboxTitle: 'Saanduqni Balaa Tasaa SOS fi Qorannoo Poolisii',
    acknowledgeSos: 'Iyyannoo Fudhadhu',
    escalateSos: 'Sadarkaa Ol Guddisi',
    demoNotice: 'Haala Yaalii (Demo): Daandiiwwanii fi herregni yaalii Buufata Adaamaa hojii irra jiru.',
    languageLabel: 'Afaan',
    loadingLabel: 'Odeeffannoon fe’amaa jira...',
    emptySchedules: 'Sagantaan filannoo keessaniin walsimu hin argamne.',
    checkFromHomeTitle: 'Manarraa Konkolaataa Ilaali',
    statusLabels: {
      Scheduled: 'Saganteeffame',
      Boarding: 'Yaabbachaa Jira',
      'Boarding Closed': 'Yaabbachuun Cufame',
      Departed: 'Ka’eera',
      'In Transit': 'Daandii Irra Jira',
      Arrived: 'Ga’eera',
      Cancelled: 'Haqame',
      Delayed: 'Turfame',
    },
    newsPortalTitle: 'Oduu fi Beeksisa Seeraa Buufata Adaamaa',
    newsPortalSubtitle: 'Fooyya’iinsa gatii geejjibaa mirkanaa’e, jijjiirama daandii fi sagantaa, akkasumas beeksisa uummataa.',
    newsFeaturedHeading: 'Oduuwwan Ijoo',
    newsLatestHeading: 'Beeksisawwan Haaraa',
    newsAllCategories: 'Ramaddii Hunda',
    newsSearchPlaceholder: 'Oduu, gatii geejjibaa, daandii, ykn beeksisa barbaadi...',
    newsEmptyTitle: 'Oduun ykn beeksisni seeraa ammaaf hin maxxanfamne.',
    newsEmptyHint: 'Beeksisawwan buufataa fi murtoon gatii geejjibaa yeroo maxxanfaman kallattiin asitti mul’atu.',
    newsBackToFeed: 'Gara Oduu Hundaatti Deebi’i',
    newsRelatedHeading: 'Oduuwwan Walqabatan',
    newsDocumentsHeading: 'Sanadoota PDF Seeraa',
    newsFareHistoryHeading: 'Galmee Seenaa Gatii Geejjibaa',
    newsOfficialFareBadge: 'Murtoo Gatii Ejensii Geejjiba Magaalaa Adaamaa',
    newsEffectiveDate: 'Guyyaa Itti Hojiirra Oolu',
    newsPreviousFare: 'Gatii Duraanii',
    newsNewFare: 'Gatii Haaraa',
    newsApprovedBy: 'Qaama Mirkaneesse',
    newsAuthorityRef: 'Lakkoofsa Murtoo',
    newsPublishedLabel: 'Kan Maxxanfame',
    newsExpiresLabel: 'Hanga',
    newsViewAllBtn: 'Oduu Hunda',
    newsReadMoreBtn: 'Dubbisi',
    newsCategories: {
      'Transport Fare Updates': 'Fooyya’iinsa Gatii Geejjibaa',
      'Station News': 'Oduu Buufataa',
      'Route Updates': 'Oduu Daandii',
      'Bus Schedule Changes': 'Jijjiirama Sagantaa Konkolaataa',
      'Service Announcements': 'Beeksisa Tajaajilaa',
      'Station Rules and Regulations': 'Seera fi Qajeelfama Buufataa',
      'Safety and Security Updates': 'Oduu Nageenyaa fi Tikummaa',
      'Public Notices': 'Beeksisa Uummataa',
      'Events and Special Announcements': 'Sagantaalee fi Beeksisa Addaa',
    },
    parcelPortalTitle: 'Tajaajila Ergaa fi Loojistikii Magaalota Jidduu',
    parcelPortalSubtitle: 'Adaamaa irraa gara magaalota Itoophiyaa hundaatti waldaalee geejjibaa mirkanaa’aniin ergaa ergaa, koodii QR fi mirkaneessa OTPtiin hordofaa.',
    parcelTrackHeading: 'Lakkoofsa Hordoffii ykn QRtiin Ergaa Hordofi',
    parcelTrackPlaceholder: 'ADM-PKG-2026-XXXXXX galchi ykn QR skaan godhi...',
    parcelTrackBtn: 'Ergaa Hordofi',
    parcelSendHeading: 'Ergaa Haaraa Ergi',
    parcelMyHeading: 'Ergaawwan Ani Erge',
    parcelIncomingHeading: 'Ergaawwan Naaf Dhufan',
    parcelEstimatedPrice: 'Tilmaama Kaffaltii Ergaa',
    parcelSubmitBtn: 'Gaaffii Ergaa Galchi',
    parcelPayBtn: 'Kaffali & Nagahee Argadhu',
    parcelEmptyTitle: 'Galmeen ergaa ammaaf hin jiru.',
    parcelEmptyHint: 'Lakkoofsa hordoffii fi koodii QR argachuuf gaaffii ergaa haaraa galchaa.',
    parcelStatusLabels: {
      'Request Submitted': 'Gaaffiin Dhiyaate',
      'Pending Approval': 'Mirkaneessa Eegaa Jira',
      Approved: 'Mirkanaa’e',
      'Driver Assigned': 'Konkolaachisaan Ramadame',
      'Package Received': 'Buufatatti Fudhatame',
      'Ready for Transport': 'Geejjibaaf Qophii',
      'In Transit': 'Daandii Irra Jira',
      'Arrived at Destination': 'Bakka Ga’umsaa Ga’e',
      'Ready for Collection': 'Fudhannaaf Qophii',
      Delivered: 'Fudhatameera (Xumurame)',
      Cancelled: 'Haqame',
      Delayed: 'Turfame',
      'Reported Missing': 'Baduun Gabaafame',
    },
    parcelCategories: {
      'Documents & Letters': 'Sanadoota fi Xalayaa',
      Electronics: 'Elektirooniksii',
      'Clothing & Textiles': 'Uffataa fi Huccuu',
      'Food & Perishables': 'Nyaataa fi Meeshaalee Saffisaan Badan',
      'Medical & Supplies': 'Qorichaa fi Meeshaa Yaalaa',
      'Commercial Goods': 'Meeshaalee Daldalaa',
      'Household Items': 'Meeshaalee Manaa',
      Other: 'Kan Biroo',
    },
    parcelSizes: {
      Small: 'Xiqqaa (Hanga 30cm)',
      Medium: 'Giddugaleessa (Boorsaa / Kaartoonii)',
      Large: 'Guddaa (Kaartoonii Guddaa)',
      'Extra Large': 'Baay’ee Guddaa (Fe’umsa Guddaa)',
    },
  },
  am: {
    brandName: 'አዳማ ስማርት ጣቢያ',
    managingAgencyName: 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ',
    tagline: 'ጣቢያዎ። ጉዞዎ። ደህንነትዎ።',
    navHome: 'መነሻ',
    navCheckFromHome: 'ከቤት ይመልከቱ',
    navNews: 'ዜና',
    navParcels: 'እሽግ',
    navSearch: 'ፈልግ',
    navMyTrips: 'ጉዞዎቼ',
    navStation: 'ጣቢያ',
    navProfile: 'መገለጫ',
    navDriver: 'አሽከርካሪ',
    navAdmin: 'አስተዳደር',
    navControlCenter: 'መቆጣጠሪያ ማዕከል',
    navCompany: 'ማህበር',
    navPolice: 'ፖሊስ',
    signIn: 'ግባ',
    signOut: 'ውጣ',
    register: 'መለያ ፍጠር',
    welcomeHeadline: 'የአዳማ ዘመናዊ የትራንስፖርት አገልግሎት በቀጥታ መረጃ',
    welcomeSubhead: 'የተረጋገጡ ጉዞዎችን ይፈልጉ፣ ህጋዊ ታሪፎችን ይመልከቱ፣ የመሳፈሪያ በሮችን ያግኙ፣ እና ንቁ አውቶቡሶችን ይከታተሉ።',
    searchPlaceholder: 'ከተማ፣ መስመር ወይም የትራንስፖርት ማህበር ይፈልጉ...',
    searchDestination: 'አውቶቡስ ፈልግ',
    allDestinations: 'ሁሉም መዳረሻዎች',
    allCompanies: 'ሁሉም ማህበራት',
    allStatuses: 'ሁሉም ሁኔታዎች',
    popularDestinations: 'ከአዳማ የሚነሱ ዋና መስመሮች',
    upcomingDepartures: 'የመነሻ ሰዓት እና የበር መርሃ ግብር',
    liveGateBoard: 'ቀጥታ የመሳፈሪያ በር ሰሌዳ',
    announcementsTitle: 'የጣቢያ ማስታወቂያዎች',
    stationServices: 'የጣቢያ አገልግሎቶች እና ደህንነት',
    quickReportEmergency: 'ችግር / ደህንነት ሪፖርት አድርግ',
    officialFareLabel: 'ህጋዊ ታሪፍ',
    seatsAvailable: 'ወንበሮች ቀርተዋል',
    boardingGate: 'በር',
    departureTime: 'መነሻ ሰዓት',
    arrivalTime: 'የመድረሻ ግምት',
    reserveSeat: 'ወንበር ያዝ',
    trackBus: 'ተከታተል እና ዝርዝር',
    payAtStationNote: 'ከመሳፈርዎ በፊት በጣቢያው ዴስክ ይክፈሉ',
    officialTariffNotice: 'ታሪፎች በአዳማ ከተማ ትራንስፖርት ኤጀንሲ የተወሰኑ ሲሆኑ በይፋዊ መመሪያ ሊሻሻሉ ይችላሉ።',
    locationUnavailableStale: 'መገኛ አይገኝም — ለመጨረሻ ጊዜ የታደሰው',
    gpsActiveLabel: 'ንቁ የጉዞ GPS',
    stationMapTitle: 'የጣቢያ የውስጥ ካርታ እና አገልግሎቶች',
    officialTariffsTitle: 'ህጋዊ የታሪፍ ማውጫ',
    lostFoundTitle: 'የጠፉ እና የተገኙ ዕቃዎች',
    safetyReportsTitle: 'የደህንነት፣ የታሪፍ እና የተሽከርካሪ ሪፖርቶች',
    reportOvercharging: 'ከታሪፍ በላይ ክፍያ ሪፖርት አድርግ',
    reportStolenVehicle: 'የተሰረቀ ተሽከርካሪ ሪፖርት አድርግ',
    reportIncident: 'የጣቢያ ችግር ሪፖርት አድርግ',
    driverPortalTitle: 'የአሽከርካሪ ጉዞ መቆጣጠሪያ',
    startTrip: 'የተመደበውን ጉዞ ጀምር',
    finishTrip: 'መድረስን አጠናቅቅ',
    shareGpsNow: 'GPS መገኛ አድስ',
    verifyTicketBtn: 'ቲኬት አረጋግጥ',
    emergencySosBtn: 'የአደጋ ጊዜ SOS — ለከተማ ፖሊስ አሳውቅ',
    sosScreenTitle: 'አስቸኳይ የአሽከርካሪ የአደጋ ጊዜ SOS',
    sosConfirmBtn: 'አረጋግጥ እና SOS አሁን ላክ',
    sosCancelFalseAlarm: 'ደህና ነኝ / በስህተት (ምክንያት ያስፈልጋል)',
    policeInboxTitle: 'የከተማ ፖሊስ አስቸኳይ SOS እና የምርመራ ገቢ መልዕክት',
    acknowledgeSos: 'ማንቂያውን ተቀበል',
    escalateSos: 'ደረጃ ከፍ አድርግ',
    demoNotice: 'የሙከራ አካባቢ (Demo): የአዳማ ስማርት ጣቢያ ናሙና መስመሮች እና የሙከራ መለያዎች ንቁ ናቸው።',
    languageLabel: 'ቋንቋ',
    loadingLabel: 'መረጃ በመጫን ላይ...',
    emptySchedules: 'ከምርጫዎ ጋር የሚስማማ መርሃ ግብር አልተገኘም።',
    checkFromHomeTitle: 'ከቤት ሆነው አውቶቡሶችን ይመልከቱ',
    statusLabels: {
      Scheduled: 'ተመዝግቧል',
      Boarding: 'በመሳፈር ላይ',
      'Boarding Closed': 'መሳፈር ተዘግቷል',
      Departed: 'ተነስቷል',
      'In Transit': 'በጉዞ ላይ',
      Arrived: 'ደርሷል',
      Cancelled: 'ተሰርዟል',
      Delayed: 'ዘግይቷል',
    },
    newsPortalTitle: 'የአዳማ ጣቢያ ይፋዊ ዜናዎች እና ማስታወቂያዎች',
    newsPortalSubtitle: 'በባለስልጣን የተረጋገጡ የትራንስፖርት ታሪፍ ማሻሻያዎች፣ የመስመር ለውጦች፣ የመርሃ ግብር መረጃዎች እና የጣቢያ ማስታወቂያዎች።',
    newsFeaturedHeading: 'ዋና ዋና ዜናዎች',
    newsLatestHeading: 'የቅርብ ጊዜ ማስታወቂያዎች',
    newsAllCategories: 'ሁሉም ምድቦች',
    newsSearchPlaceholder: 'ዜና፣ ታሪፍ፣ መስመር ወይም ማስታወቂያ ይፈልጉ...',
    newsEmptyTitle: 'እስካሁን ይፋዊ ዜናዎች ወይም ማስታወቂያዎች አልተለጠፉም።',
    newsEmptyHint: 'አስተዳዳሪዎች የጣቢያ ዜናዎችን እና ህጋዊ የታሪፍ ማሻሻያዎችን ሲያትሙ በቀጥታ እዚህ ይታያሉ።',
    newsBackToFeed: 'ወደ ሁሉም ዜናዎች ተመለስ',
    newsRelatedHeading: 'ተዛማጅ የጣቢያ መረጃዎች',
    newsDocumentsHeading: 'ይፋዊ የPDF ሰነዶች እና መመሪያዎች',
    newsFareHistoryHeading: 'የቀድሞ የታሪፍ መዝገብ እና ታሪክ',
    newsOfficialFareBadge: 'ይፋዊ የአዳማ ከተማ ትራንስፖርት ኤጀንሲ ታሪፍ መመሪያ',
    newsEffectiveDate: 'ተፈጻሚ የሚሆንበት ቀን',
    newsPreviousFare: 'የቀድሞ ታሪፍ',
    newsNewFare: 'አዲስ የጸደቀ ታሪፍ',
    newsApprovedBy: 'ያጸደቀው ባለስልጣን',
    newsAuthorityRef: 'የማረጋገጫ ቁጥር',
    newsPublishedLabel: 'የታተመበት ቀን',
    newsExpiresLabel: 'የሚያበቃበት ቀን',
    newsViewAllBtn: 'ሁሉም ዜናዎች',
    newsReadMoreBtn: 'ሙሉውን ያንብቡ',
    newsCategories: {
      'Transport Fare Updates': 'የትራንስፖርት ታሪፍ ማሻሻያዎች',
      'Station News': 'የጣቢያ ዜናዎች',
      'Route Updates': 'የመስመር መረጃዎች',
      'Bus Schedule Changes': 'የአውቶቡስ መርሃ ግብር ለውጦች',
      'Service Announcements': 'የአገልግሎት ማስታወቂያዎች',
      'Station Rules and Regulations': 'የጣቢያ ህጎች እና ደንቦች',
      'Safety and Security Updates': 'የደህንነት እና የጸጥታ መረጃዎች',
      'Public Notices': 'የህዝብ ማስታወቂያዎች',
      'Events and Special Announcements': 'ዝግጅቶች እና ልዩ ማስታወቂያዎች',
    },
    parcelPortalTitle: 'የከተማ ለከተማ እሽግ እና ሎጂስቲክስ አገልግሎት',
    parcelPortalSubtitle: 'ከአዳማ ወደ ተለያዩ የኢትዮጵያ ከተሞች በተረጋገጡ የትራንስፖርት ማህበራት እሽጎችን ይላኩ፣ በQR ይከታተሉ እና በOTP አረጋግጠው ያስረክቡ።',
    parcelTrackHeading: 'በመከታተያ ቁጥር ወይም QR እሽግ ይፈልጉ',
    parcelTrackPlaceholder: 'ADM-PKG-2026-XXXXXX ያስገቡ ወይም QR ይቃኙ...',
    parcelTrackBtn: 'እሽግ ፈልግ',
    parcelSendHeading: 'አዲስ እሽግ ላክ',
    parcelMyHeading: 'የላኩት እሽጎች',
    parcelIncomingHeading: 'ወደ እኔ የሚመጡ',
    parcelEstimatedPrice: 'የሚገመት የመላኪያ ዋጋ',
    parcelSubmitBtn: 'የመላኪያ ጥያቄ አስገባ',
    parcelPayBtn: 'ክፍያ ፈጽም እና ደረሰኝ ውሰድ',
    parcelEmptyTitle: 'እስካሁን የተመዘገበ የእሽግ መላኪያ የለም።',
    parcelEmptyHint: 'ልዩ የመከታተያ ቁጥር እና QR ኮድ ለማግኘት አዲስ የእሽግ መላኪያ ጥያቄ ያስገቡ።',
    parcelStatusLabels: {
      'Request Submitted': 'ጥያቄ ቀርቧል',
      'Pending Approval': 'ማረጋገጫ በመጠባበቅ ላይ',
      Approved: 'ጸድቋል',
      'Driver Assigned': 'አሽከርካሪ ተመድቧል',
      'Package Received': 'በአዳማ ጣቢያ ተረክቧል',
      'Ready for Transport': 'ለጉዞ ዝግጁ ነው',
      'In Transit': 'በመንገድ ላይ ነው',
      'Arrived at Destination': 'መዳረሻ ደርሷል',
      'Ready for Collection': 'ለመረከብ ዝግጁ ነው',
      Delivered: 'ለተቀባይ ተረክቧል',
      Cancelled: 'ተሰርዟል',
      Delayed: 'ዘግይቷል',
      'Reported Missing': 'መጥፋቱ ሪፖርት ተደርጓል',
    },
    parcelCategories: {
      'Documents & Letters': 'ሰነዶች እና ደብዳቤዎች',
      Electronics: 'ኤሌክትሮኒክስ',
      'Clothing & Textiles': 'ልብስ እና ጨርቃጨርቅ',
      'Food & Perishables': 'ምግብ እና በቀላሉ የሚበላሹ',
      'Medical & Supplies': 'መድሃኒት እና የህክምና ቁሳቁስ',
      'Commercial Goods': 'የንግድ ዕቃዎች',
      'Household Items': 'የቤት ዕቃዎች',
      Other: 'ሌላ',
    },
    parcelSizes: {
      Small: 'ትንሽ (እስከ 30 ሴ.ሜ)',
      Medium: 'መካከለኛ (ቦርሳ / ካርቶን)',
      Large: 'ትልቅ (ትልቅ ካርቶን)',
      'Extra Large': 'በጣም ትልቅ (ከፍተኛ ጭነት)',
    },
  },
  // Tigrinya (ti): Hand-written base falls back to English; machine translation runs server-side via /api/translate.
  ti: {
    brandName: 'Adama Smart Station',
    managingAgencyName: 'Adama City Transport Agency',
    tagline: 'Your Station. Your Journey. Your Safety.',
    navHome: 'Home',
    navCheckFromHome: 'Check from Home',
    navNews: 'News',
    navParcels: 'Parcels',
    navSearch: 'Search',
    navMyTrips: 'My Trips',
    navStation: 'Station',
    navProfile: 'Profile',
    navDriver: 'Driver',
    navAdmin: 'Admin',
    navControlCenter: 'Control Center',
    navCompany: 'Company',
    navPolice: 'Police',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    register: 'Create Account',
    welcomeHeadline: 'Adama Intercity Transit, Organized in Real Time',
    welcomeSubhead: 'Search verified departures, check official Adama City Transport Agency fares, locate boarding gates, and track active buses across Oromia.',
    searchPlaceholder: 'Search city, route, or transport company...',
    searchDestination: 'Find Buses',
    allDestinations: 'All Destinations',
    allCompanies: 'All Companies',
    allStatuses: 'All Statuses',
    popularDestinations: 'Popular Routes from Adama',
    upcomingDepartures: 'Departures & Gate Schedule',
    liveGateBoard: 'Live Gate Display Board',
    announcementsTitle: 'Station Announcements',
    stationServices: 'Station Services & Safety',
    quickReportEmergency: 'Report Issue / Safety',
    officialFareLabel: 'Official Fare',
    seatsAvailable: 'seats left',
    boardingGate: 'Gate',
    departureTime: 'Departure',
    arrivalTime: 'Est. Arrival',
    reserveSeat: 'Reserve Seat',
    trackBus: 'Track & Details',
    payAtStationNote: 'Pay at station desk before boarding',
    officialTariffNotice: 'Fares are set by the Adama City Transport Agency and may update per official directives.',
    locationUnavailableStale: 'Location unavailable — last updated',
    gpsActiveLabel: 'Active trip GPS',
    stationMapTitle: 'Indoor Station Map & Facilities',
    officialTariffsTitle: 'Official Tariff Directory',
    lostFoundTitle: 'Lost & Found Luggage',
    safetyReportsTitle: 'Safety, Tariff & Vehicle Reports',
    reportOvercharging: 'Report Fare Overcharging',
    reportStolenVehicle: 'Report Stolen Vehicle',
    reportIncident: 'Report Station Incident',
    driverPortalTitle: 'Driver Operations & Trip Control',
    startTrip: 'Start Assigned Trip',
    finishTrip: 'Complete Arrival',
    shareGpsNow: 'Update GPS Location',
    verifyTicketBtn: 'Verify Boarding Ticket',
    emergencySosBtn: 'EMERGENCY SOS — ALERT CITY POLICE',
    sosScreenTitle: 'Urgent Driver Emergency SOS',
    sosConfirmBtn: 'CONFIRM & SEND SOS NOW',
    sosCancelFalseAlarm: 'Report Safe / False Alarm (Requires Reason)',
    policeInboxTitle: 'City Police Urgent SOS & Investigation Inbox',
    acknowledgeSos: 'Acknowledge Alert',
    escalateSos: 'Escalate Alert',
    demoNotice: 'Demo Environment: Sample Adama Smart Station routes, vehicles, and test accounts are active.',
    languageLabel: 'Language',
    loadingLabel: 'Loading station records...',
    emptySchedules: 'No departures match your current filter.',
    checkFromHomeTitle: 'Check Buses from Home',
    statusLabels: {
      Scheduled: 'Scheduled',
      Boarding: 'Boarding',
      'Boarding Closed': 'Boarding Closed',
      Departed: 'Departed',
      'In Transit': 'In Transit',
      Arrived: 'Arrived',
      Cancelled: 'Cancelled',
      Delayed: 'Delayed',
    },
    newsPortalTitle: 'Official Station News & Public Notices',
    newsPortalSubtitle: 'Verified transport fare directives, route adjustments, bus schedule updates, and Adama Smart Station advisories.',
    newsFeaturedHeading: 'Featured Stories',
    newsLatestHeading: 'Latest Announcements & Updates',
    newsAllCategories: 'All Categories',
    newsSearchPlaceholder: 'Search news, fare directives, routes, or notices...',
    newsEmptyTitle: 'No official news articles have been published yet.',
    newsEmptyHint: 'Published station updates, route notices, and authorized transport fare directives will appear here automatically.',
    newsBackToFeed: 'Back to All News',
    newsRelatedHeading: 'Related Station Updates',
    newsDocumentsHeading: 'Official PDF Documents & Directives',
    newsFareHistoryHeading: 'Official Fare Archive & Previous Records',
    newsOfficialFareBadge: 'Official Adama City Transport Agency Fare Directive',
    newsEffectiveDate: 'Effective Date',
    newsPreviousFare: 'Previous Fare',
    newsNewFare: 'Approved Fare',
    newsApprovedBy: 'Authorized Official',
    newsAuthorityRef: 'Approval Ref',
    newsPublishedLabel: 'Published',
    newsExpiresLabel: 'Valid Until',
    newsViewAllBtn: 'All News',
    newsReadMoreBtn: 'Read Notice',
    newsCategories: {
      'Transport Fare Updates': 'Transport Fare Updates',
      'Station News': 'Station News',
      'Route Updates': 'Route Updates',
      'Bus Schedule Changes': 'Bus Schedule Changes',
      'Service Announcements': 'Service Announcements',
      'Station Rules and Regulations': 'Station Rules and Regulations',
      'Safety and Security Updates': 'Safety and Security Updates',
      'Public Notices': 'Public Notices',
      'Events and Special Announcements': 'Events and Special Announcements',
    },
    parcelPortalTitle: 'Intercity Parcel Delivery & Logistics',
    parcelPortalSubtitle: 'Send packages from Adama across Ethiopia via verified transport companies, with live QR tracking and OTP-verified recipient handover.',
    parcelTrackHeading: 'Track a Package by Tracking ID or QR',
    parcelTrackPlaceholder: 'Enter ADM-PKG-2026-XXXXXX or scan QR...',
    parcelTrackBtn: 'Track Package',
    parcelSendHeading: 'Send a New Parcel',
    parcelMyHeading: 'Sent Packages',
    parcelIncomingHeading: 'Incoming to Me',
    parcelEstimatedPrice: 'Estimated Delivery Price',
    parcelSubmitBtn: 'Submit Delivery Request',
    parcelPayBtn: 'Pay & Generate Receipt',
    parcelEmptyTitle: 'No parcel deliveries recorded yet.',
    parcelEmptyHint: 'Create a parcel delivery request to receive an official tracking number, QR code, and price receipt.',
    parcelStatusLabels: {
      'Request Submitted': 'Request Submitted',
      'Pending Approval': 'Pending Approval',
      Approved: 'Approved',
      'Driver Assigned': 'Driver Assigned',
      'Package Received': 'Package Received',
      'Ready for Transport': 'Ready for Transport',
      'In Transit': 'In Transit',
      'Arrived at Destination': 'Arrived at Destination',
      'Ready for Collection': 'Ready for Collection',
      Delivered: 'Delivered',
      Cancelled: 'Cancelled',
      Delayed: 'Delayed',
      'Reported Missing': 'Reported Missing',
    },
    parcelCategories: {
      'Documents & Letters': 'Documents & Letters',
      Electronics: 'Electronics',
      'Clothing & Textiles': 'Clothing & Textiles',
      'Food & Perishables': 'Food & Perishables',
      'Medical & Supplies': 'Medical & Supplies',
      'Commercial Goods': 'Commercial Goods',
      'Household Items': 'Household Items',
      Other: 'Other',
    },
    parcelSizes: {
      Small: 'Small (Up to 30cm)',
      Medium: 'Medium (Box / Bag)',
      Large: 'Large (Carton / Sack)',
      'Extra Large': 'Extra Large (Bulk Cargo)',
    },
  },
  // Wolaytta (wal): Native review required on EVERY line below.
  // Empty strings ('') automatically display the matching English text via getTranslations('wal').
  wal: {
    brandName: 'Adaama Smart Station', // [NEEDS NATIVE CHECK]
    managingAgencyName: '', // [NEEDS NATIVE CHECK]
    tagline: '', // [NEEDS NATIVE CHECK]
    // --- Main menu ---
    navHome: 'Soo', // [NEEDS NATIVE CHECK]
    navCheckFromHome: 'Sooppe Xeella', // [NEEDS NATIVE CHECK]
    navNews: 'Oduwaa', // [NEEDS NATIVE CHECK]
    navParcels: '', // [NEEDS NATIVE CHECK]
    navSearch: 'Koyya', // [NEEDS NATIVE CHECK]
    navMyTrips: '', // [NEEDS NATIVE CHECK]
    navStation: 'Isiteshiniya', // [NEEDS NATIVE CHECK]
    navProfile: 'Ta Meziya', // [NEEDS NATIVE CHECK]
    navDriver: '', // [NEEDS NATIVE CHECK]
    navAdmin: '', // [NEEDS NATIVE CHECK]
    navControlCenter: '', // [NEEDS NATIVE CHECK]
    navCompany: '', // [NEEDS NATIVE CHECK]
    navPolice: '', // [NEEDS NATIVE CHECK]
    signIn: 'Gelite', // [NEEDS NATIVE CHECK]
    signOut: 'Kiyite', // [NEEDS NATIVE CHECK]
    register: '', // [NEEDS NATIVE CHECK]
    // --- Home & search ---
    welcomeHeadline: '', // [NEEDS NATIVE CHECK]
    welcomeSubhead: '', // [NEEDS NATIVE CHECK]
    searchPlaceholder: 'Katamaa, ogiyaa woy kubaniyaa koyya...', // [NEEDS NATIVE CHECK]
    searchDestination: 'Kaamiya Koyya', // [NEEDS NATIVE CHECK]
    allDestinations: 'Ubbaba Biittaa', // [NEEDS NATIVE CHECK]
    allCompanies: '', // [NEEDS NATIVE CHECK]
    allStatuses: '', // [NEEDS NATIVE CHECK]
    popularDestinations: '', // [NEEDS NATIVE CHECK]
    // --- Available minibuses & departures ---
    upcomingDepartures: '', // [NEEDS NATIVE CHECK]
    liveGateBoard: '', // [NEEDS NATIVE CHECK]
    announcementsTitle: 'Erissuwaa', // [NEEDS NATIVE CHECK]
    stationServices: '', // [NEEDS NATIVE CHECK]
    quickReportEmergency: 'Metuwaa Oduwaa', // [NEEDS NATIVE CHECK]
    // --- Fares ---
    officialFareLabel: 'Wogaa Gatiya', // [NEEDS NATIVE CHECK]
    seatsAvailable: 'attida oyddiya', // [NEEDS NATIVE CHECK]
    boardingGate: 'Penggiya', // [NEEDS NATIVE CHECK]
    departureTime: 'Kiyiyo Saatiya', // [NEEDS NATIVE CHECK]
    arrivalTime: '', // [NEEDS NATIVE CHECK]
    reserveSeat: '', // [NEEDS NATIVE CHECK]
    trackBus: '', // [NEEDS NATIVE CHECK]
    payAtStationNote: '', // [NEEDS NATIVE CHECK]
    officialTariffNotice: '', // [NEEDS NATIVE CHECK]
    locationUnavailableStale: '', // [NEEDS NATIVE CHECK]
    gpsActiveLabel: '', // [NEEDS NATIVE CHECK]
    stationMapTitle: '', // [NEEDS NATIVE CHECK]
    officialTariffsTitle: 'Wogaa Gatiyaa Xaafuwaa', // [NEEDS NATIVE CHECK]
    lostFoundTitle: '', // [NEEDS NATIVE CHECK]
    // --- Report-a-problem form ---
    safetyReportsTitle: 'Metuwaa Oduwaa', // [NEEDS NATIVE CHECK]
    reportOvercharging: 'Daro Gatiyaa Oduwaa', // [NEEDS NATIVE CHECK]
    reportStolenVehicle: '', // [NEEDS NATIVE CHECK]
    reportIncident: 'Metuwaa Oduwaa', // [NEEDS NATIVE CHECK]
    driverPortalTitle: '', // [NEEDS NATIVE CHECK]
    startTrip: '', // [NEEDS NATIVE CHECK]
    finishTrip: '', // [NEEDS NATIVE CHECK]
    shareGpsNow: '', // [NEEDS NATIVE CHECK]
    verifyTicketBtn: '', // [NEEDS NATIVE CHECK]
    emergencySosBtn: '', // [NEEDS NATIVE CHECK]
    sosScreenTitle: '', // [NEEDS NATIVE CHECK]
    sosConfirmBtn: '', // [NEEDS NATIVE CHECK]
    sosCancelFalseAlarm: '', // [NEEDS NATIVE CHECK]
    policeInboxTitle: '', // [NEEDS NATIVE CHECK]
    acknowledgeSos: '', // [NEEDS NATIVE CHECK]
    escalateSos: '', // [NEEDS NATIVE CHECK]
    demoNotice: '', // [NEEDS NATIVE CHECK]
    languageLabel: 'Qaalaa', // [NEEDS NATIVE CHECK]
    loadingLabel: '', // [NEEDS NATIVE CHECK]
    emptySchedules: '', // [NEEDS NATIVE CHECK]
    checkFromHomeTitle: 'Sooppe Kaamiya Xeella', // [NEEDS NATIVE CHECK]
    statusLabels: {
      Scheduled: '', // [NEEDS NATIVE CHECK]
      Boarding: '', // [NEEDS NATIVE CHECK]
      'Boarding Closed': '', // [NEEDS NATIVE CHECK]
      Departed: '', // [NEEDS NATIVE CHECK]
      'In Transit': '', // [NEEDS NATIVE CHECK]
      Arrived: '', // [NEEDS NATIVE CHECK]
      Cancelled: '', // [NEEDS NATIVE CHECK]
      Delayed: '', // [NEEDS NATIVE CHECK]
    },
    // --- News ---
    newsPortalTitle: 'Isiteshiniya Oduwaa', // [NEEDS NATIVE CHECK]
    newsPortalSubtitle: '', // [NEEDS NATIVE CHECK]
    newsFeaturedHeading: '', // [NEEDS NATIVE CHECK]
    newsLatestHeading: 'Ooratta Oduwaa', // [NEEDS NATIVE CHECK]
    newsAllCategories: '', // [NEEDS NATIVE CHECK]
    newsSearchPlaceholder: 'Oduwaa koyya...', // [NEEDS NATIVE CHECK]
    newsEmptyTitle: '', // [NEEDS NATIVE CHECK]
    newsEmptyHint: '', // [NEEDS NATIVE CHECK]
    newsBackToFeed: '', // [NEEDS NATIVE CHECK]
    newsRelatedHeading: '', // [NEEDS NATIVE CHECK]
    newsDocumentsHeading: '', // [NEEDS NATIVE CHECK]
    newsFareHistoryHeading: '', // [NEEDS NATIVE CHECK]
    newsOfficialFareBadge: '', // [NEEDS NATIVE CHECK]
    newsEffectiveDate: '', // [NEEDS NATIVE CHECK]
    newsPreviousFare: '', // [NEEDS NATIVE CHECK]
    newsNewFare: '', // [NEEDS NATIVE CHECK]
    newsApprovedBy: '', // [NEEDS NATIVE CHECK]
    newsAuthorityRef: '', // [NEEDS NATIVE CHECK]
    newsPublishedLabel: '', // [NEEDS NATIVE CHECK]
    newsExpiresLabel: '', // [NEEDS NATIVE CHECK]
    newsViewAllBtn: 'Ubbaa Oduwaa', // [NEEDS NATIVE CHECK]
    newsReadMoreBtn: 'Nabbaba', // [NEEDS NATIVE CHECK]
    newsCategories: {
      'Transport Fare Updates': '', // [NEEDS NATIVE CHECK]
      'Station News': '', // [NEEDS NATIVE CHECK]
      'Route Updates': '', // [NEEDS NATIVE CHECK]
      'Bus Schedule Changes': '', // [NEEDS NATIVE CHECK]
      'Service Announcements': '', // [NEEDS NATIVE CHECK]
      'Station Rules and Regulations': '', // [NEEDS NATIVE CHECK]
      'Safety and Security Updates': '', // [NEEDS NATIVE CHECK]
      'Public Notices': '', // [NEEDS NATIVE CHECK]
      'Events and Special Announcements': '', // [NEEDS NATIVE CHECK]
    },
    parcelPortalTitle: '', // [NEEDS NATIVE CHECK]
    parcelPortalSubtitle: '', // [NEEDS NATIVE CHECK]
    parcelTrackHeading: '', // [NEEDS NATIVE CHECK]
    parcelTrackPlaceholder: '', // [NEEDS NATIVE CHECK]
    parcelTrackBtn: '', // [NEEDS NATIVE CHECK]
    parcelSendHeading: '', // [NEEDS NATIVE CHECK]
    parcelMyHeading: '', // [NEEDS NATIVE CHECK]
    parcelIncomingHeading: '', // [NEEDS NATIVE CHECK]
    parcelEstimatedPrice: '', // [NEEDS NATIVE CHECK]
    parcelSubmitBtn: '', // [NEEDS NATIVE CHECK]
    parcelPayBtn: '', // [NEEDS NATIVE CHECK]
    parcelEmptyTitle: '', // [NEEDS NATIVE CHECK]
    parcelEmptyHint: '', // [NEEDS NATIVE CHECK]
    parcelStatusLabels: {
      'Request Submitted': '', // [NEEDS NATIVE CHECK]
      'Pending Approval': '', // [NEEDS NATIVE CHECK]
      Approved: '', // [NEEDS NATIVE CHECK]
      'Driver Assigned': '', // [NEEDS NATIVE CHECK]
      'Package Received': '', // [NEEDS NATIVE CHECK]
      'Ready for Transport': '', // [NEEDS NATIVE CHECK]
      'In Transit': '', // [NEEDS NATIVE CHECK]
      'Arrived at Destination': '', // [NEEDS NATIVE CHECK]
      'Ready for Collection': '', // [NEEDS NATIVE CHECK]
      Delivered: '', // [NEEDS NATIVE CHECK]
      Cancelled: '', // [NEEDS NATIVE CHECK]
      Delayed: '', // [NEEDS NATIVE CHECK]
      'Reported Missing': '', // [NEEDS NATIVE CHECK]
    },
    parcelCategories: {
      'Documents & Letters': '', // [NEEDS NATIVE CHECK]
      Electronics: '', // [NEEDS NATIVE CHECK]
      'Clothing & Textiles': '', // [NEEDS NATIVE CHECK]
      'Food & Perishables': '', // [NEEDS NATIVE CHECK]
      'Medical & Supplies': '', // [NEEDS NATIVE CHECK]
      'Commercial Goods': '', // [NEEDS NATIVE CHECK]
      'Household Items': '', // [NEEDS NATIVE CHECK]
      Other: '', // [NEEDS NATIVE CHECK]
    },
    parcelSizes: {
      Small: '', // [NEEDS NATIVE CHECK]
      Medium: '', // [NEEDS NATIVE CHECK]
      Large: '', // [NEEDS NATIVE CHECK]
      'Extra Large': '', // [NEEDS NATIVE CHECK]
    },
  },
};

/**
 * Returns the translation bundle for the requested language, automatically falling
 * back to English for any empty string (e.g., unfilled Wolaytta entries).
 */
export function getTranslations(lang: LanguageCode): TranslationBundle {
  const en = TRANSLATIONS.en;
  const target = TRANSLATIONS[lang];
  if (!target || lang === 'en') return en;

  const mergeMap = (baseMap: Record<string, string>, overrideMap: Record<string, string>) => {
    const out: Record<string, string> = { ...baseMap };
    for (const [k, v] of Object.entries(overrideMap || {})) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v;
      }
    }
    return out;
  };

  const merged = { ...en } as Record<string, unknown>;
  for (const [k, v] of Object.entries(target)) {
    if (typeof v === 'string') {
      merged[k] = v.trim() ? v : (en as unknown as Record<string, unknown>)[k];
    } else if (v && typeof v === 'object') {
      merged[k] = mergeMap(
        (en as unknown as Record<string, Record<string, string>>)[k],
        v as Record<string, string>
      );
    }
  }
  return merged as unknown as TranslationBundle;
}

