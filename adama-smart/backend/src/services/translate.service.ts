import fs from 'fs';
import path from 'path';

const CACHE_FILE = path.resolve(process.cwd(), 'data', 'translation-cache.json');

const MAX_BATCH_SIZE = 80;

const MAX_TEXT_LENGTH = 400;

const RATE_LIMIT_MAX_REQUESTS = 40;

const RATE_LIMIT_WINDOW_MS = 60_000;

const ALLOWED_TARGETS = new Set(['ti']);

// Exact protected terms that must NEVER be altered by machine translation
const PROTECTED_PATTERNS: RegExp[] = [
  // Ticket / tracking / QR / vehicle codes
  /\b(?:ADM|EXIT|TK|QR|VEH|BUS|REF|INV|ORD|DRV)-[A-Z0-9-]{2,}\b/gi,
  // Ethiopian license plates (e.g. OR-3-12345, AA-2-A12345, ET-3-44211)
  /\b(?:OR|AA|ET|AM|TG|SN|SD|SM|BG|AF|DR|HR)-\d-[A-Z0-9]{4,6}\b/gi,
  // Currency amounts in ETB
  /\b\d[\d,]*(?:\.\d{1,2})?\s*ETB\b/gi,
  // Distances & times
  /\b\d[\d,]*(?:\.\d+)?\s*(?:km|EAT)\b/gi,
  /\b\d{1,2}:\d{2}(?:\s*(?:AM|PM|EAT))?\b/gi,
  // Brand & common Ethiopian place names
  /\b(?:ADAMA Smart Station|Adama|Addis Ababa|Finfinnee|Bishoftu|Debre Zeit|Mojo|Asella|Hawassa|Awasa|Ziway|Batu|Metehara|Dire Dawa|Harar|Jimma|Nekemte|Ambo|Shashemene|Oromia|Ethiopia|Telebirr|CBE Birr|Chapa)\b/g,
  // URLs & email addresses
  /https?:\/\/\S+/gi,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  // Phone numbers
  /\+\d[\d\s-]{6,16}\d/g,
];

type CacheStore = Record<string, Record<string, string>>;

let memoryCache: CacheStore | null = null;

const ipBuckets = new Map<string, number[]>();

function loadCache(): CacheStore {
  if (memoryCache) return memoryCache;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed as CacheStore;
        return memoryCache;
      }
    }
  } catch {
    // Ignore malformed cache file
  }
  memoryCache = {};
  return memoryCache;
}

function saveCache(cache: CacheStore): void {
  try {
    const dir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
  } catch {
    // Cache persistence failure should not break responses
  }
}

export function checkTranslateRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const list = (ipBuckets.get(clientKey) || []).filter((ts) => ts > cutoff);
  if (list.length >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - list[0])) / 1000));
    ipBuckets.set(clientKey, list);
    return { allowed: false, retryAfterSec };
  }
  list.push(now);
  ipBuckets.set(clientKey, list);
  return { allowed: true, retryAfterSec: 0 };
}

function shouldSkipEntireString(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 2) return true;
  // Pure numbers, punctuation, symbols, ETB prices, times, or plates
  if (/^[\d\s.,:;+\-–—/\\()%$#!?|•·→←↑↓@*]+$/.test(trimmed)) return true;
  if (/^(?:OR|AA|ET|AM|TG|SN)-\d-[A-Z0-9]{4,6}$/i.test(trimmed)) return true;
  if (/^(?:ADM|EXIT|TK|QR)-[A-Z0-9-]{2,}$/i.test(trimmed)) return true;
  if (/^\d[\d,]*(?:\.\d{1,2})?\s*(?:ETB|km|min|m|h|EAT)$/i.test(trimmed)) return true;
  return false;
}

function maskProtectedTokens(text: string): { masked: string; tokens: string[] } {
  const tokens: string[] = [];
  let masked = text;
  for (const pattern of PROTECTED_PATTERNS) {
    masked = masked.replace(pattern, (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `[[[P${idx}]]]`;
    });
  }
  return { masked, tokens };
}

function unmaskProtectedTokens(text: string, tokens: string[]): string {
  return text.replace(/\[\[\[\s*P(\d+)\s*\]\]\]/gi, (_m, rawIdx) => {
    const idx = Number(rawIdx);
    return Number.isInteger(idx) && tokens[idx] !== undefined ? tokens[idx] : _m;
  });
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export async function translateBatchServerSide(params: {
  targetLang: string;
  texts: unknown[];
}): Promise<{
  translations: string[];
  cachedCount: number;
  translatedCount: number;
  unavailable: boolean;
  fallback: boolean;
}> {
  const targetLang = String(params.targetLang || '').trim().toLowerCase();
  const rawTexts = Array.isArray(params.texts) ? params.texts.slice(0, MAX_BATCH_SIZE) : [];
  const cleaned = rawTexts.map((item) =>
    typeof item === 'string' ? item.slice(0, MAX_TEXT_LENGTH) : ''
  );

  if (!ALLOWED_TARGETS.has(targetLang) || cleaned.length === 0) {
    return {
      translations: cleaned,
      cachedCount: 0,
      translatedCount: 0,
      unavailable: false,
      fallback: false,
    };
  }

  const cache = loadCache();
  const langCache = (cache[targetLang] ||= {});
  const results = [...cleaned];
  const pendingIndices: number[] = [];
  const pendingMasked: string[] = [];
  const pendingTokens: string[][] = [];

  let cachedCount = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const original = cleaned[i];
    if (shouldSkipEntireString(original)) {
      results[i] = original;
      continue;
    }
    const key = original.trim();
    if (Object.prototype.hasOwnProperty.call(langCache, key)) {
      results[i] = langCache[key];
      cachedCount++;
      continue;
    }
    const { masked, tokens } = maskProtectedTokens(key);
    pendingIndices.push(i);
    pendingMasked.push(masked);
    pendingTokens.push(tokens);
  }

  if (pendingIndices.length === 0) {
    return {
      translations: results,
      cachedCount,
      translatedCount: 0,
      unavailable: false,
      fallback: false,
    };
  }

  const apiKey = (process.env.GOOGLE_TRANSLATE_API_KEY || '').trim();
  if (!apiKey) {
    return {
      translations: results,
      cachedCount,
      translatedCount: 0,
      unavailable: true,
      fallback: true,
    };
  }

  try {
    const endpoint = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: pendingMasked,
        source: 'en',
        target: targetLang,
        format: 'text',
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      throw new Error(`TRANSLATE_HTTP_${resp.status}`);
    }

    const data = (await resp.json()) as {
      data?: { translations?: Array<{ translatedText?: string }> };
    };
    const translatedList = data.data?.translations || [];

    let translatedCount = 0;
    for (let j = 0; j < pendingIndices.length; j++) {
      const idx = pendingIndices[j];
      const rawOut = translatedList[j]?.translatedText;
      if (typeof rawOut === 'string' && rawOut.trim()) {
        const restored = unmaskProtectedTokens(decodeHtmlEntities(rawOut), pendingTokens[j]);
        results[idx] = restored;
        langCache[cleaned[idx].trim()] = restored;
        translatedCount++;
      }
    }

    if (translatedCount > 0) {
      saveCache(cache);
    }

    return {
      translations: results,
      cachedCount,
      translatedCount,
      unavailable: false,
      fallback: false,
    };
  } catch (err) {
    console.error('[TranslateAPI] fallback to English:', err instanceof Error ? err.message : err);
    return {
      translations: results,
      cachedCount,
      translatedCount: 0,
      unavailable: true,
      fallback: true,
    };
  }
}
