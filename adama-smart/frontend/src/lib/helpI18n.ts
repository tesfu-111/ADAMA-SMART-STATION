import type { LanguageCode } from '../types';

export type HelpSectionId =
  | 'help_info'
  | 'disabilities'
  | 'payments_tickets'
  | 'tips_faqs'
  | 'rights_rules'
  | 'contact';

export interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
  category: 'tickets' | 'wallet' | 'station' | 'accessibility' | 'safety';
}

export interface HelpSectionCard {
  title: string;
  description: string;
  bullets?: string[];
}

export interface HelpBundle {
  navLabel: string;
  menuTitle: string;
  hubTitle: string;
  hubSubtitle: string;
  searchPlaceholder: string;
  noSearchResults: string;
  clearSearch: string;
  quickActionsTitle: string;
  menuItems: ReadonlyArray<{
    id: HelpSectionId;
    label: string;
    shortDesc: string;
  }>;
  helpInfo: {
    heading: string;
    intro: string;
    overviewCards: HelpSectionCard[];
    gateFlowTitle: string;
    gateFlowSteps: ReadonlyArray<{ step: string; title: string; detail: string }>;
    rulesTitle: string;
    rules: string[];
    linksTitle: string;
    openLiveDepartures: string;
    openStationInfo: string;
    openNews: string;
  };
  disabilities: {
    heading: string;
    intro: string;
    commitmentTitle: string;
    commitmentBody: string;
    features: HelpSectionCard[];
    requestStepsTitle: string;
    requestSteps: ReadonlyArray<{ step: string; title: string; detail: string }>;
    companionTitle: string;
    companionBody: string;
    assistanceBannerTitle: string;
    assistanceBannerBody: string;
  };
  paymentsTickets: {
    heading: string;
    intro: string;
    passengerTitle: string;
    passengerCards: HelpSectionCard[];
    walletTitle: string;
    walletIntro: string;
    walletSteps: ReadonlyArray<{ step: string; title: string; detail: string }>;
    roadCheckTitle: string;
    roadCheckBody: string;
    roadCheckStatuses: ReadonlyArray<{ label: string; meaning: string }>;
    securityTitle: string;
    securityPoints: string[];
    liveTariffsTitle: string;
    liveTariffsEmpty: string;
    colDestination: string;
    colVehicleType: string;
    colOfficialFare: string;
    colDistance: string;
  };
  tipsFaqs: {
    heading: string;
    intro: string;
    tipsTitle: string;
    tips: HelpSectionCard[];
    corridorsTitle: string;
    corridorsBody: string;
    faqsTitle: string;
    allCategories: string;
    categoryLabels: Record<HelpFaqItem['category'], string>;
    faqs: HelpFaqItem[];
  };
  rightsRules: {
    heading: string;
    intro: string;
    rightsTitle: string;
    rightsCards: HelpSectionCard[];
    rulesTitle: string;
    rulesCards: HelpSectionCard[];
    prohibitedTitle: string;
    prohibitedItems: string[];
    reportTitle: string;
    reportBody: string;
    reportSteps: ReadonlyArray<{ step: string; title: string; detail: string }>;
  };
  contact: {
    heading: string;
    intro: string;
    emergencyTitle: string;
    emergencySubtitle: string;
    deskEmergencyLabel: string;
    deskCityPoliceLabel: string;
    deskTrafficPoliceLabel: string;
    deskSmsLabel: string;
    callNow: string;
    stationLocationTitle: string;
    stationAddress: string;
    openingHoursLabel: string;
    serviceDesksTitle: string;
    serviceDesks: ReadonlyArray<{ name: string; location: string; hours: string; detail: string }>;
    printSummary: string;
    responseNote: string;
  };
}

