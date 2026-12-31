import type {
  CityMayorRecord,
  CityPhoto,
  CityRecord,
  CityRouteRecord,
  CityRouteVehicleType,
  CityStatus,
  MayorDegreeLevel,
  MayorEducationEntry,
} from '../src/types';

export const VALID_DEGREE_LEVELS: ReadonlyArray<MayorDegreeLevel> = [
  "Bachelor's",
  "Master's",
  'PhD',
];

export const VALID_CITY_STATUSES: ReadonlyArray<CityStatus> = ['Draft', 'Published', 'Hidden'];
export const VALID_VEHICLE_TYPES: ReadonlyArray<CityRouteVehicleType> = [
  'Minibus',
  'Midi-Bus',
  'Bus',
  'Coach Bus',
];

const DEFAULT_SOURCE =
  'Central Statistical Agency of Ethiopia (CSA) & Oromia Regional Government';
const DEFAULT_CHECKED_DATE = '2025-12-01';

export function cleanText(raw: unknown, maxLen = 400): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafePhotoUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/public/city-media/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function detectImageExtensionByMagicBytes(
  buf: Buffer
): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function formatMayorSummary(mayor?: CityMayorRecord): string {
  if (!mayor || (!mayor.fullNameEn && !mayor.fullNameOm && !mayor.fullNameAm)) {
    return 'None';
  }
  const name = mayor.fullNameEn || mayor.fullNameOm || mayor.fullNameAm;
  const parts = [name];
  if (mayor.title) parts.push(mayor.title);
  if (mayor.termStartYear) parts.push(`since ${mayor.termStartYear}`);
  if (!mayor.visible) parts.push('Hidden');
  return parts.join(' · ');
}

export function hasMayorChanged(prev?: CityMayorRecord, next?: CityMayorRecord): boolean {
  const norm = (m?: CityMayorRecord) =>
    JSON.stringify({
      en: m?.fullNameEn || '',
      om: m?.fullNameOm || '',
      am: m?.fullNameAm || '',
      title: m?.title || '',
      photoUrl: m?.photoUrl || '',
      photoAlt: m?.photoAlt || '',
      education: (m?.education || []).map((e) => ({
        d: e.degreeLevel,
        f: e.fieldOfStudy,
        i: e.institution,
      })),
      placeOfBirth: m?.placeOfBirth || '',
      age: m?.age ?? null,
      termStartYear: m?.termStartYear ?? null,
      note: m?.note || '',
      source: m?.source || '',
      lastCheckedDate: m?.lastCheckedDate || '',
      visible: m?.visible !== false,
    });
  return norm(prev) !== norm(next);
}

export interface MayorValidationResult {
  error?: string;
  mayor?: CityMayorRecord;
}

export function validateMayorPayload(raw: unknown): MayorValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { mayor: undefined };
  }
  const m = raw as Record<string, unknown>;
  const fullNameEn = cleanText(m.fullNameEn, 120);
  const fullNameOm = cleanText(m.fullNameOm, 120);
  const fullNameAm = cleanText(m.fullNameAm, 120);
  const title = cleanText(m.title, 80);
  const photoUrl = cleanText(m.photoUrl, 400);
  const photoAlt = cleanText(m.photoAlt, 180);
  const placeOfBirth = cleanText(m.placeOfBirth, 140);
  const note = cleanText(m.note, 500);
  const source = cleanText(m.source, 220);
  const lastCheckedDate = cleanText(m.lastCheckedDate, 20);
  const visible = m.visible !== false;
  const permissionConfirmed = Boolean(m.permissionConfirmed);

  if (photoUrl) {
    const allowedMayorUrl =
      photoUrl.startsWith('/api/public/city-media/') ||
      photoUrl.startsWith('/assets/') ||
      isSafeHttpsUrl(photoUrl);
    if (!allowedMayorUrl) {
      return {
        error: 'Mayor photo URL must be an uploaded photo, /assets/ path, or https:// link.',
      };
    }
    if (!photoAlt) {
      return { error: 'Alt text is required when a mayor photo is attached.' };
    }
  }

  let age: number | undefined;
  if (m.age !== undefined && m.age !== null && String(m.age).trim() !== '') {
    const parsedAge = Number(m.age);
    if (!Number.isFinite(parsedAge) || !Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      return { error: 'Mayor age must be a whole number between 18 and 120.' };
    }
    age = parsedAge;
  }

  let termStartYear: number | undefined;
  if (
    m.termStartYear !== undefined &&
    m.termStartYear !== null &&
    String(m.termStartYear).trim() !== ''
  ) {
    const yr = Number(m.termStartYear);
    if (
      !Number.isFinite(yr) ||
      !Number.isInteger(yr) ||
      yr < 1900 ||
      yr > new Date().getFullYear() + 1
    ) {
      return { error: 'Mayor term start year must be a valid year.' };
    }
    termStartYear = yr;
  }

  const education: MayorEducationEntry[] = [];
  if (Array.isArray(m.education)) {
    for (const row of m.education.slice(0, 10)) {
      if (!row || typeof row !== 'object') continue;
      const e = row as Record<string, unknown>;
      const fieldOfStudy = cleanText(e.fieldOfStudy, 120);
      const institution = cleanText(e.institution, 160);
      const degRaw = cleanText(e.degreeLevel, 30);
      if (!fieldOfStudy && !institution) continue;
      if (!VALID_DEGREE_LEVELS.includes(degRaw as MayorDegreeLevel)) {
        return {
          error: "Each education entry degree level must be Bachelor's, Master's, or PhD.",
        };
      }
      education.push({
        id: cleanText(e.id, 40) || `edu-${Date.now()}-${education.length}`,
        degreeLevel: degRaw as MayorDegreeLevel,
        fieldOfStudy,
        institution,
      });
    }
  }

  const hasAnyContent = Boolean(
    fullNameEn ||
      fullNameOm ||
      fullNameAm ||
      photoUrl ||
      note ||
      placeOfBirth ||
      age !== undefined ||
      education.length > 0
  );
  if (!hasAnyContent) {
    return { mayor: undefined };
  }

  return {
    mayor: {
      fullNameEn,
      fullNameOm,
      fullNameAm,
      title,
      photoUrl: photoUrl || undefined,
      photoAlt: photoAlt || undefined,
      education: education.length > 0 ? education : undefined,
      placeOfBirth: placeOfBirth || undefined,
      age,
      termStartYear,
      note: note || undefined,
      source,
      lastCheckedDate,
      visible,
      permissionConfirmed: photoUrl ? permissionConfirmed : undefined,
    },
  };
}

export function toCitySlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function createSeedCities(nowIso: string): CityRecord[] {
  return [
    {
      id: 'city-adama',
      slug: 'adama',
      nameEn: 'Adama',
      nameOm: 'Adaamaa',
      nameAm: 'አዳማ',
      region: 'Oromia',
      zone: 'East Shewa Zone',
      shortDescriptionEn:
        'A vibrant Great Rift Valley commercial and transit hub linking Addis Ababa with eastern and southern Ethiopia.',
      shortDescriptionOm:
        'Giddugala daldalaa fi geejjibaa Sulula Qiinxamaa kan Finfinnee gara bahaa fi kibba Itoophiyaatti wal-qunnamsiisu.',
      shortDescriptionAm:
        'አዲስ አበባን ከምስራቅና ደቡብ ኢትዮጵያ ጋር የሚያገናኝ የስምጥ ሸለቆ ዋና የንግድና የትራንስፖርት ማዕከል።',
      historyEn:
        'Founded in 1916 along the Ethio-Djibouti railway line, Adama (formerly known as Nazret) grew rapidly into a major commercial center, industrial zone, and regional transit crossroads in Oromia.',
      historyOm:
        'Bara 1916tti daandii baaburaa Itoophiyaa-Jibuutii cinaatti kan hundeeffamte Adaamaan, giddugala daldalaa, industirii fi imalaa Oromiyaa isa guddaa taatee guddatte.',
      historyAm:
        'በ1916 ዓ.ም በኢትዮ-ጅቡቲ የባቡር መስመር ዳር የተመሰረተችው አዳማ (ናዝሬት) በፍጥነት በማደግ የኦሮሚያ ታላቅ የንግድ፣ የኢንዱስትሪና የትራንስፖርት ማዕከል ሆናለች።',
      yearFounded: 1916,
      population: 480175,
      populationYear: 2023,
      elevationM: 1712,
      areaKm2: 133.6,
      mainEconomyEn: 'Trade, manufacturing, hospitality, dry-port logistics, and regional transport.',
      mainEconomyOm: 'Daldala, industirii, tajaajila keessummeessaa, loojistikii fi geejjiba naannoo.',
      mainEconomyAm: 'ንግድ፣ ማኑፋክቸሪንግ፣ ሆቴልና ቱሪዝም፣ ሎጂስቲክስ እና ክልላዊ ትራንስፖርት።',
      notablePlaces: [
        'Adama Monument & City Square',
        'Adama Science and Technology University (ASTU)',
        'Sodere Hot Springs (nearby)',
        'Adama Industrial Park',
      ],
      latitude: 8.54,
      longitude: 39.27,
      photos: [
        {
          id: 'ph-adama-1',
          url: '/assets/media/Adama-Monument-1024x985_9cdb5e84.jpg',
          captionEn: 'Adama City Monument',
          captionOm: 'Siidaa Magaalaa Adaamaa',
          captionAm: 'የአዳማ ከተማ ሀውልት',
        },
        {
          id: 'ph-adama-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Regional main avenue & business district',
          captionOm: 'Daandii guddaa magaalaa fi giddugala daldalaa',
          captionAm: 'የከተማዋ ዋና መንገድና የንግድ አካባቢ',
        },
      ],
      station: {
        name: 'Adama Smart Station',
        address: 'Adama Main Bus Terminal, Kebele 04, Adama, Oromia',
        latitude: 8.5414,
        longitude: 39.2689,
        openingHours: '04:30 – 22:30 EAT (Daily)',
        phone: '+251 22 111 0911',
      },
      officialWebsiteUrl: 'https://adamacity.gov.et',
      mayor: {
        fullNameEn: 'Hailu Jelde',
        fullNameOm: 'Haayiluu Jaldee',
        fullNameAm: 'ሀይሉ ጀልዴ',
        title: 'Mayor of Adama City',
        education: [
          {
            id: 'edu-adama-ba-math',
            degreeLevel: "Bachelor's",
            fieldOfStudy: 'Mathematics',
            institution: 'Mekelle University (Ethiopia)',
          },
          {
            id: 'edu-adama-ma-econ',
            degreeLevel: "Master's",
            fieldOfStudy: 'International Economics',
            institution: 'University of International Business and Economics (China)',
          },
        ],
        termStartYear: 2020,
        source: 'https://amalicities.africa/about-4/hailu-jelde/',
        lastCheckedDate: '2026-12-29',
        visible: true,
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-bishoftu',
      slug: 'bishoftu',
      nameEn: 'Bishoftu',
      nameOm: 'Bishooftuu',
      nameAm: 'ቢሾፍቱ',
      region: 'Oromia',
      zone: 'East Shewa Zone',
      shortDescriptionEn:
        'A resort and crater-lake city southeast of Addis Ababa known for serene lakes, flower farms, and Irreecha celebrations.',
      shortDescriptionOm:
        'Magaalaa haroowwan ibiddaan uumamanii fi ayyaana Irreechaa Hora Harsadeetiin beekamtu.',
      shortDescriptionAm:
        'በተፈጥሮ እሳተ ገሞራ ሀይቆቿ፣ በሪዞርቶቿ እና በኢሬቻ በዓል የምትታወቅ ውብ ከተማ።',
      historyEn:
        'Established in 1917 along the railway corridor, Bishoftu (formerly Debre Zeyit) grew around its volcanic crater lakes into a leading tourism, aviation training, and agricultural research center.',
      historyOm:
        'Bara 1917tti daandii baaburaa cinaatti kan hundeeffamte Bishooftuun haroowwan ishee uumamaa waliin giddugala tuurizimii fi qorannoo qonnaa taatee guddatte.',
      historyAm:
        'በ1917 ዓ.ም የተመሰረተችው ቢሾፍቱ (ደብረ ዘይት) በእሳተ ገሞራ ሀይቆቿ ዙሪያ በማደግ የቱሪዝም፣ የአቪዬሽንና የግብርና ምርምር ማዕከል ሆናለች።',
      yearFounded: 1917,
      population: 217964,
      populationYear: 2023,
      elevationM: 1920,
      areaKm2: 182.7,
      mainEconomyEn: 'Eco-tourism, floriculture, poultry & livestock research, light industry, and hospitality.',
      mainEconomyOm: 'Tuurizimii, qonna abaaboo, qorannoo beeyladaa fi industiriiwwan xixiqqaa.',
      mainEconomyAm: 'ኢኮ-ቱሪዝም፣ የአበባ እርሻ፣ የእንስሳት ምርምር እና ቀላል ኢንዱስትሪዎች።',
      notablePlaces: [
        'Hora Harsadi Crater Lake',
        'Lake Babogaya & Lake Kuriftu',
        'Bishoftu Green Lake (Hora Arsadi)',
        'Ethiopian Agricultural Research Center',
      ],
      latitude: 8.7523,
      longitude: 38.9785,
      photos: [
        {
          id: 'ph-bishoftu-1',
          url: '/assets/cities/bishoftu_crater_lake.jpg',
          captionEn: 'Volcanic crater lake surrounded by hills',
          captionOm: 'Haroo Bishooftuu naannoo gaarreentiin marfame',
          captionAm: 'በአረንጓዴ ተራሮች የተከበበ የቢሾፍቱ ሀይቅ',
        },
        {
          id: 'ph-bishoftu-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Main corridor through Bishoftu',
          captionOm: 'Daandii guddaa Bishooftuu',
          captionAm: 'የቢሾፍቱ ዋና መንገድ',
        },
      ],
      station: {
        name: 'Bishoftu Main Bus Station',
        address: 'Highway 1, Central Bishoftu, East Shewa, Oromia',
        latitude: 8.7485,
        longitude: 38.9831,
        openingHours: '05:00 – 21:00 EAT (Daily)',
        phone: '+251 11 433 0124',
      },
      officialWebsiteUrl: 'https://bishoftu.et',
      mayor: {
        fullNameEn: 'Alemayehu Asefa',
        fullNameOm: 'Alamaayyoo Asaffaa',
        fullNameAm: 'አለማየሁ አሰፋ',
        title: 'Mayor',
        source: 'Bishoftu City Administration & AMALI Cities Initiative',
        lastCheckedDate: DEFAULT_CHECKED_DATE,
        visible: true,
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-mojo',
      slug: 'mojo',
      nameEn: 'Mojo',
      nameOm: 'Mojoo',
      nameAm: 'ሞጆ',
      region: 'Oromia',
      zone: 'East Shewa Zone',
      shortDescriptionEn:
        'A strategic logistics and dry-port town connecting the Addis Ababa–Adama expressway with the Hawassa southern highway.',
      shortDescriptionOm:
        'Magaalaa buufata gogaa fi loojistikii daandii saffisaa Finfinnee-Adaamaa gara Hawaasaatti wal-qabsiistu.',
      shortDescriptionAm:
        'የአዲስ አበባ-አዳማ ፈጣን መንገድን ከሀዋሳ መስመር ጋር የምታገናኝ ስትራቴጂካዊ የደረቅ ወደብና ሎጂስቲክስ ከተማ።',
      historyEn:
        'Developing as a railway station town in the early 20th century, Mojo rose to national economic importance with the opening of the Mojo Dry Port, leather tanneries, and the expressway junction.',
      historyOm:
        'Jaarraa 20ffaa keessa akka buufata baaburaatti kan hundoofte Mojoon buufata gogaa fi daandiiwwan gurguddoon dinagdee biyyaa keessatti gahee olaanaa qabdi.',
      historyAm:
        'በ20ኛው መቶ ክፍለ ዘመን መጀመሪያ የባቡር ጣቢያ ሆና የጀመረችው ሞጆ በደረቅ ወደቧ፣ በቆዳ ፋብሪካዎቿ እና በፈጣን መንገድ መጋጠሚያነቷ ታዋቂ ናት።',
      yearFounded: 1917,
      population: 69130,
      populationYear: 2023,
      elevationM: 1788,
      areaKm2: 31.4,
      mainEconomyEn: 'Dry-port logistics, leather manufacturing, grain milling, and highway transit services.',
      mainEconomyOm: 'Buufata gogaa, warshaa gogaa, daldala midhaanii fi tajaajila geejjibaa.',
      mainEconomyAm: 'የደረቅ ወደብ ሎጂስቲክስ፣ የቆዳ ማምረቻ፣ እህል ወፍጮ እና የመንገድ ትራንስፖርት።',
      notablePlaces: [
        'Mojo Dry Port & Terminal',
        'Mojo–Hawassa Expressway Junction',
        'Mojo River Bridge',
      ],
      latitude: 8.5868,
      longitude: 39.1211,
      photos: [
        {
          id: 'ph-mojo-1',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Mojo commercial corridor',
          captionOm: 'Naannoo daldalaa Mojoo',
          captionAm: 'የሞጆ የንግድ መስመር',
        },
        {
          id: 'ph-mojo-2',
          url: '/assets/cities/bishoftu_crater_lake.jpg',
          captionEn: 'Surrounding East Shewa highlands',
          captionOm: 'Lafti ol-ka’aa Shawaa Bahaa',
          captionAm: 'የምስራቅ ሸዋ ዙሪያ መልክዓ ምድር',
        },
      ],
      station: {
        name: 'Mojo Junction Bus Station',
        address: 'Mojo Main Junction, East Shewa, Oromia',
        latitude: 8.5892,
        longitude: 39.1194,
        openingHours: '05:00 – 20:30 EAT (Daily)',
        phone: '+251 22 116 0210',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-meki',
      slug: 'meki',
      nameEn: 'Meki',
      nameOm: 'Maqii',
      nameAm: 'መቂ',
      region: 'Oromia',
      zone: 'East Shewa Zone',
      shortDescriptionEn:
        'A fertile Rift Valley agricultural town famed across Ethiopia for irrigated vegetables, tomatoes, onions, and riverfront trade.',
      shortDescriptionOm:
        'Magaalaa qonna jallisii kuduraa fi muduraatiin Itoophiyaa guutuutti beekamtu.',
      shortDescriptionAm:
        'በመስኖ አትክልትና ፍራፍሬ ምርት (ቲማቲም፣ ሽንኩርት) በኢትዮጵያ የምትታወቅ የስምጥ ሸለቆ ከተማ።',
      historyEn:
        'Sitting on the banks of the Meki River in Dugda woreda, Meki grew during the mid-20th century into one of central Ethiopia’s busiest fresh-produce collection and market hubs.',
      historyOm:
        'Laga Maqii qarqaraatti kan hundoofte Maqiin giddugala oomishaa fi gurgurtaa kuduraa fi muduraa isa guddaa taatee guddatte.',
      historyAm:
        'በመቂ ወንዝ ዳር የምትገኘው መቂ በመካከለኛው 20ኛው ክፍለ ዘመን አድጋ የኢትዮጵያ ዋና የአትክልትና ፍራፍሬ ገበያ ሆናለች።',
      yearFounded: 1938,
      population: 66840,
      populationYear: 2023,
      elevationM: 1660,
      areaKm2: 24.5,
      mainEconomyEn: 'Irrigated horticulture, vegetable trading, grain farming, and agro-processing.',
      mainEconomyOm: 'Qonna jallisii, daldala kuduraa fi midhaanii.',
      mainEconomyAm: 'የመስኖ አትክልትና ፍራፍሬ፣ የግብርና ንግድ እና የምግብ ማቀነባበሪያ።',
      notablePlaces: [
        'Meki River & Bridge',
        'Meki Fresh Produce Market',
        'Dugda Agricultural Belt',
      ],
      latitude: 8.1518,
      longitude: 38.8211,
      photos: [
        {
          id: 'ph-meki-1',
          url: '/assets/cities/rift_valley_lake.jpg',
          captionEn: 'Great Rift Valley landscape near Meki',
          captionOm: 'Uumama Sulula Qiinxamaa naannoo Maqii',
          captionAm: 'በመቂ ዙሪያ ያለው የስምጥ ሸለቆ መልክዓ ምድር',
        },
        {
          id: 'ph-meki-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Central market road',
          captionOm: 'Daandii gabaa giddugaleessaa',
          captionAm: 'የመቂ ዋና ገበያ መንገድ',
        },
      ],
      station: {
        name: 'Meki Bus Station',
        address: 'Rift Valley Highway, Meki Town, East Shewa, Oromia',
        latitude: 8.1544,
        longitude: 38.8235,
        openingHours: '05:00 – 20:00 EAT (Daily)',
        phone: '+251 22 118 0144',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-asella',
      slug: 'asella',
      nameEn: 'Asella',
      nameOm: 'Asallaa',
      nameAm: 'አሰላ',
      region: 'Oromia',
      zone: 'Arsi Zone',
      shortDescriptionEn:
        'A cool highland capital in Arsi celebrated worldwide as the hometown of legendary Ethiopian distance runners and wheat fields.',
      shortDescriptionOm:
        'Magaalaa Arsiitti argamtu kan atileetota bebbeekamoo fi oomisha qamadiitiin addunyaatti beekamtu.',
      shortDescriptionAm:
        'በዓለም አቀፍ ታዋቂ የረጅም ርቀት ሯጮች መፍለቂያነቷ እና በስንዴ ምርቷ የምትታወቅ የአርሲ ዞን ዋና ከተማ።',
      historyEn:
        'Founded in the late 19th century on the slopes of Mount Chilalo, Asella serves as the administrative capital of Arsi Zone and Ethiopia’s renowned high-altitude athletics training ground.',
      historyOm:
        'Jaarraa 19ffaa keessa tulluu Cilaaloo jalatti kan hundeeffamte Asallaan magaalaa guddoo Arsii fi lafa leenjii atileetiksii beekamtuu dha.',
      historyAm:
        'በ19ኛው መቶ ክፍለ ዘመን መጨረሻ በጭላሎ ተራራ ግርጌ የተመሰረተችው አሰላ የአርሲ ዞን አስተዳደር ማዕከልና የአትሌቲክስ ማሰልጠኛ ከተማ ናት።',
      yearFounded: 1898,
      population: 139537,
      populationYear: 2023,
      elevationM: 2430,
      areaKm2: 46.2,
      mainEconomyEn: 'Wheat & barley farming, malt brewing, dairy, education, and sports tourism.',
      mainEconomyOm: 'Qonna qamadii fi garbuu, oomisha biqilaa, horsiisa loonii fi ispoortii.',
      mainEconomyAm: 'የስንዴና ገብስ ምርት፣ ብቅል ማምረቻ፣ የወተት ተዋጽኦ እና የስፖርት ቱሪዝም።',
      notablePlaces: [
        'Mount Chilalo Scenic Overlook',
        'Asella Athletes Training Ground',
        'Arsi University Campus',
        'Assela Malt Factory',
      ],
      latitude: 7.9519,
      longitude: 39.1369,
      photos: [
        {
          id: 'ph-asella-1',
          url: '/assets/cities/jimma_highlands_coffee.jpg',
          captionEn: 'Green highland slopes around Asella',
          captionOm: 'Gaarreen magariisa naannoo Asallaa',
          captionAm: 'በአሰላ ዙሪያ ያሉ አረንጓዴ ደጋማ አካባቢዎች',
        },
        {
          id: 'ph-asella-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Asella town avenue',
          captionOm: 'Daandii guddaa Asallaa',
          captionAm: 'የአሰላ ከተማ ዋና መንገድ',
        },
      ],
      station: {
        name: 'Asella Main Bus Terminal',
        address: 'Central Arsi Avenue, Asella, Oromia',
        latitude: 7.9551,
        longitude: 39.1342,
        openingHours: '05:00 – 20:30 EAT (Daily)',
        phone: '+251 22 331 1208',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-jimma',
      slug: 'jimma',
      nameEn: 'Jimma',
      nameOm: 'Jimmaa',
      nameAm: 'ጅማ',
      region: 'Oromia',
      zone: 'Jimma Zone',
      shortDescriptionEn:
        'The historic capital of southwestern Ethiopia’s coffee heartland, surrounded by lush highland forests and heritage palaces.',
      shortDescriptionOm:
        'Magaalaa seena-qabeettii bunaa fi bosona uumamaatiin badhaate kan Kibba-Lixa Itoophiyaatti argamtu.',
      shortDescriptionAm:
        'በቡና ምርቷ እና በታሪካዊ ቅርሶቿ የምትታወቅ የደቡብ ምዕራብ ኢትዮጵያ ዋና ከተማ።',
      historyEn:
        'Once the seat of the influential Kingdom of Jimma ruled by Abba Jifar II, Jimma developed into southwestern Ethiopia’s premier commercial, university, and Arabica coffee hub.',
      historyOm:
        'Teessoo Mootummaa Jimmaa Abbaa Jifaar 2ffaa kan turte Jimmaan giddugala daldala bunaa fi barnoota olaanaa Kibba-Lixa Itoophiyaa ti.',
      historyAm:
        'የቀድሞው የጅማ መንግስት (አባ ጅፋር ዳግማዊ) መቀመጫ የነበረችው ጅማ የደቡብ ምዕራብ ኢትዮጵያ ዋና የቡና ንግድና የትምህርት ማዕከል ናት።',
      yearFounded: 1830,
      population: 256261,
      populationYear: 2023,
      elevationM: 1780,
      areaKm2: 100.5,
      mainEconomyEn: 'Arabica coffee production & export, spices, forestry, higher education, and regional trade.',
      mainEconomyOm: 'Oomisha fi ergaa bunaa, mi’eessituu, bosonaa fi daldala.',
      mainEconomyAm: 'የቡና ምርትና ኤክስፖርት፣ ቅመማ ቅመም፣ ደን እና ከፍተኛ ትምህርት።',
      notablePlaces: [
        'Abba Jifar Palace',
        'Jimma Museum',
        'Jimma University Main Campus',
        'Kochi Coffee Market',
      ],
      latitude: 7.6734,
      longitude: 36.8344,
      photos: [
        {
          id: 'ph-jimma-1',
          url: '/assets/cities/jimma_highlands_coffee.jpg',
          captionEn: 'Lush coffee highlands surrounding Jimma',
          captionOm: 'Bosona bunaa naannoo Jimmaa',
          captionAm: 'በጅማ ዙሪያ ያሉ ለም የቡና ደኖች',
        },
        {
          id: 'ph-jimma-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Jimma regional center',
          captionOm: 'Giddugala magaalaa Jimmaa',
          captionAm: 'የጅማ ከተማ ማዕከል',
        },
      ],
      station: {
        name: 'Jimma Intercity Bus Station',
        address: 'Merkato / Agaro Road, Jimma, Oromia',
        latitude: 7.6698,
        longitude: 36.8312,
        openingHours: '04:30 – 21:00 EAT (Daily)',
        phone: '+251 47 111 0822',
      },
      mayor: {
        fullNameEn: 'Teha Kemer',
        fullNameOm: 'Xahaa Kamar',
        fullNameAm: 'ጣሀ ከመር',
        title: 'Mayor',
        source: 'Jimma City Administration Mayor Office',
        lastCheckedDate: DEFAULT_CHECKED_DATE,
        visible: true,
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-ambo',
      slug: 'ambo',
      nameEn: 'Ambo',
      nameOm: 'Amboo',
      nameAm: 'አምቦ',
      region: 'Oromia',
      zone: 'West Shewa Zone',
      shortDescriptionEn:
        'A highland spa city west of Addis Ababa renowned for naturally carbonated mineral water and scenic crater lakes.',
      shortDescriptionOm:
        'Magaalaa bishaan albuudaa uumamaa fi haroo Wanciitiin beekamtu kan Shawaa Lixaatti argamtu.',
      shortDescriptionAm:
        'በተፈጥሮ ማዕድን ውሃዋ (አምቦ ውሃ) እና በወንጪ ሀይቅ የምትታወቅ የምዕራብ ሸዋ ዞን ዋና ከተማ።',
      historyEn:
        'Founded in 1889 around natural thermal mineral springs, Ambo became famous nationwide for bottled Ambo Mineral Water and its close proximity to Wonchi Crater Lake and Guder Valley.',
      historyOm:
        'Bara 1889tti burqaa bishaan albuudaa naannootti kan hundeeffamte Amboon bishaan albuudaa Amboo fi Haroo Wanciitiin beekamti.',
      historyAm:
        'በ1889 ዓ.ም በተፈጥሮ ማዕድን ምንጮች ዙሪያ የተመሰረተችው አምቦ በአምቦ ማዕድን ውሃ እና በወንጪ እሳተ ገሞራ ሀይቅ በመላው ሀገሪቱ ትታወቃለች።',
      yearFounded: 1889,
      population: 103152,
      populationYear: 2023,
      elevationM: 2101,
      areaKm2: 38.4,
      mainEconomyEn: 'Mineral water bottling, tourism, highland farming, stone quarrying, and education.',
      mainEconomyOm: 'Oomisha bishaan albuudaa, tuurizimii, qonnaa fi barnoota.',
      mainEconomyAm: 'የማዕድን ውሃ ማሸጊያ፣ ቱሪዝም፣ የደጋ ግብርና እና ትምህርት።',
      notablePlaces: [
        'Ambo Mineral Water Factory',
        'Wonchi Crater Lake (nearby)',
        'Ambo University',
        'Guder Falls',
      ],
      latitude: 8.9833,
      longitude: 37.85,
      photos: [
        {
          id: 'ph-ambo-1',
          url: '/assets/cities/bishoftu_crater_lake.jpg',
          captionEn: 'Crater lake highlands near Ambo & Wonchi',
          captionOm: 'Haroo gaarreen naannoo Amboo fi Wancii',
          captionAm: 'በአምቦና ወንጪ አካባቢ ያሉ ደጋማ ሀይቆች',
        },
        {
          id: 'ph-ambo-2',
          url: '/assets/cities/jimma_highlands_coffee.jpg',
          captionEn: 'West Shewa highland hills',
          captionOm: 'Gaarreen Shawaa Lixaa',
          captionAm: 'የምዕራብ ሸዋ ተራራማ መልክዓ ምድር',
        },
      ],
      station: {
        name: 'Ambo Main Bus Station',
        address: 'Ambo Central Highway, West Shewa, Oromia',
        latitude: 8.9852,
        longitude: 37.8529,
        openingHours: '05:00 – 20:30 EAT (Daily)',
        phone: '+251 11 236 2190',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-shashemene',
      slug: 'shashemene',
      nameEn: 'Shashemene',
      nameOm: 'Shaashamannee',
      nameAm: 'ሻሸመኔ',
      region: 'Oromia',
      zone: 'West Arsi Zone',
      shortDescriptionEn:
        'A bustling five-way crossroads city in West Arsi linking Addis Ababa, Hawassa, Bale, Arba Minch, and Wondo Genet.',
      shortDescriptionOm:
        'Magaalaa wal-qabsiistuu daandiiwwan shanii kan Arsii Lixaatti argamtu.',
      shortDescriptionAm:
        'አዲስ አበባን፣ ሀዋሳን፣ ባሌን እና አርባ ምንጭን የምታገናኝ ታላቅ የምዕራብ አርሲ መጋጠሚያ ከተማ።',
      historyEn:
        'Originally established in the early 1900s as a trading settlement along southern caravan paths, Shashemene grew into one of Ethiopia’s busiest regional trade and cultural crossroads.',
      historyOm:
        'Jalqaba jaarraa 20ffaa keessa akka giddugala daldalaatti kan hundeeffamte Shaashamanneen giddugala geejjibaa fi daldalaa kibbaa guddaa taate.',
      historyAm:
        'በ20ኛው መቶ ክፍለ ዘመን መጀመሪያ የንግድ መንደር ሆና የተመሰረተችው ሻሸመኔ ዛሬ የደቡብ ኢትዮጵያ ትልቅ የንግድና የባህል መጋጠሚያ ሆናለች።',
      yearFounded: 1909,
      population: 218335,
      populationYear: 2023,
      elevationM: 2009,
      areaKm2: 128.9,
      mainEconomyEn: 'Regional commerce, timber & grain trading, transport services, and agriculture.',
      mainEconomyOm: 'Daldala naannoo, midhaan, muka fi tajaajila geejjibaa.',
      mainEconomyAm: 'ክልላዊ ንግድ፣ እህልና እንጨት ንግድ፣ ትራንስፖርት እና ግብርና።',
      notablePlaces: [
        'Shashemene Five-Way Highway Junction',
        'Wondo Genet Hot Springs (nearby)',
        'Senkele Swayne’s Hartebeest Sanctuary (nearby)',
      ],
      latitude: 7.2,
      longitude: 38.6,
      photos: [
        {
          id: 'ph-shash-1',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Busy commercial avenue in Shashemene',
          captionOm: 'Daandii daldalaa Shaashamannee',
          captionAm: 'የሻሸመኔ ንቁ የንግድ መንገድ',
        },
        {
          id: 'ph-shash-2',
          url: '/assets/cities/rift_valley_lake.jpg',
          captionEn: 'Rift Valley lakes corridor nearby',
          captionOm: 'Naannoo haroowwan Sulula Qiinxamaa',
          captionAm: 'በአቅራቢያ ያለው የስምጥ ሸለቆ ሀይቆች መስመር',
        },
      ],
      station: {
        name: 'Shashemene Main Bus Terminal',
        address: 'Awaso / Main Junction Road, Shashemene, Oromia',
        latitude: 7.2028,
        longitude: 38.5974,
        openingHours: '04:30 – 21:30 EAT (Daily)',
        phone: '+251 46 110 2145',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-nekemte',
      slug: 'nekemte',
      nameEn: 'Nekemte',
      nameOm: 'Naqamtee',
      nameAm: 'ነቀምቴ',
      region: 'Oromia',
      zone: 'East Wollega Zone',
      shortDescriptionEn:
        'A proud western Oromia highland hub known for rich Wollega culture, historical museums, and coffee-producing hills.',
      shortDescriptionOm:
        'Giddugala aadaa fi seenaa Wallaggaa kan gaarreen bunaa fi muuziyamii seenaatiin beekamtu.',
      shortDescriptionAm:
        'በበለጸገው የወለጋ ባህል፣ በታሪካዊ ሙዚየሟ እና በቡና አምራች ተራሮቿ የምትታወቅ የምዕራብ ኦሮሚያ ከተማ።',
      historyEn:
        'Established in the late 19th century as the center of the historic Leeqa Nekemte leadership, Nekemte remains the major urban, cultural, and educational gateway to western Oromia.',
      historyOm:
        'Jaarraa 19ffaa keessa akka giddugala bulchiinsa Leeqaa Naqamteetti kan hundoofte Naqamteen magaalaa guddoo Wallaggaa fi karra Lixa Oromiyaa ti.',
      historyAm:
        'በ19ኛው መቶ ክፍለ ዘመን መጨረሻ የተመሰረተችው ነቀምቴ የምዕራብ ኦሮሚያ ዋና የባህል፣ የትምህርት እና የንግድ መግቢያ ከተማ ናት።',
      yearFounded: 1870,
      population: 163962,
      populationYear: 2023,
      elevationM: 2088,
      areaKm2: 53.7,
      mainEconomyEn: 'Coffee, sesame & grain trade, gold & mineral commerce, higher education, and services.',
      mainEconomyOm: 'Daldala bunaa, saliixaa, midhaanii fi barnoota olaanaa.',
      mainEconomyAm: 'ቡና፣ ሰሊጥና እህል ንግድ፣ ማዕድን እና ከፍተኛ ትምህርት።',
      notablePlaces: [
        'Wollega Cultural Museum',
        'Kumsa Moroda Palace',
        'Wollega University',
        'Nekemte Main Market',
      ],
      latitude: 9.0833,
      longitude: 36.55,
      photos: [
        {
          id: 'ph-nekemte-1',
          url: '/assets/cities/jimma_highlands_coffee.jpg',
          captionEn: 'Green hills of East Wollega around Nekemte',
          captionOm: 'Gaarreen magariisa Wallaggaa naannoo Naqamtee',
          captionAm: 'በነቀምቴ ዙሪያ ያሉ የምስራቅ ወለጋ አረንጓዴ ተራሮች',
        },
        {
          id: 'ph-nekemte-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Nekemte main boulevard',
          captionOm: 'Daandii guddaa Naqamtee',
          captionAm: 'የነቀምቴ ዋና መንገድ',
        },
      ],
      station: {
        name: 'Nekemte Main Bus Station',
        address: 'Bake Jama / Central Road, Nekemte, East Wollega, Oromia',
        latitude: 9.0861,
        longitude: 36.5482,
        openingHours: '05:00 – 20:30 EAT (Daily)',
        phone: '+251 57 661 1304',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-batu-ziway',
      slug: 'batu-ziway',
      nameEn: 'Batu (Ziway)',
      nameOm: 'Baatuu (Zwaay)',
      nameAm: 'ባቱ (ዝዋይ)',
      region: 'Oromia',
      zone: 'East Shewa Zone',
      shortDescriptionEn:
        'A sunny lakeside town on the shore of Lake Dambal (Ziway) famous for fishing, birdlife, islands, and greenhouse floriculture.',
      shortDescriptionOm:
        'Magaalaa qarqara Haroo Dambal (Zwaay) kan qurxummii, simbiraa fi qonna abaabootiin beekamtu.',
      shortDescriptionAm:
        'በደምበል (ዝዋይ) ሀይቅ ዳር የምትገኝ በዓሳ ምርት፣ በአእዋፋትና በአበባ እርሻ የምትታወቅ ከተማ።',
      historyEn:
        'Growing along the western shore of Lake Dambal (Ziway) and the Rift Valley highway, Batu serves as a key freshwater fishing port, island boat gateway, and export-horticulture hub.',
      historyOm:
        'Qarqara Haroo Dambal (Zwaay) irratti kan hundoofte Baatuun giddugala qurxummii, odolawwanii fi qonna abaaboo taatee guddatte.',
      historyAm:
        'በዝዋይ ሀይቅ ምዕራባዊ ዳርቻ ያደገችው ባቱ የዓሳ ማስገር፣ የጀልባ ጉዞ እና የኤክስፖርት አበባ እርሻ ማዕከል ናት።',
      yearFounded: 1961,
      population: 100752,
      populationYear: 2023,
      elevationM: 1643,
      areaKm2: 39.2,
      mainEconomyEn: 'Freshwater fishing, floriculture, eco-tourism, wine vineyards, and lakeside farming.',
      mainEconomyOm: 'Qurxummii, qonna abaaboo, tuurizimii fi oomisha wayinii.',
      mainEconomyAm: 'ዓሳ ማስገር፣ የአበባ እርሻ፣ ኢኮ-ቱሪዝም እና የወይን ተክል ልማት።',
      notablePlaces: [
        'Lake Dambal (Ziway) Waterfront',
        'Tulu Gudo Island Boat Landing',
        'Castel Winery Vineyards',
        'Rift Valley Birdwatching Shores',
      ],
      latitude: 7.934,
      longitude: 38.7198,
      photos: [
        {
          id: 'ph-batu-1',
          url: '/assets/cities/rift_valley_lake.jpg',
          captionEn: 'Morning fishing boat on Lake Ziway (Dambal)',
          captionOm: 'Bidiruu qurxummii Haroo Dambal (Zwaay) irratti',
          captionAm: 'በዝዋይ (ደምበል) ሀይቅ ላይ የጠዋት ዓሳ ማስገሪያ ጀልባ',
        },
        {
          id: 'ph-batu-2',
          url: '/assets/cities/bishoftu_crater_lake.jpg',
          captionEn: 'Scenic Rift Valley waterside',
          captionOm: 'Bareedina qarqara haroowwanii',
          captionAm: 'የሀይቁ ዳርቻ ውብ ተፈጥሮ',
        },
      ],
      station: {
        name: 'Batu (Ziway) Bus Station',
        address: 'Lake Road / Rift Valley Highway, Batu, East Shewa, Oromia',
        latitude: 7.9362,
        longitude: 38.7171,
        openingHours: '05:00 – 20:30 EAT (Daily)',
        phone: '+251 46 441 2056',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
    {
      id: 'city-bale-robe',
      slug: 'bale-robe',
      nameEn: 'Bale Robe',
      nameOm: 'Roobee Baalee',
      nameAm: 'ባሌ ሮቤ',
      region: 'Oromia',
      zone: 'Bale Zone',
      shortDescriptionEn:
        'A scenic highland administrative and commercial hub in Bale Zone serving as the gateway to Bale Mountains National Park and the Sof Omar Caves.',
      shortDescriptionOm:
        'Giddugala bulchiinsaa fi daldalaa Godina Baalee kan balbala Paarkii Biyyaalessaa Gaarreen Baalee fi Holqa Sof Umar taʼe.',
      shortDescriptionAm:
        'የባሌ ተራሮች ብሔራዊ ፓርክ እና የሶፍ ኡመር ዋሻ መግቢያ የሆነች የባሌ ዞን ዋና የአስተዳደርና የንግድ ከተማ።',
      historyEn:
        'Historically established in 1923 as a deputy administrative center near Goba, Bale Robe received its first municipality in 1955. Over the decades, it expanded into a lively highland trading town, university center, and key gateway for travelers exploring the Bale Mountains ecosystem.',
      historyOm:
        'Bara 1923tti Goobaa cinaatti giddugala bulchiinsaa taatee kan hundeeffamte Roobee Baalee, bara 1955tti mana qopheessaa ishee jalqabaa argatte. Waggoota kurnan darban keessa giddugala daldalaa, yuunivarsiitii fi tuurizimii Gaarreen Baalee taatee guddatte.',
      historyAm:
        'በ1923 ዓ.ም በጎባ አቅራቢያ እንደ ምክትል አስተዳደር ማዕከል የተመሰረተችው ባሌ ሮቤ በ1955 ዓ.ም የመጀመሪያዋን ማዘጋጃ ቤት አገኘች። ባለፉት አስርት ዓመታት የንግድ፣ የዩኒቨርሲቲ እና የባሌ ተራሮች ቱሪዝም መግቢያ ሆና አድጋለች።',
      yearFounded: 1923,
      population: 44382,
      populationYear: 2007,
      elevationM: 2492,
      areaKm2: 8.87,
      mainEconomyEn: 'Highland agriculture (barley, wheat, emmer), livestock, trade, hospitality, university services, and eco-tourism.',
      mainEconomyOm: 'Qonna baddaa (garbuu, qamadii), horsiisa loonii, daldala, tajaajila yuunivarsiitii fi tuurizimii uumamaa.',
      mainEconomyAm: 'የደጋ ግብርና (ገብስ፣ ስንዴ)፣ የእንስሳት እርባታ፣ ንግድ፣ ዩኒቨርሲቲ እና ኢኮ-ቱሪዝም።',
      notablePlaces: [
        'Bale Mountains National Park (gateway via Dinsho & Goba)',
        'Madda Walabu University',
        'Sof Omar Caves (regional excursion)',
        'Sanetti Plateau & Highland Viewpoints',
      ],
      latitude: 7.117,
      longitude: 40.0,
      photos: [
        {
          id: 'ph-bale-robe-1',
          url: '/assets/cities/bale_robe_highlands.jpg',
          captionEn: 'Bale Robe boulevard framed by the Bale Mountains highlands',
          captionOm: 'Daandii guddaa Roobee Baalee fi Gaarreen Baalee',
          captionAm: 'የባሌ ሮቤ ዋና መንገድ እና የባሌ ተራሮች',
        },
        {
          id: 'ph-bale-robe-2',
          url: '/assets/cities/oromia_regional_boulevard.jpg',
          captionEn: 'Regional commercial district',
          captionOm: 'Naannoo daldalaa magaalaa',
          captionAm: 'የከተማዋ የንግድ ማዕከል',
        },
      ],
      station: {
        name: 'Bale Robe Main Bus Station',
        address: 'Main Highland Road, Robe, Bale Zone, Oromia',
        latitude: 7.1195,
        longitude: 39.9965,
        openingHours: '05:00 – 20:00 EAT (Daily)',
        phone: '+251 22 665 0114',
      },
      status: 'Published',
      source: DEFAULT_SOURCE,
      lastCheckedDate: DEFAULT_CHECKED_DATE,
      updatedAt: nowIso,
      updatedByName: 'System Seed',
    },
  ];
}

export function createSeedCityRoutes(nowIso: string): CityRouteRecord[] {
  const mk = (
    id: string,
    originCity: string,
    destinationCityId: string,
    destinationCityName: string,
    distanceKm: number,
    officialFareEtb: number,
    travelTimeMin: number,
    vehicleType: CityRouteVehicleType
  ): CityRouteRecord => ({
    id,
    originCity,
    destinationCityId,
    destinationCityName,
    distanceKm,
    officialFareEtb,
    travelTimeMin,
    vehicleType,
    status: 'Active',
    updatedAt: nowIso,
    updatedByName: 'System Seed',
  });

  return [
    mk('cr-adama-bishoftu', 'Adama', 'city-bishoftu', 'Bishoftu', 49, 110, 50, 'Minibus'),
    mk('cr-adama-mojo', 'Adama', 'city-mojo', 'Mojo', 21, 55, 25, 'Minibus'),
    mk('cr-adama-meki', 'Adama', 'city-meki', 'Meki', 74, 150, 75, 'Minibus'),
    mk('cr-adama-asella', 'Adama', 'city-asella', 'Asella', 75, 165, 80, 'Minibus'),
    mk('cr-adama-batu', 'Adama', 'city-batu-ziway', 'Batu (Ziway)', 111, 220, 105, 'Minibus'),
    mk('cr-adama-shashemene', 'Adama', 'city-shashemene', 'Shashemene', 189, 340, 180, 'Bus'),
    mk('cr-adama-ambo', 'Adama', 'city-ambo', 'Ambo', 212, 380, 210, 'Coach Bus'),
    mk('cr-adama-jimma', 'Adama', 'city-jimma', 'Jimma', 428, 690, 420, 'Coach Bus'),
    mk('cr-adama-nekemte', 'Adama', 'city-nekemte', 'Nekemte', 416, 650, 405, 'Coach Bus'),
    mk('cr-adama-bale-robe', 'Adama', 'city-bale-robe', 'Bale Robe', 316, 520, 285, 'Coach Bus'),
    mk('cr-bishoftu-adama', 'Bishoftu', 'city-adama', 'Adama', 49, 110, 50, 'Minibus'),
  ];
}

export interface CityValidationResult {
  error?: string;
  data?: Omit<CityRecord, 'id' | 'updatedAt' | 'updatedByName'>;
}

export function validateCityPayload(raw: unknown, existingSlug?: string): CityValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid city data submitted.' };
  }
  const input = raw as Record<string, unknown>;
  const nameEn = cleanText(input.nameEn, 80);
  const nameOm = cleanText(input.nameOm, 80);
  const nameAm = cleanText(input.nameAm, 80);
  if (!nameEn || !nameOm || !nameAm) {
    return { error: 'City name in English, Afaan Oromo, and Amharic is required.' };
  }

  const slug = toCitySlug(cleanText(input.slug, 80) || existingSlug || nameEn);
  if (!slug) {
    return { error: 'Could not generate a valid city URL slug.' };
  }

  const region = cleanText(input.region, 80) || 'Oromia';
  const zone = cleanText(input.zone, 80);
  if (!zone) {
    return { error: 'Zone or sub-region is required.' };
  }

  const yearFounded = Number(input.yearFounded);
  if (!Number.isFinite(yearFounded) || !Number.isInteger(yearFounded) || yearFounded < 500 || yearFounded > new Date().getFullYear()) {
    return { error: 'Year founded must be a valid whole year.' };
  }

  const population = Number(input.population);
  if (!Number.isFinite(population) || population < 0 || population > 50_000_000) {
    return { error: 'Population must be a valid non-negative number.' };
  }

  const populationYear = Number(input.populationYear);
  if (!Number.isFinite(populationYear) || !Number.isInteger(populationYear) || populationYear < 1900 || populationYear > new Date().getFullYear() + 1) {
    return { error: 'Population year must be a valid year.' };
  }

  const elevationM = Number(input.elevationM);
  if (!Number.isFinite(elevationM) || elevationM < -200 || elevationM > 5000) {
    return { error: 'Elevation (meters) must be a valid number.' };
  }

  const areaKm2Raw = input.areaKm2;
  let areaKm2: number | undefined;
  if (areaKm2Raw !== undefined && areaKm2Raw !== null && String(areaKm2Raw).trim() !== '') {
    const parsedArea = Number(areaKm2Raw);
    if (!Number.isFinite(parsedArea) || parsedArea < 0 || parsedArea > 100_000) {
      return { error: 'Area (km²) must be a valid positive number.' };
    }
    areaKm2 = parsedArea;
  }

  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { error: 'City latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { error: 'City longitude must be between -180 and 180.' };
  }

  const stationInput = (input.station && typeof input.station === 'object'
    ? input.station
    : {}) as Record<string, unknown>;
  const stationName = cleanText(stationInput.name, 120) || `${nameEn} Bus Station`;
  const stationLat = Number(stationInput.latitude ?? latitude);
  const stationLng = Number(stationInput.longitude ?? longitude);
  if (!Number.isFinite(stationLat) || stationLat < -90 || stationLat > 90) {
    return { error: 'Station latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(stationLng) || stationLng < -180 || stationLng > 180) {
    return { error: 'Station longitude must be between -180 and 180.' };
  }

  const statusRaw = cleanText(input.status, 20);
  const status: CityStatus = VALID_CITY_STATUSES.includes(statusRaw as CityStatus)
    ? (statusRaw as CityStatus)
    : 'Draft';

  const notablePlacesRaw = Array.isArray(input.notablePlaces)
    ? input.notablePlaces
    : typeof input.notablePlaces === 'string'
    ? input.notablePlaces.split('\n')
    : [];
  const notablePlaces = notablePlacesRaw
    .map((p) => cleanText(p, 120))
    .filter(Boolean)
    .slice(0, 20);

  const photosRaw = Array.isArray(input.photos) ? input.photos : [];
  const photos: CityPhoto[] = [];
  for (const item of photosRaw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = cleanText(rec.url, 500);
    if (!isSafePhotoUrl(url)) {
      return { error: 'Every photo URL must start with https://, http://, or /assets/.' };
    }
    photos.push({
      id: cleanText(rec.id, 40) || `ph-${Date.now()}-${photos.length}`,
      url,
      captionEn: cleanText(rec.captionEn, 160),
      captionOm: cleanText(rec.captionOm, 160),
      captionAm: cleanText(rec.captionAm, 160),
    });
  }

  const officialWebsiteRaw = cleanText(input.officialWebsiteUrl, 400);
  if (status === 'Published' && !officialWebsiteRaw) {
    return {
      error: 'Official website address (starting with https://) is required when a city is published.',
    };
  }
  if (officialWebsiteRaw && !isSafeHttpsUrl(officialWebsiteRaw)) {
    return { error: 'Official city website address must start with https://.' };
  }

  const mayorCheck = validateMayorPayload(input.mayor);
  if (mayorCheck.error) {
    return { error: mayorCheck.error };
  }
  const mayor = mayorCheck.mayor;

  return {
    data: {
      slug,
      nameEn,
      nameOm,
      nameAm,
      region,
      zone,
      shortDescriptionEn: cleanText(input.shortDescriptionEn, 400),
      shortDescriptionOm: cleanText(input.shortDescriptionOm, 400),
      shortDescriptionAm: cleanText(input.shortDescriptionAm, 400),
      historyEn: cleanText(input.historyEn, 2000),
      historyOm: cleanText(input.historyOm, 2000),
      historyAm: cleanText(input.historyAm, 2000),
      yearFounded,
      population: Math.round(population),
      populationYear,
      elevationM: Math.round(elevationM),
      areaKm2,
      mainEconomyEn: cleanText(input.mainEconomyEn, 400),
      mainEconomyOm: cleanText(input.mainEconomyOm, 400),
      mainEconomyAm: cleanText(input.mainEconomyAm, 400),
      notablePlaces,
      latitude,
      longitude,
      photos,
      station: {
        name: stationName,
        address: cleanText(stationInput.address, 220),
        latitude: stationLat,
        longitude: stationLng,
        openingHours: cleanText(stationInput.openingHours, 100) || '05:00 – 21:00 EAT (Daily)',
        phone: cleanText(stationInput.phone, 40),
      },
      officialWebsiteUrl: officialWebsiteRaw || undefined,
      mayor,
      status,
      source: cleanText(input.source, 220) || DEFAULT_SOURCE,
      lastCheckedDate: cleanText(input.lastCheckedDate, 20) || new Date().toISOString().slice(0, 10),
    },
  };
}

export interface RouteValidationResult {
  error?: string;
  data?: Omit<CityRouteRecord, 'id' | 'destinationCityId' | 'destinationCityName' | 'updatedAt' | 'updatedByName'>;
}

export function validateCityRoutePayload(raw: unknown): RouteValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid route data submitted.' };
  }
  const input = raw as Record<string, unknown>;
  const originCity = cleanText(input.originCity, 80);
  if (!originCity) {
    return { error: 'Origin city/station is required.' };
  }
  const distanceKm = Number(input.distanceKm);
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 5000) {
    return { error: 'Road distance (km) must be greater than 0.' };
  }
  const officialFareEtb = Number(input.officialFareEtb);
  if (!Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || officialFareEtb > 100_000) {
    return { error: 'Official fare (ETB) must be greater than 0.' };
  }
  const travelTimeMin = Number(input.travelTimeMin);
  if (!Number.isFinite(travelTimeMin) || travelTimeMin <= 0 || travelTimeMin > 3000) {
    return { error: 'Travel time (minutes) must be greater than 0.' };
  }
  const vtRaw = cleanText(input.vehicleType, 30);
  const vehicleType: CityRouteVehicleType = VALID_VEHICLE_TYPES.includes(vtRaw as CityRouteVehicleType)
    ? (vtRaw as CityRouteVehicleType)
    : 'Minibus';
  const status = input.status === 'Paused' ? 'Paused' : 'Active';

  return {
    data: {
      originCity,
      distanceKm: Math.round(distanceKm * 10) / 10,
      officialFareEtb: Math.round(officialFareEtb),
      travelTimeMin: Math.round(travelTimeMin),
      vehicleType,
      status,
    },
  };
}