const HELP_TRANSLATIONS_BASE: Record<'en' | 'om' | 'am', HelpBundle> = {
  en: {
    navLabel: 'Help',
    menuTitle: 'Help & Support Menu',
    hubTitle: 'Adama Smart Station Help Center',
    hubSubtitle:
      'Complete passenger, accessibility, ticketing, automatic exit-fee wallet, and station contact information.',
    searchPlaceholder: 'Search help topics, tickets, exit fees, FAQs...',
    noSearchResults: 'No matching help articles or FAQs found for your search.',
    clearSearch: 'Clear search',
    quickActionsTitle: 'Quick Station Links',
    menuItems: [
      {
        id: 'help_info',
        label: 'Help & Info',
        shortDesc: 'Station guide, live departures, gates, lost & found, and rules.',
      },
      {
        id: 'disabilities',
        label: 'Customers with Disabilities',
        shortDesc: 'Step-free access, priority boarding, companions, and assistance.',
      },
      {
        id: 'payments_tickets',
        label: 'Payments & Tickets',
        shortDesc: 'QR tickets, official tariffs, driver wallet, exit fees, and road check.',
      },
      {
        id: 'tips_faqs',
        label: 'Tips for Your Journey & FAQs',
        shortDesc: 'Travel tips, peak corridor guidance, and common questions.',
      },
      {
        id: 'rights_rules',
        label: 'Your Rights and Rules on Board',
        shortDesc: 'Passenger rights, onboard conduct, prohibited items, and reporting.',
      },
      {
        id: 'contact',
        label: 'Contact Us',
        shortDesc: 'Emergency desks, station offices, location, and opening hours.',
      },
    ],
    helpInfo: {
      heading: 'Help & Info',
      intro:
        'ADAMA Smart Station connects passengers across Oromia and Ethiopia with real-time bay assignments, verified transport companies, automated QR entry and exit gates, and transparent official fares.',
      overviewCards: [
        {
          title: 'Check Before You Leave Home',
          description:
            'Use Live Departures to confirm real-time available buses, minibuses, seat counts, official ETB tariffs, and assigned boarding bays before traveling to the terminal.',
          bullets: [
            'Live vehicle counts inside the station update automatically.',
            'Filter routes by destination city, transport company, or departure status.',
            'View station map location and gate queue estimates.',
          ],
        },
        {
          title: 'Boarding & Bay Navigation',
          description:
            'Every confirmed route displays a clear bay/gate number and vehicle plate. Arrive 20–30 minutes early during busy morning departures and holidays.',
          bullets: [
            'Follow digital departure boards and Oromo, Amharic, and English signs.',
            'Ask uniformed station employees at any concourse desk for bay directions.',
            'Wait behind marked safety lines while buses maneuver into bays.',
          ],
        },
        {
          title: 'Lost & Found Desk',
          description:
            'Items found inside vehicles or terminal waiting areas are logged under a reference code on the Station Info page.',
          bullets: [
            'Bring identification and your ticket/plate details when claiming an item.',
            'Report missing luggage immediately at the Lost & Found counter or Emergency Desk.',
            'Verified handovers are logged by station staff.',
          ],
        },
        {
          title: 'Safety, Security & SOS',
          description:
            'On-site security works alongside City Police and Traffic Police with 24/7 incident escalation and automated SOS alert routing.',
          bullets: [
            'Emergency Desk and Police desks operate inside the terminal.',
            'Passengers can report overcharging, unsafe driving, or missing items.',
            'Only verified drivers and registered plates pass through the automated exit gate.',
          ],
        },
      ],
      gateFlowTitle: 'How the Smart Station Gates Work',
      gateFlowSteps: [
        {
          step: '01',
          title: 'Vehicle QR Entry',
          detail:
            'Registered buses and minibuses scan their official QR card at the Entry Gate. The server verifies plate, driver, and company before lifting the barrier.',
        },
        {
          step: '02',
          title: 'Live Queue & Boarding',
          detail:
            'Once inside, the vehicle appears on Live Departures with its assigned route, bay number, seat availability, and official ETB fare.',
        },
        {
          step: '03',
          title: 'Automatic Exit Fee & Ticket',
          detail:
            'At the Exit Gate, scanning the driver QR card checks the official exit fee, deducts from the prepaid wallet, prints an HMAC-signed QR exit ticket, and opens the barrier.',
        },
        {
          step: '04',
          title: 'Road Check Verification',
          detail:
            'Traffic Police can scan the exit ticket QR code on the road to confirm plate, driver, station, exit time, and paid status.',
        },
      ],
      rulesTitle: 'Passenger & Station Rules',
      rules: [
        'Pay only the officially published ETB tariff shown on the station board and digital app.',
        'Keep your digital or printed QR ticket accessible until your journey finishes.',
        'Smoking, hazardous materials, and unauthorized soliciting are prohibited inside boarding bays.',
        'Drivers must clear the automatic exit gate before picking up passengers outside the terminal.',
        'Report any fare dispute, lost property, or safety concern immediately to station staff or police.',
      ],
      linksTitle: 'Helpful Station Views',
      openLiveDepartures: 'Open Live Departures',
      openStationInfo: 'Open Station Info & Facilities',
      openNews: 'Read Official Station News',
    },
    disabilities: {
      heading: 'Customers with Disabilities',
      intro:
        'Adama Smart Station is committed to safe, dignified, step-free travel for passengers with mobility, visual, hearing, or cognitive disabilities, as well as elderly travelers and expectant mothers.',
      commitmentTitle: 'Our Accessibility Commitment',
      commitmentBody:
        'We provide priority boarding support, step-free pathways between entry gates and waiting halls, multilingual signage, and dedicated on-site staff assistance at no extra charge.',
      features: [
        {
          title: 'Step-Free Pathways & Ramps',
          description:
            'Primary concourse walkways, ticket counters, restrooms, and lower-level boarding bays are connected via wide, slip-resistant ramps.',
          bullets: [
            'Drop-off zone near the main passenger entrance for easy arrival.',
            'Clear floor markings separating pedestrian pathways from vehicle lanes.',
            'Accessible seating bays close to boarding gates.',
          ],
        },
        {
          title: 'Priority Boarding & Seating',
          description:
            'Passengers with disabilities, elderly travelers, and parents with young children may board before general queues begin.',
          bullets: [
            'Front-row priority seats reserved near vehicle doors for easier entry/exit.',
            'Drivers wait until passengers are safely seated before departing the bay.',
            'Inform gate staff on arrival so they can hold the priority lane open.',
          ],
        },
        {
          title: 'Visual, Audio & Multilingual Support',
          description:
            'Essential station notices, fares, and gate numbers are presented in English, Afaan Oromoo, and Amharic.',
          bullets: [
            'High-contrast departure displays and large bay numbering.',
            'Staff verbally announce gate changes and delayed departures when needed.',
            'Digital live departures work cleanly on mobile screen readers.',
          ],
        },
        {
          title: 'Mobility Aids & Escorts',
          description:
            'Essential mobility equipment travels free of charge on every licensed vehicle departing Adama Smart Station.',
          bullets: [
            'Foldable wheelchairs, walkers, crutches, and canes carry no extra luggage fee.',
            'Service animals and personal care assistants are accommodated at the boarding desk.',
            'Staff help stow heavy mobility aids safely in the lower luggage bay.',
          ],
        },
      ],
      requestStepsTitle: 'How to Request On-Site Assistance',
      requestSteps: [
        {
          step: '01',
          title: 'Arrive 30 Minutes Early',
          detail:
            'If you need wheelchair transfer or boarding assistance, please arrive slightly earlier so our team can coordinate directly with the driver.',
        },
        {
          step: '02',
          title: 'Visit the Information / Assistance Desk',
          detail:
            'Located inside the main terminal concourse near Gate A. You may also call the Emergency Desk phone listed under Contact Us.',
        },
        {
          step: '03',
          title: 'Escorted Priority Boarding',
          detail:
            'A uniformed station staff member will escort you to the departure bay, assist with luggage placement, and confirm front-row seating.',
        },
      ],
      companionTitle: 'Traveling with a Companion',
      companionBody:
        'A traveling companion may accompany you through priority lanes and sit adjacent where seat availability allows. When booking or boarding, let the ticket counter know if two adjacent front-row seats are needed.',
      assistanceBannerTitle: 'Need immediate assistance at the station?',
      assistanceBannerBody:
        'Please call the Station Emergency Desk or approach any uniformed station employee near the main concourse or Gate A.',
    },
    paymentsTickets: {
      heading: 'Payments & Tickets',
      intro:
        'Everything passengers need to know about official ETB fares and QR tickets, plus complete guidance on the Driver Prepaid Wallet, automatic exit-fee gate, and Traffic Police road check.',
      passengerTitle: 'For Passengers: Digital Tickets & Official Fares',
      passengerCards: [
        {
          title: 'Official Server-Verified Tariffs',
          description:
            'All intercity and regional fares are set officially by station administration and displayed transparently in Ethiopian Birr (ETB). Drivers and brokers cannot charge above the published tariff.',
          bullets: [
            'Check current fares by destination and vehicle type below.',
            'Keep digital or printed receipts for any fare review or refund request.',
          ],
        },
        {
          title: 'Digital QR Booking & Reservations',
          description:
            'Signed-in passengers can reserve seats on eligible live departures and receive an instant digital QR ticket linked to their account.',
          bullets: [
            'Show your QR ticket at boarding—no paper printout required.',
            'Cancellations follow station policy inside your Profile tickets section.',
          ],
        },
        {
          title: 'Fare Disputes & Refunds',
          description:
            'If you were overcharged, issued a duplicate charge, or a trip was cancelled by the operator, report the plate number and ticket code to the Station Office or Emergency Desk.',
          bullets: [
            'Every refund and manual override is logged with staff name and reason.',
            'Never pay cash brokers operating outside the official gate bays.',
          ],
        },
      ],
      walletTitle: 'For Drivers: Prepaid Wallet & Automatic Exit-Fee System',
      walletIntro:
        'Drivers no longer need to queue for cash exit tickets by hand. Each registered driver has a prepaid Ethiopian Birr (ETB) wallet linked to their official QR card.',
      walletSteps: [
        {
          step: '01',
          title: 'Top Up Your Wallet (ETB)',
          detail:
            'Add funds in the Driver Portal using Telebirr, CBE Birr, or Chapa (test mode first), or pay cash directly at the Station Office where staff credit your wallet immediately.',
        },
        {
          step: '02',
          title: 'Scan QR Card at Exit Gate',
          detail:
            'When ready to depart, scan your driver QR card at the exit scanner. The server checks your card, assigned vehicle, plate number, and official exit fee by vehicle type or route.',
        },
        {
          step: '03',
          title: 'Automatic Atomic Deduction & Ticket',
          detail:
            'If your balance covers the fee, the server deducts the fee and generates your signed QR exit ticket together in one atomic transaction—never one without the other.',
        },
        {
          step: '04',
          title: 'Print, Open Barrier & Close Trip',
          detail:
            'The gate displays "Payment successful" and "Exit verified", prints your ticket (with a digital copy stored in your portal), opens the barrier, closes the trip, and marks the vehicle departed.',
        },
      ],
      roadCheckTitle: 'Traffic Police Road Check Verification',
      roadCheckBody:
        'Traffic Police officers can scan the QR code on any printed or digital exit ticket along the highway. The verification screen shows official validity, vehicle plate, driver name, origin station, exit time, and paid status.',
      roadCheckStatuses: [
        {
          label: 'VALID',
          meaning: 'Genuine server-signed exit ticket paid in full within its valid travel window.',
        },
        {
          label: 'REUSED',
          meaning: 'Ticket was already flagged as used/checked in a way that blocks repeat entry.',
        },
        {
          label: 'EXPIRED',
          meaning: 'Ticket travel validity window has elapsed.',
        },
        {
          label: 'REFUNDED',
          meaning: 'Payment was reversed by admin; ticket is no longer valid for departure.',
        },
        {
          label: 'FAKE / INVALID',
          meaning: 'Signature mismatch or unknown ticket code—do not accept as proof of payment.',
        },
      ],
      securityTitle: 'Payment Protection & Fair-Use Rules',
      securityPoints: [
        'The server strictly determines every exit fee—gate screens cannot alter the amount.',
        'Repeated or double scans at the exit gate are idempotent and will never charge a driver twice.',
        'If the thermal printer or network drops mid-exit, your ticket is safely saved and can be reprinted without another charge.',
        'If wallet balance is too low, the gate shows "Insufficient balance" and keeps the barrier closed until topped up or cleared by authorized staff with a logged manual override reason.',
        'ADAMA Smart Station never stores mobile money PINs, CVVs, or bank account credentials. All signing secrets stay server-side.',
        'Every wallet top-up, automatic fee deduction, refund, and manual override is permanently recorded in the audit log with staff name and reason.',
      ],
      liveTariffsTitle: 'Current Official Route Tariffs (Live)',
      liveTariffsEmpty: 'No official tariffs published right now. Check back shortly.',
      colDestination: 'Destination',
      colVehicleType: 'Vehicle Type',
      colOfficialFare: 'Official Fare',
      colDistance: 'Distance',
    },
    tipsFaqs: {
      heading: 'Tips for Your Journey & FAQs',
      intro:
        'Practical guidance for smooth travel through Adama Smart Station, plus quick answers to the questions passengers and drivers ask most.',
      tipsTitle: 'Smart Journey Tips',
      tips: [
        {
          title: 'Plan with Live Occupancy',
          description:
            'Check Live Departures before leaving home to see how many vehicles are inside and how many seats remain—especially useful for Bishoftu, Addis Ababa, Asella, and Hawassa routes.',
        },
        {
          title: 'Arrive 20–30 Minutes Early',
          description:
            'Allow extra buffer time during morning rush hours (06:00–09:00), Friday afternoons, market days, and Ethiopian public holidays.',
        },
        {
          title: 'Label & Secure Luggage',
          description:
            'Keep phones, cash, medicines, and IDs in your carry-on bag. Place a name/phone tag on large checked bags stored in luggage bays.',
        },
        {
          title: 'Save Your QR Ticket Screenshot',
          description:
            'While the app supports offline viewing for recent items, taking a quick screenshot of your QR ticket ensures effortless boarding even on weak mobile signal.',
        },
        {
          title: 'Drivers: Keep Wallet Funded',
          description:
            'Check your Driver Wallet balance before joining the departure queue to guarantee instant clearance through the automatic exit gate without delay.',
        },
        {
          title: 'Use Official Bays Only',
          description:
            'Board only inside designated station bays and verify the vehicle plate matches your schedule or departure board for maximum safety.',
        },
      ],
      corridorsTitle: 'Peak Travel Corridors from Adama',
      corridorsBody:
        'The highest departure frequency typically serves Addis Ababa, Bishoftu, Mojo, Asella, Hawassa, Ziway (Batu), Metehara, and Dire Dawa/Harar routes. During holiday peaks, extra verified fleet units are dispatched dynamically.',
      faqsTitle: 'Frequently Asked Questions',
      allCategories: 'All Topics',
      categoryLabels: {
        tickets: 'Tickets & Fares',
        wallet: 'Driver Wallet & Exit Gate',
        station: 'Station & Departures',
        accessibility: 'Accessibility',
        safety: 'Safety & Police Check',
      },
      faqs: [
        {
          id: 'faq-1',
          category: 'station',
          question: 'How do I know which gate or bay my bus departs from?',
          answer:
            'Open "Check Live Departures" in the top menu and search your destination. Each active schedule displays the assigned bay/gate number, company name, vehicle plate, and remaining seats in real time.',
        },
        {
          id: 'faq-2',
          category: 'tickets',
          question: 'Do I have to print my digital passenger QR ticket?',
          answer:
            'No. Showing the digital QR ticket on your phone screen at boarding is completely valid. We still recommend keeping your phone charged or saving a screenshot for backup.',
        },
        {
          id: 'faq-3',
          category: 'wallet',
          question: 'How do drivers top up their prepaid exit-fee wallet?',
          answer:
            'Registered drivers can sign in to the Driver Portal and top up in ETB using Telebirr, CBE Birr, or Chapa (test mode first), or visit the Station Office to add funds in person with immediate receipt.',
        },
        {
          id: 'faq-4',
          category: 'wallet',
          question: 'What happens if a driver scans twice or the ticket printer jams?',
          answer:
            'The system uses strict idempotency protection so repeated scans never deduct the fee twice. Your signed exit ticket is stored in the database before printing, so staff or the Driver Portal can reprint it safely at zero extra cost.',
        },
        {
          id: 'faq-5',
          category: 'wallet',
          question: 'What if the wallet balance is too low at the exit gate?',
          answer:
            'The exit gate displays "Insufficient balance" and keeps the barrier closed. The driver can top up immediately or request authorized station staff to accept a manual payment, which is logged with staff name and reason in the audit trail.',
        },
        {
          id: 'faq-6',
          category: 'safety',
          question: 'How do Traffic Police verify an exit ticket on the road?',
          answer:
            'Officers open the Police Road Check scanner and scan the exit ticket QR code. Because every ticket is signed server-side with HMAC-SHA256, fake, altered, expired, or refunded tickets are immediately flagged as invalid.',
        },
        {
          id: 'faq-7',
          category: 'tickets',
          question: 'What should I do if someone tries to charge more than the official fare?',
          answer:
            'Do not pay above the published official tariff. Note the vehicle plate number, company name, and bay, then report it immediately at the Emergency Desk or City Police desk inside the station.',
        },
        {
          id: 'faq-8',
          category: 'station',
          question: 'I left an item on a bus or inside the waiting area. What now?',
          answer:
            'Check the Lost & Found board inside Station Info for newly logged items, and visit the Lost & Found counter immediately with your ticket or route details and a photo ID.',
        },
        {
          id: 'faq-9',
          category: 'accessibility',
          question: 'Are wheelchairs or walking aids charged extra luggage fees?',
          answer:
            'No. Wheelchairs, walkers, crutches, and canes are transported free of charge, and station staff provide free boarding assistance from the concourse to your priority seat.',
        },
        {
          id: 'faq-10',
          category: 'safety',
          question: 'Does ADAMA Smart Station store my PIN or bank details?',
          answer:
            'No. Our servers never accept or store mobile money PINs, card CVVs, or bank account credentials. Wallet payments are recorded strictly by transaction reference and amount in ETB.',
        },
      ],
    },
    rightsRules: {
      heading: 'Your Rights and Rules on Board',
      intro:
        'Every passenger departing from ADAMA Smart Station travels under clear regional safety standards. Knowing your rights and onboard responsibilities keeps every journey fair, respectful, and safe.',
      rightsTitle: 'Your Passenger Rights',
      rightsCards: [
        {
          title: 'Official & Transparent Fare',
          description:
            'You have the right to pay only the officially published ETB tariff shown on station boards and in the app—never inflated broker fees.',
          bullets: [
            'Official fares are set and audited by station administration.',
            'Drivers must display valid route assignment and vehicle plate.',
          ],
        },
        {
          title: 'Safe & Verified Vehicles',
          description:
            'Every departing vehicle cleared through our QR gate must be registered, assigned to a licensed driver, and free of blocked exits.',
          bullets: [
            'Report reckless driving, speeding, or unsafe overcrowding immediately.',
            'Traffic Police verify exit tickets and compliance on the highway.',
          ],
        },
        {
          title: 'Receipt & Refund Protection',
          description:
            'You are entitled to a valid digital or printed ticket confirmation and fair resolution if a trip is cancelled by the operator or double-charged.',
          bullets: [
            'Keep your booking/ticket code for any dispute review.',
            'All refunds and manual adjustments are logged with staff details.',
          ],
        },
        {
          title: 'Respect, Dignity & Accessibility',
          description:
            'Passengers with disabilities, elderly travelers, and parents with young children have the right to priority boarding, front-row seating, and free carriage of mobility aids.',
          bullets: [
            'Zero discrimination or harassment is tolerated on board.',
            'Multilingual assistance is available in English, Afaan Oromoo, and Amharic.',
          ],
        },
      ],
      rulesTitle: 'Rules on Board',
      rulesCards: [
        {
          title: 'Tickets & Inspection',
          description:
            'Keep your digital or printed QR ticket accessible for the entire journey and present it calmly when requested by authorized inspectors or Traffic Police.',
        },
        {
          title: 'Seat Safety & Behavior',
          description:
            'Fasten seatbelts where fitted, remain seated while the vehicle is moving, and follow safety instructions given by the driver or station staff.',
        },
        {
          title: 'Luggage & Clear Aisles',
          description:
            'Keep aisles, doorways, and emergency exits completely clear. Store large bags in the luggage compartment and keep valuables with you.',
        },
        {
          title: 'Respect Fellow Passengers',
          description:
            'Keep phone volume low, use headphones for audio or video, keep the vehicle clean, and yield marked priority seats to passengers who need them.',
        },
      ],
      prohibitedTitle: 'Prohibited on Board',
      prohibitedItems: [
        'Smoking, vaping, khat littering, or consuming alcohol inside any vehicle or boarding bay.',
        'Flammable fuels, gas cylinders, corrosive chemicals, fireworks, or unsecured hazardous cargo.',
        'Weapons, sharp unprotected tools, or illegal items banned under Ethiopian law.',
        'Harassment, threatening language, vandalism, or interfering with the driver while moving.',
        'Unauthorized solicitation, begging, or selling goods inside boarding bays and moving buses.',
      ],
      reportTitle: 'How to Report a Violation or Safety Issue',
      reportBody:
        'If your rights are violated, a driver overcharges, or another passenger creates a safety hazard, report it immediately—never confront an aggressive person alone.',
      reportSteps: [
        {
          step: '01',
          title: 'Note Key Details',
          detail: 'Record the vehicle plate number, destination/route, company name, approximate time, and seat or bay number.',
        },
        {
          step: '02',
          title: 'Contact Staff or Police',
          detail: 'Call the Station Emergency Desk, City Police, or Traffic Police immediately using the direct numbers under Contact Us.',
        },
        {
          step: '03',
          title: 'Follow Up Officially',
          detail: 'Keep your ticket reference so station administration can verify the gate exit log and audit trail.',
        },
      ],
    },
    contact: {
      heading: 'Contact Us',
      intro:
        'Reach Adama Smart Station desks directly for passenger support, accessibility assistance, lost & found, fare disputes, driver wallet top-ups, or emergency response.',
      emergencyTitle: 'Direct Station & Emergency Numbers',
      emergencySubtitle: 'Tap any number below on mobile to dial directly.',
      deskEmergencyLabel: 'Station Emergency Desk',
      deskCityPoliceLabel: 'City Police Desk',
      deskTrafficPoliceLabel: 'Traffic Police Unit',
      deskSmsLabel: 'SMS Emergency Gateway',
      callNow: 'Call',
      stationLocationTitle: 'Station Location & Hours',
      stationAddress: 'Adama Main Bus Station (Smart Terminal), Adama, Oromia Regional State, Ethiopia',
      openingHoursLabel: 'Operating Hours',
      serviceDesksTitle: 'On-Site Service Desks',
      serviceDesks: [
        {
          name: 'Information & Accessibility Desk',
          location: 'Main Concourse · Near Gate A',
          hours: 'Daily · 05:30 – 21:00 EAT',
          detail: 'Wayfinding, boarding assistance, wheelchair escort, and multilingual support.',
        },
        {
          name: 'Ticket & Driver Wallet Office',
          location: 'Terminal Office Block · Ground Floor',
          hours: 'Daily · 06:00 – 20:00 EAT',
          detail: 'In-person ETB wallet top-ups, exit ticket reprints, and official tariff inquiries.',
        },
        {
          name: 'Lost & Found Counter',
          location: 'Central Waiting Hall · Beside Security',
          hours: 'Daily · 06:30 – 20:00 EAT',
          detail: 'Log missing luggage, check recovered property, and complete verified pickups.',
        },
        {
          name: 'Admin & Transport Compliance Office',
          location: 'Adama City Transport Agency · First Floor',
          hours: 'Mon – Sat · 08:00 – 17:30 EAT',
          detail: 'Company verification, fleet onboarding, fare audits, and formal complaints.',
        },
      ],
      printSummary: 'Print Quick Help Guide',
      responseNote:
        'For urgent safety situations inside or leaving the station, contact the Station Emergency Desk or Police desks immediately rather than waiting for an online inquiry.',
    },
  },
  om: {
    navLabel: 'Gargaarsa',
    menuTitle: 'Baafata Gargaarsaa fi Odeeffannoo',
    hubTitle: 'Giddugala Gargaarsaa Buufata Ismaartii Adaamaa',
    hubSubtitle:
      'Odeeffannoo guutuu imaltootaa, tajaajila qaama miidhamtootaa, tikkeettii, waaletiin konkolaachistootaa fi teessoo buufataa.',
    searchPlaceholder: 'Mata duree gargaarsaa, tikkeettii, kaffaltii bahumsaa barbaadi...',
    noSearchResults: 'Barbaacha keessaniif odeeffannoon ykn gaaffiin wal-simu hin argamne.',
    clearSearch: 'Barbaacha haqi',
    quickActionsTitle: 'Hidhannoo Buufataa Saffisaa',
    menuItems: [
      {
        id: 'help_info',
        label: 'Gargaarsa fi Odeeffannoo',
        shortDesc: 'Qajeelfama buufataa, bahumsa kallattii, balbala QR fi seerota.',
      },
      {
        id: 'disabilities',
        label: 'Maamiltoota Qaama Miidhamtootaa',
        shortDesc: 'Daandii mijataa, dursa yaabbannoo, deeggarsa fi gargaarsa.',
      },
      {
        id: 'payments_tickets',
        label: 'Kaffaltii fi Tikkeettii',
        shortDesc: 'Tikkeettii QR, gatii seeraa, waaletii konkolaachisaa fi sakatta’a karaa.',
      },
      {
        id: 'tips_faqs',
        label: 'Gorsa Imalaa fi Gaaffilee',
        shortDesc: 'Gorsa imalaa fi deebii gaaffilee yeroo baay’ee gaafataman.',
      },
      {
        id: 'rights_rules',
        label: 'Mirgaa fi Seerota Imala Irratti',
        shortDesc: 'Mirga imaltootaa, seera konkolaataa keessaa fi meeshaalee dhorkamoo.',
      },
      {
        id: 'contact',
        label: 'Nu Qunnamaa',
        shortDesc: 'Bilbila balaa tasaa, biiroowwan buufataa fi sa’aatii hojii.',
      },
    ],
    helpInfo: {
      heading: 'Gargaarsa fi Odeeffannoo',
      intro:
        'Buufatni Ismaartii Adaamaa imaltoota Oromiyaa fi Itoophiyaa waliin lakkoofsa bayii kallattii, dhaabbilee geejjibaa mirkanaa’an, balbala QR fi gatii seeraa ifa ta’een walqunnamsiisa.',
      overviewCards: [
        {
          title: 'Manaa Osoo Hin Bahin Mirkaneessi',
          description:
            'Kallattii Bahumsaa (Live Departures) fayyadamuun konkolaattota qophaa’an, teessoo hafe, gatii Birrii fi bayii yaabbannoo dursee ilaali.',
          bullets: [
            'Lakkoofsi konkolaattota buufata keessaa yeroo yeroon haaromfama.',
            'Magaalaa deemtuun, dhaabbataan ykn haala imalatiin calali.',
          ],
        },
        {
          title: 'Yaabbannoo fi Qajeelfama Bayii',
          description:
            'Imalli mirkanaa’e hundi lakkoofsa bayii fi taargaa konkolaataa ifatti agarsiisa. Yeroo ganamaa fi ayyaanaa daqiiqaa 20–30 dursaa argamaa.',
          bullets: [
            'Mallattoo Afaan Oromoo, Amaariffaa fi Ingiliffaa hordofaa.',
            'Gargaarsaaf hojjettoota uffata seeraa uffatan gaafadhaa.',
          ],
        },
        {
          title: 'Meeshaa Bade fi Argamte',
          description:
            'Meeshaan konkolaataa ykn buufata keessatti argame koodii wabiitiin galmaa’ee fuula Odeeffannoo Buufataa irratti mul’ata.',
          bullets: [
            'Yeroo fudhattan waraqaa eenyummaa fi tikkeettii qabadhaa.',
            'Meeshaa dhabdan hatattamaan kutaa Lost & Found ykn Emergency Desk gabaasaa.',
          ],
        },
        {
          title: 'Nageenya fi SOS',
          description:
            'Poolisiin Magaalaa fi Poolisiin Tiraafikaa buufata keessatti tajaajila sa’aatii 24 fi sirna SOS waliin ni hojjetu.',
          bullets: [
            'Kaffaltii humnaa olii fi konkolaachisa balaa fidu gabaasaa.',
            'Konkolaachisaa fi taargaa mirkanaa’e qofatu balbala bahumsaa darba.',
          ],
        },
      ],
      gateFlowTitle: 'Akkaataa Balbaloonni Ismaartii Itti Hojjetan',
      gateFlowSteps: [
        {
          step: '01',
          title: 'Seensa QR Konkolaataa',
          detail:
            'Konkolaataan galmaa’e kaardii QR balbala seensaatti iskaan godha. Sarvarichi taargaa fi konkolaachisaa mirkaneesseetu balbala bana.',
        },
        {
          step: '02',
          title: 'Tarree fi Yaabbannoo Kallattii',
          detail:
            'Erga seenee booda konkolaatichi lakkoofsa bayii, teessoo hafe fi gatii seeraa waliin Kallattii Bahumsaa irratti mul’ata.',
        },
        {
          step: '03',
          title: 'Kaffaltii Bahumsaa Ofumaan fi Tikkeettii',
          detail:
            'Balbala bahumsaatti kaardii QR iskaan yommuu godhamu kaffaltiin waaletii irraa citee, tikkeettiin QR maxxanfamee balballi ni banama.',
        },
        {
          step: '04',
          title: 'Sakatta’a Karaa Poolisii',
          detail:
            'Poolisiin Tiraafikaa tikkeettii bahumsaa karaa irratti iskaan godhee kaffaltii fi sa’aatii bahumsaa mirkaneessa.',
        },
      ],
      rulesTitle: 'Seerota Imaltootaa fi Buufataa',
      rules: [
        'Gatii seeraa ETB gabatee buufataa fi appii irratti maxxanfame qofa kaffalaa.',
        'Tikkeettii QR dijitaalaa ykn maxxanfame hanga xumura imalaatti qabadhaa.',
        'Bakka yaabbannoo keessatti tamboo xuuxuu fi daldala seeraan alaa dhorkaa dha.',
        'Gabaasa hatattamaa kamiyyuu hojjettoota buufataa ykn poolisiitti dhiyeessaa.',
      ],
      linksTitle: 'Fuulota Buufataa Barbaachisoo',
      openLiveDepartures: 'Kallattii Bahumsaa Bani',
      openStationInfo: 'Odeeffannoo fi Tajaajila Buufataa',
      openNews: 'Oduu Buufataa Dubbisi',
    },
    disabilities: {
      heading: 'Maamiltoota Qaama Miidhamtootaa',
      intro:
        'Buufatni Ismaartii Adaamaa imaltoota qaama miidhamtootaa, maanguddootaa fi dubartoota ulfaaf imala nageenya qabuu fi kabajamaa kennuuf kutannoo qaba.',
      commitmentTitle: 'Waadaa Dhaqqabummaa Keenyaa',
      commitmentBody:
        'Daandii sadarkaa hin qabne, dursa yaabbannoo, mallattoo afaan sadii fi deeggarsa hojjettootaa kaffaltii dabalataa malee ni kennina.',
      features: [
        {
          title: 'Daandii Mijataa fi Raampii',
          description:
            'Karaan balbala seensaa hanga bayii yaabbannootti fi manneen fincaanii raampii bal’aan wal-qabsiifamanii jiru.',
        },
        {
          title: 'Dursa Yaabbannoo fi Teessoo',
          description:
            'Imaltoonni qaama miidhamtootaa fi maanguddoonni osoo tarreen hin jalqabin dursanii yaabbachuu danda’u.',
        },
        {
          title: 'Deeggarsa Afaan Sadii fi Mallattoo Ifaa',
          description:
            'Gabateen bahumsaa fi qajeelfamni Afaan Oromoo, Amaariffaa fi Ingiliffaan ifatti mul’ata.',
        },
        {
          title: 'Meeshaalee Deeggarsa Sochii',
          description:
            'Wiilcheeriin dacha’u, uleen fi meeshaan deeggarsaa kaffaltii fe’umsaa dabalataa malee ni geejjibamu.',
        },
      ],
      requestStepsTitle: 'Akkaataa Deeggarsa Buufataatti Gaafattan',
      requestSteps: [
        {
          step: '01',
          title: 'Daqiiqaa 30 Dursaa Argamaa',
          detail: 'Deeggarsi yaabbannoo akka isiniif qophaa’u daqiiqaa muraasa dursaa buufata gahaa.',
        },
        {
          step: '02',
          title: 'Kutaa Odeeffannoo Gahaa (Gate A)',
          detail: 'Yookiin bilbila Emergency Desk fuula Contact Us irratti argamutti bilbilaa.',
        },
        {
          step: '03',
          title: 'Deeggarsa Dursa Yaabbannoo',
          detail: 'Hojjetaan buufataa hanga bayii fi teessoo fuulduraatti isin geggeessa.',
        },
      ],
      companionTitle: 'Nama Waliin Imalu Waliin',
      companionBody:
        'Namni isin gargaaru tarree dursaatiin isin waliin darbee, yoo bakki jiraate teessoo cinaa taa’uu danda’a.',
      assistanceBannerTitle: 'Buufata keessatti gargaarsa hatattamaa barbaadduu?',
      assistanceBannerBody:
        'Bilbila Emergency Desk bilbilaa ykn hojjetaa buufataa Gate A biratti argamu gaafadhaa.',
    },
    paymentsTickets: {
      heading: 'Kaffaltii fi Tikkeettii',
      intro:
        'Odeeffannoo gatii seeraa ETB, tikkeettii QR imaltootaa, Waaletii Konkolaachisaa, balbala kaffaltii bahumsaa ofumaan fi sakatta’a karaa Poolisii Tiraafikaa.',
      passengerTitle: 'Imaltootaaf: Tikkeettii QR fi Gatii Seeraa',
      passengerCards: [
        {
          title: 'Gatii Seeraa Sarvaraan Mirkanaa’e',
          description:
            'Gatiin imalaa hundi bulchiinsa buufataan Birriin (ETB) murtaa’a. Gatiin maxxanfame olitti kaffaluun dhorkaa dha.',
        },
        {
          title: 'Tikkeettii QR Dijitaalaa',
          description:
            'Imaltoonni appii keessaan teessoo qabatanii tikkeettii QR argachuu fi yeroo yaabbannoo bilbila irraa agarsiisuu danda’u.',
        },
        {
          title: 'Falmii Gatii fi Deebisa Kaffaltii',
          description:
            'Kaffaltii humnaa olii ykn deebisaaf taargaa konkolaataa fi koodii tikkeettii biiroo buufataa ykn Emergency Desk gabaasaa.',
        },
      ],
      walletTitle: 'Konkolaachistootaaf: Waaletii fi Balbala Kaffaltii Bahumsaa Ofumaan',
      walletIntro:
        'Konkolaachisaan galmaa’e hundi waaletii Birrii (ETB) kaardii QR isaan wal-qabate qaba; kaffaltiin bahumsaa harkaan tarree eeguun hin barbaachisu.',
      walletSteps: [
        {
          step: '01',
          title: 'Waaletii Guuttachuu (ETB)',
          detail:
            'Driver Portal keessatti Telebirr, CBE Birr, ykn Chapa (test mode) fayyadamaa, ykn Biiroo Buufataatti kaffaltii galchaa.',
        },
        {
          step: '02',
          title: 'Kaardii QR Balbala Bahumsaatti Iskaan Godhaa',
          detail:
            'Sarvarichi kaardii, konkolaataa, taargaa fi kaffaltii seeraa gosa konkolaataa ykn daandiin mirkaneessa.',
        },
        {
          step: '03',
          title: 'Kaffaltii fi Tikkeettii Waliin Uumuu',
          detail:
            'Balaansiin yoo ga’e kaffaltiin citee tikkeettiin QR mallattoo nageenyaa qabu yeroo tokkotti waliin uumama.',
        },
        {
          step: '04',
          title: 'Maxxansuu fi Balbala Banuu',
          detail:
            'Iskiriiniin "Payment successful" fi "Exit verified" agarsiisee, tikkeettii maxxansee, balbala banee imala cufa.',
        },
      ],
      roadCheckTitle: 'Mirkaneessa Sakatta’a Karaa Poolisii Tiraafikaa',
      roadCheckBody:
        'Poolisiin Tiraafikaa QR tikkeettii bahumsaa karaa irratti iskaan godhee taargaa, konkolaachisaa, buufata, sa’aatii bahumsaa fi kaffaltii mirkaneessa.',
      roadCheckStatuses: [
        { label: 'VALID', meaning: 'Tikkeettii seera qabeessa kaffaltiin isaa guutummaatti raawwatame.' },
        { label: 'REUSED', meaning: 'Tikkeettiin kanaan dura fayyadamamee jira.' },
        { label: 'EXPIRED', meaning: 'Yeroon tajaajila tikkeettii darbee jira.' },
        { label: 'REFUNDED', meaning: 'Kaffaltiin adminiin deebi’ee jira; amma hin hojjetu.' },
        { label: 'FAKE / INVALID', meaning: 'Tikkeettii sobaa ykn mallattoo hin qabne—hin fudhataminaa.' },
      ],
      securityTitle: 'Seerota Nageenya Kaffaltii',
      securityPoints: [
        'Kaffaltii bahumsaa sarvara qofatu murteessa; iskiriiniin balbalaa jijjiiruu hin danda’u.',
        'Iskaan irra deddeebiin konkolaachisaa si’a lama hin kaffalchiisu.',
        'Maxxansituun ykn neetworkiin yoo cite tikkeettiin ni kuufama; kaffaltii malee deebi’ee maxxanfama.',
        'Balaansiin yoo xiqqaate "Insufficient balance" agarsiisee balballi cufamee tura.',
        'PIN mobaayila baankii ykn odeeffannoon baankii gonkumaa hin kuufamu.',
        'Kaffaltii fi jijjiiramni hundi maqaa hojjetaa fi sababa waliin galmee odiitii (audit log) keessatti qabama.',
      ],
      liveTariffsTitle: 'Gatii Daandii Seeraa Yeroo Ammaa (Kallattii)',
      liveTariffsEmpty: 'Ammaaf gatiin maxxanfame hin jiru.',
      colDestination: 'Magaalaa',
      colVehicleType: 'Gosa Konkolaataa',
      colOfficialFare: 'Gatii Seeraa',
      colDistance: 'Fageenya',
    },
    tipsFaqs: {
      heading: 'Gorsa Imalaa fi Gaaffilee',
      intro: 'Qajeelfama imala salphaa fi deebii gaaffilee yeroo baay’ee gaafataman.',
      tipsTitle: 'Gorsa Imalaa',
      tips: [
        {
          title: 'Kallattii Bahumsaa Dursee Ilaali',
          description:
            'Bishooftuu, Finfinnee, Asallaa fi Hawaasaa dabalatee lakkoofsa konkolaataa fi teessoo hafe manaa osoo hin bahin ilaali.',
        },
        {
          title: 'Daqiiqaa 20–30 Dursaa Gahaa',
          description: 'Yeroo ganamaa, Jimaata booda fi ayyaanotaatti yeroo dabalataa qabadhaa.',
        },
        {
          title: 'Meeshaa Keessan Eeggadhaa',
          description: 'Bilbila, maallaqaa fi waraqaa eenyummaa boorsaa harka keessanii keessa kaa’adhaa.',
        },
        {
          title: 'Suuraa Tikkeettii QR Qabadhaa',
          description: 'Yoo intarneetiin laafe screenshot tikkeettii keessanii salphaatti yaabbachuuf isin gargaara.',
        },
      ],
      corridorsTitle: 'Daandiiwwan Imalaa Baay’inaan Fayyadamaman',
      corridorsBody:
        'Finfinnee, Bishooftuu, Mojoo, Asallaa, Hawaasaa, Baatuu (Zwaay), Matahaaraa fi Dirre Dawaa/Harar daandiiwwan baay’ee hojjetaman keessaa isaan ijoo dha.',
      faqsTitle: 'Gaaffilee Yeroo Baay’ee Gaafataman',
      allCategories: 'Hunda',
      categoryLabels: {
        tickets: 'Tikkeettii fi Gatii',
        wallet: 'Waaletii fi Balbala',
        station: 'Buufata',
        accessibility: 'Dhaqqabummaa',
        safety: 'Nageenya',
      },
      faqs: [
        {
          id: 'faq-om-1',
          category: 'station',
          question: 'Bayii konkolaataan koo itti yaabbatu akkamittan beeka?',
          answer: 'Menu keessaa "Check Live Departures" banuun magaalaa deemtu barbaadi; lakkoofsa bayii fi taargaa ni argita.',
        },
        {
          id: 'faq-om-2',
          category: 'wallet',
          question: 'Konkolaachisaan waaletii akkamitti guuttata?',
          answer: 'Driver Portal keessatti Telebirr, CBE Birr ykn Chapa (test mode) ykn Biiroo Buufataatti kaffaluun guuttachuu danda’a.',
        },
        {
          id: 'faq-om-3',
          category: 'wallet',
          question: 'Iskaan si’a lama yoo godhame si’a lama kaffalamaa?',
          answer: 'Lakki. Sirnichi kaffaltii si’a lama irraa ni ittisa; tikkeettiin kuufames kaffaltii malee irra deebi’amee maxxanfama.',
        },
        {
          id: 'faq-om-4',
          category: 'safety',
          question: 'Poolisiin karaa irratti tikkeettii akkamitti mirkaneessa?',
          answer: 'Koodii QR tikkeettii bahumsaa iskaan godhee kaffaltii, taargaa, konkolaachisaa fi sa’aatii bahumsaa mirkaneessa.',
        },
        {
          id: 'faq-om-5',
          category: 'accessibility',
          question: 'Wiilcheeriin kaffaltii dabalataa qabaa?',
          answer: 'Lakki. Meeshaaleen deeggarsa sochii hundi kaffaltii malee geejjibamu.',
        },
      ],
    },
    rightsRules: {
      heading: 'Mirgaa fi Seerota Imala Irratti',
      intro:
        'Imalaan Buufata Ismaartii Adaamaa irraa ka’u hundi mirga nageenyaa fi seera itti gaafatamummaa konkolaataa keessaa beekuudhaan imala nagaa fi kabajamaa godha.',
      rightsTitle: 'Mirga Imaltootaa',
      rightsCards: [
        {
          title: 'Gatii Seeraa Ifa Ta’e',
          description:
            'Gatii ETB gabatee buufataa fi appii irratti maxxanfame qofa kaffaluuf mirga qabda—kaffaltii seeraan alaa kaffaluu hin qabdu.',
        },
        {
          title: 'Konkolaataa Mirkanaa’e fi Nageenya Qabu',
          description:
            'Konkolaataan balbala QR darbu hundi galmaa’aa, konkolaachisaa mirkanaa’e qabuu fi daandii bahumsaa banaa qabaachuu qaba.',
        },
        {
          title: 'Nagahee fi Deebisa Kaffaltii',
          description:
            'Tikkeettii dijitaalaa ykn maxxanfame argachuu fi yoo imalli haqame ykn si’a lama kaffalame deebisa gaafachuuf mirga qabda.',
        },
        {
          title: 'Kabaja fi Dursa Yaabbannoo',
          description:
            'Imaltoonni qaama miidhamtootaa, maanguddoonni fi haadholiin ulfa dursa yaabbannoo fi teessoo fuulduraaf mirga qabu.',
        },
      ],
      rulesTitle: 'Seerota Konkolaataa Keessaa',
      rulesCards: [
        {
          title: 'Tikkeettii fi Sakatta’a',
          description: 'Tikkeettii QR keessan hanga xumura imalaatti qabadhaa fi yoo poolisiin ykn to’ataan gaafate agarsiisaa.',
        },
        {
          title: 'Nageenya Teessoo',
          description: 'Qabannoo nageenyaa hidhadhaa, yeroo konkolaataan deemu taa’umsa irraa hin ka’inaa fi qajeelfama konkolaachisaa hordofaa.',
        },
        {
          title: 'Meeshaa fi Karaan Banaa Ta’uu',
          description: 'Karaan gidduu fi balballi balaa tasaa banaa ta’uu qabu; meeshaa guddaa kutaa fe’umsaa kaa’aa.',
        },
        {
          title: 'Kabaja Imaltoota Biroo',
          description: 'Sagalee bilbilaa hir’isaa, qulqullina konkolaataa eegaa fi teessoo dursaa nama barbaachisuuf kennaa.',
        },
      ],
      prohibitedTitle: 'Konkolaataa Keessatti Dhorkaa Kan Ta’an',
      prohibitedItems: [
        'Tamboo xuuxuu, dhugaatii alkoolii dhuguu ykn kosii gatuu.',
        'Boba’aa boba’u, silindarii gaasii, keemikaala balaa fidu ykn meeshaa dhohu.',
        'Meeshaa waraanaa ykn meeshaalee seeraan dhorkaman kamiyyuu.',
        'Aangoo hin qabneen daldaluu, jeequmsa uumuu ykn konkolaachisaa jeequu.',
      ],
      reportTitle: 'Balaa ykn Darbii Seeraa Akkamitti Gabaastu?',
      reportBody: 'Mirgi keessan yoo sarbame ykn gatii olitti gaafatamtan hatattamaan gabaasaa.',
      reportSteps: [
        { step: '01', title: 'Odeeffannoo Qabadhaa', detail: 'Taargaa konkolaataa, daandii, dhaabbata fi sa’aatii galmeessaa.' },
        { step: '02', title: 'Poolisii ykn Deeskii Qunnamaa', detail: 'Fuula Contact Us irraa bilbila Emergency Desk ykn Poolisiitti bilbilaa.' },
        { step: '03', title: 'Hordoffii Seeraa', detail: 'Koodii tikkeettii qabadhaa; bulchiinsi buufataa galmee balbalaa ni ilaala.' },
      ],
    },
    contact: {
      heading: 'Nu Qunnamaa',
      intro: 'Deeggarsa imaltootaa, balaa tasaa, waaletii konkolaachistootaa fi meeshaa badeef nu qunnamaa.',
      emergencyTitle: 'Lakkoofsota Bilbila Buufataa fi Balaa Tasaa',
      emergencySubtitle: 'Mobaayila irratti lakkoofsa tuqaa kallattiin bilbilaa.',
      deskEmergencyLabel: 'Deeskii Balaa Tasaa Buufataa',
      deskCityPoliceLabel: 'Poolisii Magaalaa',
      deskTrafficPoliceLabel: 'Poolisii Tiraafikaa',
      deskSmsLabel: 'SMS Balaa Tasaa',
      callNow: 'Bilbili',
      stationLocationTitle: 'Teessoo fi Sa’aatii Hojii',
      stationAddress: 'Buufata Konkolaataa Guddaa Adaamaa, Oromiyaa, Itoophiyaa',
      openingHoursLabel: 'Sa’aatii Hojii',
      serviceDesksTitle: 'Biiroowwan Tajaajilaa',
      serviceDesks: [
        {
          name: 'Deeskii Odeeffannoo fi Dhaqqabummaa',
          location: 'Gate A bira',
          hours: 'Guyyaa hunda · 05:30 – 21:00 EAT',
          detail: 'Qajeelfama bayii fi gargaarsa qaama miidhamtootaa.',
        },
        {
          name: 'Biiroo Tikkeettii fi Waaletii',
          location: 'Fooqii Lafaa · Kutaa Bulchiinsaa',
          hours: 'Guyyaa hunda · 06:00 – 20:00 EAT',
          detail: 'Waaletii guutuu fi tikkeettii deebi’ee maxxansuu.',
        },
        {
          name: 'Kutaa Meeshaa Badee (Lost & Found)',
          location: 'Galma Eeggannoo Giddugaleessaa',
          hours: 'Guyyaa hunda · 06:30 – 20:00 EAT',
          detail: 'Meeshaa bade gabaasuu fi argame fudhachuu.',
        },
      ],
      printSummary: 'Qajeelfama Maxxansi',
      responseNote: 'Dhimma nageenya hatattamaaf kallattiin bilbila Emergency Desk ykn Poolisii fayyadamaa.',
    },
  },
  am: {
    navLabel: 'እገዛ',
    menuTitle: 'የእገዛና መረጃ ማውጫ',
    hubTitle: 'የአዳማ ስማርት መናኸሪያ እገዛ ማዕከል',
    hubSubtitle: 'የተሟላ የመንገደኞች፣ የአካል ጉዳተኞች አገልግሎት፣ ትኬት፣ የአሽከርካሪ ዋሌት እና የመገናኛ መረጃ።',
    searchPlaceholder: 'እገዛ፣ ትኬት፣ የመውጫ ክፍያ፣ ጥያቄዎችን ይፈልጉ...',
    noSearchResults: 'ከፍለጋዎ ጋር የሚዛመድ መረጃ ወይም ጥያቄ አልተገኘም።',
    clearSearch: 'ፍለጋ አጽዳ',
    quickActionsTitle: 'ፈጣን የመናኸሪያ አገናኞች',
    menuItems: [
      {
        id: 'help_info',
        label: 'እገዛና መረጃ',
        shortDesc: 'የመናኸሪያ መመሪያ፣ ቀጥታ መነሻዎች፣ QR በሮች እና ደንቦች።',
      },
      {
        id: 'disabilities',
        label: 'አካል ጉዳተኛ ደንበኞች',
        shortDesc: 'ምቹ መተላለፊያ፣ ቅድሚያ መሳፈሪያ እና የሰራተኞች እገዛ።',
      },
      {
        id: 'payments_tickets',
        label: 'ክፍያዎችና ትኬቶች',
        shortDesc: 'የQR ትኬት፣ ይፋዊ ታሪፍ፣ የአሽከርካሪ ዋሌት እና የመንገድ ፍተሻ።',
      },
      {
        id: 'tips_faqs',
        label: 'የጉዞ ምክሮችና ተደጋጋሚ ጥያቄዎች',
        shortDesc: 'የጉዞ ዝግጅት ምክሮች እና የተለመዱ ጥያቄዎች መልስ።',
      },
      {
        id: 'rights_rules',
        label: 'በጉዞ ላይ ያሉ መብቶችዎ እና ደንቦች',
        shortDesc: 'የመንገደኞች መብቶች፣ የተሽከርካሪ ውስጥ ደንቦች እና የተከለከሉ ነገሮች።',
      },
      {
        id: 'contact',
        label: 'ያግኙን',
        shortDesc: 'የድንገተኛ ጊዜ ስልኮች፣ ቢሮዎች፣ አድራሻ እና የስራ ሰዓት።',
      },
    ],
    helpInfo: {
      heading: 'እገዛና መረጃ',
      intro:
        'የአዳማ ስማርት መናኸሪያ መንገደኞችን በቀጥታ የመሳፈሪያ በር መረጃ፣ በተረጋገጡ ማህበራት፣ በአውቶማቲክ የQR መግቢያ/መውጫ በሮች እና በይፋዊ ታሪፍ ያገለግላል።',
      overviewCards: [
        {
          title: 'ከቤትዎ ከመውጣትዎ በፊት ያረጋግጡ',
          description:
            'በቀጥታ መነሻዎች (Live Departures) በመናኸሪያው ያሉ ተሽከርካሪዎችን፣ ቀሪ ወንበሮችን፣ ይፋዊ ታሪፍ እና የመሳፈሪያ ቁጥር ይመልከቱ።',
          bullets: [
            'የተሽከርካሪዎች ብዛት በቀጥታ ይዘምናል።',
            'በመዳረሻ ከተማ፣ ማህበር ወይም ሁኔታ ማጣራት ይችላሉ።',
          ],
        },
        {
          title: 'መሳፈሪያ እና በሮች',
          description:
            'እያንዳንዱ መስመር ግልጽ የበር ቁጥር እና ታርጋ ያሳያል። በጠዋት እና በበዓላት ከ20–30 ደቂቃ ቀድመው ይድረሱ።',
        },
        {
          title: 'የጠፋና የተገኘ ዕቃ',
          description:
            'በተሽከርካሪ ወይም በመናኸሪያው የተገኙ ዕቃዎች በመለያ ኮድ ተመዝግበው በStation Info ገጽ ይታያሉ።',
        },
        {
          title: 'ደህንነትና SOS',
          description:
            'የከተማ ፖሊስ እና የትራፊክ ፖሊስ በ24/7 የድንገተኛ ጊዜ አገልግሎት በመናኸሪያው ውስጥ ይሰራሉ።',
        },
      ],
      gateFlowTitle: 'ስማርት በሮቹ እንዴት እንደሚሰሩ',
      gateFlowSteps: [
        {
          step: '01',
          title: 'የQR መግቢያ ፍተሻ',
          detail: 'የተመዘገበ ተሽከርካሪ የQR ካርዱን በመግቢያው ሲያስነብብ ሰርቨሩ ታርጋና አሽከርካሪውን አረጋግጦ በሩን ይከፍታል።',
        },
        {
          step: '02',
          title: 'ቀጥታ ሰልፍና መሳፈር',
          detail: 'ተሽከርካሪው በመሳፈሪያ ቁጥሩ፣ በቀሪ ወንበሮች እና በይፋዊ ታሪፍ በቀጥታ መነሻ ሰሌዳ ይታያል።',
        },
        {
          step: '03',
          title: 'አውቶማቲክ የመውጫ ክፍያና ትኬት',
          detail: 'በመውጫ በር ላይ የQR ካርድ ሲነበብ ክፍያው ከዋሌት ተቀንሶ፣ የQR መውጫ ትኬት ታትሞ በሩ ይከፈታል።',
        },
        {
          step: '04',
          title: 'የትራፊክ ፖሊስ መንገድ ፍተሻ',
          detail: 'ትራፊክ ፖሊስ ትኬቱን በመንገድ ላይ በመቃኘት ታርጋ፣ አሽከርካሪ፣ የመውጫ ሰዓትና ክፍያውን ያረጋግጣል።',
        },
      ],
      rulesTitle: 'የመንገደኞችና የመናኸሪያ ደንቦች',
      rules: [
        'በሰሌዳው እና በመተግበሪያው ላይ የተገለጸውን ይፋዊ ታሪፍ ብቻ ይክፈሉ።',
        'ዲጂታል ወይም የታተመ የQR ትኬትዎን እስከ መዳረሻዎ ይያዙ።',
        'በመሳፈሪያ ቦታዎች ማጨስና ሕገ-ወጥ ንግድ የተከለከለ ነው።',
        'ከመጠን በላይ ክፍያ ወይም ስጋት ካለ ወዲያውኑ ለፖሊስ ወይም ለመናኸሪያው ሠራተኞች ያሳውቁ።',
      ],
      linksTitle: 'ጠቃሚ የመናኸሪያ ገጾች',
      openLiveDepartures: 'ቀጥታ መነሻዎችን ክፈት',
      openStationInfo: 'የመናኸሪያ መረጃና አገልግሎቶች',
      openNews: 'ይፋዊ ዜናዎችን አንብብ',
    },
    disabilities: {
      heading: 'አካል ጉዳተኛ ደንበኞች',
      intro:
        'አዳማ ስማርት መናኸሪያ ለአካል ጉዳተኞች፣ ለአረጋውያን እና ለነፍሰ ጡር እናቶች ምቹ፣ አክባሪ እና ደህንነቱ የተጠበቀ ጉዞ ያቀርባል።',
      commitmentTitle: 'የተደራሽነት ቃል ኪዳናችን',
      commitmentBody:
        'ደረጃ የሌላቸው መተላለፊያዎች፣ ቅድሚያ መሳፈር፣ የሦስት ቋንቋ ምልክቶች እና ነፃ የሠራተኞች እገዛ ይሰጣል።',
      features: [
        {
          title: 'ደረጃ የሌላቸው መተላለፊያዎች',
          description: 'ከመግቢያ እስከ መሳፈሪያ በሮችና መጸዳጃ ቤቶች ሰፊ ራምፖች ተዘጋጅተዋል።',
        },
        {
          title: 'ቅድሚያ መሳፈር እና ወንበር',
          description: 'አካል ጉዳተኞች እና አረጋውያን ከመደበኛው ሰልፍ በፊት ቀድመው መሳፈር ይችላሉ።',
        },
        {
          title: 'የሦስት ቋንቋ መረጃ',
          description: 'የመነሻ ሰሌዳዎችና ማስታወቂያዎች በአማርኛ፣ አፋን ኦሮሞ እና እንግሊዝኛ ይቀርባሉ።',
        },
        {
          title: 'የእንቅስቃሴ መርጃ መሣሪያዎች',
          description: 'ተጣጣፊ ዊልቼር፣ ክራንች እና ምርኩዝ ያለ ተጨማሪ ክፍያ ይጓጓዛሉ።',
        },
      ],
      requestStepsTitle: 'በመናኸሪያው ውስጥ እገዛ እንዴት መጠየቅ ይቻላል?',
      requestSteps: [
        {
          step: '01',
          title: '30 ደቂቃ ቀድመው ይድረሱ',
          detail: 'ሠራተኞቻችን ከአሽከርካሪው ጋር አቀናጅተው እንዲያዘጋጁልዎ ቀድመው ይምጡ።',
        },
        {
          step: '02',
          title: 'የመረጃ ጠረጴዛ (Gate A)',
          detail: 'በዋናው መግቢያ አጠገብ ያለውን ጠረጴዛ ያግኙ ወይም በEmergency Desk ይደውሉ።',
        },
        {
          step: '03',
          title: 'አጃቢ ቅድሚያ መሳፈር',
          detail: 'ሠራተኛችን እስከ መሳፈሪያው እና ፊት ለፊት ወንበር ድረስ ይሸኝዎታል።',
        },
      ],
      companionTitle: 'ከረዳት ጋር መጓዝ',
      companionBody: 'ረዳትዎ በቅድሚያ መስመር አብሮዎት መግባት እና ቦታ ካለ አጠገብዎ መቀመጥ ይችላል።',
      assistanceBannerTitle: 'አፋጣኝ እገዛ ይፈልጋሉ?',
      assistanceBannerBody: 'የድንገተኛ ጊዜ ጠረጴዛውን ይደውሉ ወይም በGate A አካባቢ ያለውን ሠራተኛ ያነጋግሩ።',
    },
    paymentsTickets: {
      heading: 'ክፍያዎችና ትኬቶች',
      intro:
        'ስለ ይፋዊ የብር (ETB) ታሪፎች፣ የQR ትኬቶች፣ የአሽከርካሪ ቅድመ-ክፍያ ዋሌት፣ አውቶማቲክ የመውጫ በር እና የትራፊክ ፖሊስ ፍተሻ ሙሉ መረጃ።',
      passengerTitle: 'ለመንገደኞች፡ ዲጂታል ትኬትና ይፋዊ ታሪፍ',
      passengerCards: [
        {
          title: 'በሰርቨር የተረጋገጠ ይፋዊ ታሪፍ',
          description: 'ሁሉም ታሪፎች በመናኸሪያው አስተዳደር በብር (ETB) ተወስነው በግልጽ ይታያሉ። ከታሪፍ በላይ መክፈል አይፈቀድም።',
        },
        {
          title: 'የQR ዲጂታል ትኬት',
          description: 'በመተግበሪያው ወንበር አስይዘው የQR ትኬትዎን በስልክዎ ብቻ ማሳየት ይችላሉ።',
        },
        {
          title: 'የክፍያ ቅሬታና ተመላሽ',
          description: 'ከታሪፍ በላይ ክፍያ ወይም ድርብ ክፍያ ካጋጠመዎት ታርጋና የትኬት ኮድ በመያዝ ለመናኸሪያው ቢሮ ያሳውቁ።',
        },
      ],
      walletTitle: 'ለአሽከርካሪዎች፡ ቅድመ-ክፍያ ዋሌት እና አውቶማቲክ የመውጫ ክፍያ',
      walletIntro:
        'እያንዳንዱ የተመዘገበ አሽከርካሪ ከQR ካርዱ ጋር የተገናኘ የብር (ETB) ዋሌት አለው። ከእንግዲህ የመውጫ ትኬት በእጅ በሰልፍ መግዛት አያስፈልግም።',
      walletSteps: [
        {
          step: '01',
          title: 'ዋሌት መሙላት (ETB)',
          detail: 'በDriver Portal ውስጥ በTelebirr፣ CBE Birr ወይም Chapa (test mode) ይሙሉ፣ ወይም በመናኸሪያው ቢሮ በጥሬ ገንዘብ ያስገቡ።',
        },
        {
          step: '02',
          title: 'የQR ካርድ በመውጫ በር ያስነብቡ',
          detail: 'ሰርቨሩ ካርዱን፣ ተሽከርካሪውን፣ ታርጋውን እና ይፋዊውን የመውጫ ክፍያ ያረጋግጣል።',
        },
        {
          step: '03',
          title: 'ክፍያና ትኬት በአንድነት',
          detail: 'ቀሪ ሂሳብ ካለ ክፍያው ተቀንሶ የQR መውጫ ትኬቱ በአንድ ጊዜ አብሮ ይፈጠራል።',
        },
        {
          step: '04',
          title: 'ማተምና በሩን መክፈት',
          detail: '"Payment successful" እና "Exit verified" ታይቶ፣ ትኬት ታትሞ፣ በሩ ተከፍቶ ጉዞው ይዘጋል።',
        },
      ],
      roadCheckTitle: 'የትራፊክ ፖሊስ መንገድ ፍተሻ',
      roadCheckBody:
        'ትራፊክ ፖሊስ በመንገድ ላይ የመውጫ ትኬቱን QR በመቃኘት ትክክለኛነት፣ ታርጋ፣ አሽከርካሪ፣ መናኸሪያ፣ የመውጫ ሰዓትና ክፍያውን ያረጋግጣል።',
      roadCheckStatuses: [
        { label: 'VALID', meaning: 'ሙሉ በሙሉ የተከፈለ እና ትክክለኛ የመውጫ ትኬት።' },
        { label: 'REUSED', meaning: 'አስቀድሞ የተጠቀመበት ትኬት።' },
        { label: 'EXPIRED', meaning: 'የመጠቀሚያ ጊዜው ያለፈበት ትኬት።' },
        { label: 'REFUNDED', meaning: 'ክፍያው የተመለሰ ትኬት፤ አሁን ተቀባይነት የለውም።' },
        { label: 'FAKE / INVALID', meaning: 'ሐሰተኛ ወይም ያልተመዘገበ ትኬት።' },
      ],
      securityTitle: 'የክፍያ ጥበቃ ደንቦች',
      securityPoints: [
        'የመውጫ ክፍያውን ሰርቨሩ ብቻ ይወስናል፤ የበሩ ስክሪን መቀየር አይችልም።',
        'በተደጋጋሚ ማንበብ (scan) ሁለት ጊዜ ክፍያ አያስከፍልም።',
        'ፕሪንተር ወይም ኔትወርክ ቢቋረጥ ትኬቱ ይቀመጣል፤ ያለ ተጨማሪ ክፍያ እንደገና ይታተማል።',
        'ሂሳብ ካነሰ "Insufficient balance" አሳይቶ በሩ ተዘግቶ ይቆያል።',
        'PIN ወይም የባንክ መረጃ በፍጹም አይቀመጥም።',
        'ሁሉም ክፍያዎችና በሰራተኛ የተደረጉ ማስተካከያዎች ከሠራተኛ ስም እና ምክንያት ጋር በኦዲት መዝገብ ይቀመጣሉ።',
      ],
      liveTariffsTitle: 'ወቅታዊ ይፋዊ የመስመር ታሪፎች (ቀጥታ)',
      liveTariffsEmpty: 'ለጊዜው የታተመ ታሪፍ የለም።',
      colDestination: 'መዳረሻ',
      colVehicleType: 'የተሽከርካሪ ዓይነት',
      colOfficialFare: 'ይፋዊ ታሪፍ',
      colDistance: 'ርቀት',
    },
    tipsFaqs: {
      heading: 'የጉዞ ምክሮችና ተደጋጋሚ ጥያቄዎች',
      intro: 'ለስላሳ ጉዞ ጠቃሚ ምክሮች እና የተለመዱ ጥያቄዎች ፈጣን መልስ።',
      tipsTitle: 'የጉዞ ምክሮች',
      tips: [
        {
          title: 'ከመውጣትዎ በፊት ቀጥታ ሁኔታን ይመልከቱ',
          description: 'ለአዲስ አበባ፣ ቢሾፍቱ፣ አሰላ እና ሀዋሳ መስመሮች ቀሪ ወንበሮችን እና መኪኖችን አስቀድመው ያረጋግጡ።',
        },
        {
          title: '20–30 ደቂቃ ቀድመው ይድረሱ',
          description: 'በጠዋት ሰዓት፣ አርብ ከሰዓት እና በበዓላት ተጨማሪ ጊዜ ይያዙ።',
        },
        {
          title: 'ንብረትዎን ይጠብቁ',
          description: 'ስልክ፣ ገንዘብ እና መታወቂያ በእጅ ቦርሳዎ ይያዙ።',
        },
        {
          title: 'የQR ትኬትዎን ስክሪንሾት ያስቀምጡ',
          description: 'ኔትወርክ ቢዳከም እንኳ ትኬትዎን በቀላሉ ለማሳየት ይረዳዎታል።',
        },
      ],
      corridorsTitle: 'በብዛት የሚጎበኙ መስመሮች',
      corridorsBody: 'አዲስ አበባ፣ ቢሾፍቱ፣ ሞጆ፣ አሰላ፣ ሀዋሳ፣ ዝዋይ (ባቱ)፣ መተሐራ እና ድሬዳዋ/ሐረር ከፍተኛ የመነሻ ድግግሞሽ አላቸው።',
      faqsTitle: 'ተደጋጋሚ ጥያቄዎች',
      allCategories: 'ሁሉም',
      categoryLabels: {
        tickets: 'ትኬትና ታሪፍ',
        wallet: 'ዋሌትና በር',
        station: 'መናኸሪያ',
        accessibility: 'ተደራሽነት',
        safety: 'ደህንነት',
      },
      faqs: [
        {
          id: 'faq-am-1',
          category: 'station',
          question: 'መኪናዬ ከየትኛው በር እንደሚነሳ እንዴት አውቃለሁ?',
          answer: 'ከላይኛው ማውጫ "Check Live Departures" ከፍተው መዳረሻዎን ይፈልጉ፤ የበር ቁጥሩን እና ታርጋውን ያያሉ።',
        },
        {
          id: 'faq-am-2',
          category: 'wallet',
          question: 'አሽከርካሪዎች ዋሌታቸውን እንዴት ይሞላሉ?',
          answer: 'በDriver Portal ውስጥ በTelebirr፣ CBE Birr ወይም Chapa (test mode)፣ ወይም በመናኸሪያው ቢሮ በቀጥታ መሙላት ይችላሉ።',
        },
        {
          id: 'faq-am-3',
          category: 'wallet',
          question: 'ካርዱ ሁለት ጊዜ ቢነበብ ሁለት ጊዜ ይከፈላል?',
          answer: 'አይከፈልም። ስርዓቱ ድርብ ክፍያን ይከላከላል፤ ትኬቱም ያለ ተጨማሪ ክፍያ እንደገና ይታተማል።',
        },
        {
          id: 'faq-am-4',
          category: 'safety',
          question: 'ትራፊክ ፖሊስ ትኬቱን እንዴት ያረጋግጣል?',
          answer: 'የመውጫ ትኬቱን QR በመቃኘት ታርጋ፣ አሽከርካሪ፣ ሰዓት እና ክፍያውን በቀጥታ ያረጋግጣል።',
        },
        {
          id: 'faq-am-5',
          category: 'accessibility',
          question: 'ለዊልቼር ወይም መርጃ መሣሪያ ተጨማሪ ክፍያ አለ?',
          answer: 'የለም። ሁሉም የእንቅስቃሴ መርጃ መሣሪያዎች በነፃ ይጓጓዛሉ።',
        },
      ],
    },
    rightsRules: {
      heading: 'በጉዞ ላይ ያሉ መብቶችዎ እና ደንቦች',
      intro:
        'ከአዳማ ስማርት መናኸሪያ የሚነሳ እያንዳንዱ መንገደኛ በግልጽ የደህንነት መስፈርቶች ስር ይጓዛል። መብቶችዎን እና ደንቦችን ማወቅ ጉዞውን ደህንነቱ የተጠበቀ እና የተከበረ ያደርገዋል።',
      rightsTitle: 'የመንገደኞች መብቶች',
      rightsCards: [
        {
          title: 'ይፋዊና ግልጽ ታሪፍ',
          description: 'በሰሌዳው እና በመተግበሪያው ላይ የተገለጸውን ይፋዊ የብር (ETB) ታሪፍ ብቻ የመክፈል መብት አለዎት።',
        },
        {
          title: 'ደህንነታቸው የተረጋገጡ ተሽከርካሪዎች',
          description: 'በQR በር የሚወጣ እያንዳንዱ ተሽከርካሪ የተመዘገበ እና ፈቃድ ያለው አሽከርካሪ ያለው መሆን አለበት።',
        },
        {
          title: 'ደረሰኝና የተመላሽ ጥበቃ',
          description: 'ዲጂታል ወይም የታተመ ትኬት የማግኘት እና ድርብ ክፍያ ወይም ስረዛ ሲያጋጥም ተመላሽ የመጠየቅ መብት አለዎት።',
        },
        {
          title: 'አክብሮትና ቅድሚያ መሳፈር',
          description: 'አካል ጉዳተኞች፣ አረጋውያን እና ነፍሰ ጡር እናቶች የቅድሚያ መሳፈር እና የፊት ወንበር መብት አላቸው።',
        },
      ],
      rulesTitle: 'በተሽከርካሪ ውስጥ መከበር ያለባቸው ደንቦች',
      rulesCards: [
        {
          title: 'ትኬትና ፍተሻ',
          description: 'የQR ትኬትዎን እስከ መዳረሻዎ ድረስ ይያዙ፤ በትራፊክ ፖሊስ ወይም ተቆጣጣሪ ሲጠየቁ ያሳዩ።',
        },
        {
          title: 'የወንበር ደህንነት',
          description: 'የደህንነት ቀበቶ ባለበት ይሰሩ፣ ተሽከርካሪው በእንቅስቃሴ ላይ ሳለ ተቀምጠው ይቆዩ እና የአሽከርካሪውን መመሪያ ያክብሩ።',
        },
        {
          title: 'ዕቃና ክፍት መተላለፊያ',
          description: 'መተላለፊያዎች እና የአደጋ ጊዜ መውጫዎች ሁልጊዜ ክፍት መሆን አለባቸው፤ ትላልቅ ሻንጣዎችን በዕቃ ማስቀመጫ ያስቀምጡ።',
        },
        {
          title: 'ሌሎች መንገደኞችን ማክበር',
          description: 'የስልክ ድምፅ ይቀንሱ፣ ተሽከርካሪውን ንፁህ ይጠብቁ እና የቅድሚያ ወንበሮችን ለተገቢው መንገደኛ ይልቀቁ።',
        },
      ],
      prohibitedTitle: 'በተሽከርካሪ ውስጥ የተከለከሉ ነገሮች',
      prohibitedItems: [
        'ሲጋራ ማጨስ፣ አልኮል መጠጣት ወይም ቆሻሻ መጣል።',
        'ተቀጣጣይ ነዳጅ፣ የጋዝ ሲሊንደር፣ አደገኛ ኬሚካል ወይም ፈንጂዎች።',
        'የጦር መሣሪያዎች እና በሕግ የተከለከሉ ዕቃዎች።',
        'ሌሎችን ማስፈራራት፣ ረብሻ መፍጠር ወይም አሽከርካሪውን ማወክ።',
      ],
      reportTitle: 'ጥሰት ወይም የደህንነት ችግር እንዴት ሪፖርት ያደርጋሉ?',
      reportBody: 'መብትዎ ከተጣሰ ወይም ከታሪፍ በላይ ክፍያ ከተጠየቁ ወዲያውኑ ሪፖርት ያድርጉ።',
      reportSteps: [
        { step: '01', title: 'መረጃውን ይያዙ', detail: 'የተሽከርካሪውን ታርጋ፣ መስመር፣ ማህበር እና ሰዓት ይመዝግቡ።' },
        { step: '02', title: 'ፖሊስ ወይም ሠራተኞችን ያግኙ', detail: 'በContact Us ገጽ ባሉት ቀጥታ ስልኮች ወዲያውኑ ይደውሉ።' },
        { step: '03', title: 'ይፋዊ ክትትል', detail: 'የመናኸሪያው አስተዳደር የQR መውጫ መዝገብን እንዲያረጋግጥ የትኬት ኮድዎን ይያዙ።' },
      ],
    },
    contact: {
      heading: 'ያግኙን',
      intro: 'ለመንገደኞች እገዛ፣ ድንገተኛ ጊዜ፣ የጠፋ ዕቃ፣ ታሪፍ ቅሬታ እና የዋሌት አገልግሎት ያግኙን።',
      emergencyTitle: 'ቀጥታ የመናኸሪያና የድንገተኛ ጊዜ ስልኮች',
      emergencySubtitle: 'በስልክዎ ቁጥሩን በመንካት በቀጥታ ይደውሉ።',
      deskEmergencyLabel: 'የመናኸሪያ ድንገተኛ ጠረጴዛ',
      deskCityPoliceLabel: 'የከተማ ፖሊስ ጠረጴዛ',
      deskTrafficPoliceLabel: 'የትራፊክ ፖሊስ',
      deskSmsLabel: 'SMS ድንገተኛ ቁጥር',
      callNow: 'ይደውሉ',
      stationLocationTitle: 'አድራሻና የስራ ሰዓት',
      stationAddress: 'አዳማ ዋና አውቶቡስ መናኸሪያ (ስማርት ተርሚናል)፣ አዳማ፣ ኦሮሚያ፣ ኢትዮጵያ',
      openingHoursLabel: 'የስራ ሰዓት',
      serviceDesksTitle: 'በመናኸሪያው ያሉ የአገልግሎት ጠረጴዛዎች',
      serviceDesks: [
        {
          name: 'የመረጃ እና ተደራሽነት ጠረጴዛ',
          location: 'ዋና አዳራሽ · ከGate A አጠገብ',
          hours: 'በየቀኑ · 05:30 – 21:00 EAT',
          detail: 'የበር አቅጣጫ እና የአካል ጉዳተኞች እገዛ።',
        },
        {
          name: 'የትኬት እና አሽከርካሪ ዋሌት ቢሮ',
          location: 'የአስተዳደር ሕንፃ · ምድር ቤት',
          hours: 'በየቀኑ · 06:00 – 20:00 EAT',
          detail: 'ዋሌት መሙላት፣ ትኬት ማተም እና የታሪፍ ጥያቄዎች።',
        },
        {
          name: 'የጠፋና የተገኘ ዕቃ ቢሮ',
          location: 'ማዕከላዊ መጠበቂያ አዳራሽ',
          hours: 'በየቀኑ · 06:30 – 20:00 EAT',
          detail: 'የጠፉ ዕቃዎችን መመዝገብ እና መረከብ።',
        },
      ],
      printSummary: 'መመሪያውን አትም',
      responseNote: 'አስቸኳይ የደህንነት ጉዳይ ካለ በቀጥታ የድንገተኛ ጊዜ ስልኩን ወይም ፖሊስን ያግኙ።',
    },
  },
};

export const HELP_TRANSLATIONS: Record<LanguageCode, HelpBundle> = {
  ...HELP_TRANSLATIONS_BASE,
  ti: HELP_TRANSLATIONS_BASE.en,
  wal: HELP_TRANSLATIONS_BASE.en,
};
