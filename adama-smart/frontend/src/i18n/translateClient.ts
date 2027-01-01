import { apiUrl } from '@/lib/api';
// Client-side helper for server-proxied Google Cloud Translation (Tigrinya `ti`).
// Keeps original English text in a WeakMap so switching languages never reloads
// the page, never loses typed input, and restores originals immediately.

const clientCache = new Map<string, string>();
const originalNodeText = new WeakMap<Text, string>();
const appliedNodeText = new WeakMap<Text, string>();

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
  'SVG',
  'PATH',
  'TITLE',
]);

function shouldSkipText(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (/^[\d\s.,:;+\-–—/\\()%$#!?|•·→←↑↓@*]+$/.test(trimmed)) return true;
  // Never translate Ethiopian plates, QR/ticket IDs, ETB prices, distances, or times
  if (/^(?:OR|AA|ET|AM|TG|SN|SD|SM|BG|AF|DR|HR)-\d-[A-Z0-9]{4,6}$/i.test(trimmed)) return true;
  if (/^(?:ADM|EXIT|TK|QR|VEH|BUS|REF)-\S+$/i.test(trimmed)) return true;
  if (/^\d[\d,]*(?:\.\d{1,2})?\s*(?:ETB|km|min|m|h|EAT)$/i.test(trimmed)) return true;
  if (/^\d{1,2}:\d{2}(?:\s*(?:AM|PM|EAT))?$/i.test(trimmed)) return true;
  // Skip pure Ethiopic text (already translated or native name like አማርኛ / ትግርኛ)
  if (/^[\u1200-\u137F\s.,:;!?0-9()\-–—]+$/.test(trimmed)) return true;
  return false;
}

function isInsideSkippedElement(node: Node): boolean {
  let el: HTMLElement | null = node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.hasAttribute('data-no-translate')) return true;
    if (el.getAttribute('translate') === 'no') return true;
    if (el.isContentEditable) return true;
    if (el.classList.contains('font-mono')) return true;
    el = el.parentElement;
  }
  return false;
}

function collectEligibleTextNodes(root: HTMLElement): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      // If React updated this node outside our translator, refresh its original baseline.
      const lastApplied = appliedNodeText.get(textNode);
      if (lastApplied !== undefined && textNode.nodeValue !== lastApplied) {
        originalNodeText.delete(textNode);
        appliedNodeText.delete(textNode);
      }
      const sourceText = originalNodeText.get(textNode) ?? textNode.nodeValue ?? '';
      if (!isInsideSkippedElement(textNode) && !shouldSkipText(sourceText)) {
        out.push(textNode);
      }
    }
    node = walker.nextNode();
  }
  return out;
}

export function restoreOriginalDomText(root: HTMLElement | null): void {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const saved = originalNodeText.get(textNode);
      const lastApplied = appliedNodeText.get(textNode);
      if (saved !== undefined && lastApplied !== undefined && textNode.nodeValue === lastApplied) {
        textNode.nodeValue = saved;
      }
      originalNodeText.delete(textNode);
      appliedNodeText.delete(textNode);
    }
    node = walker.nextNode();
  }
}

export interface TranslatePageResult {
  unavailable: boolean;
  translatedCount: number;
  cachedCount: number;
}

function applyTranslation(node: Text, raw: string, translated: string): void {
  const lead = raw.match(/^\s*/)?.[0] ?? '';
  const trail = raw.match(/\s*$/)?.[0] ?? '';
  const nextVal = `${lead}${translated}${trail}`;
  node.nodeValue = nextVal;
  appliedNodeText.set(node, nextVal);
}

export async function translateDomToTigrinya(
  root: HTMLElement | null,
  signal?: AbortSignal
): Promise<TranslatePageResult> {
  if (!root) return { unavailable: false, translatedCount: 0, cachedCount: 0 };

  const nodes = collectEligibleTextNodes(root);
  if (nodes.length === 0) return { unavailable: false, translatedCount: 0, cachedCount: 0 };

  const uncachedUnique: string[] = [];
  const seen = new Set<string>();
  let cachedCount = 0;

  for (const node of nodes) {
    const raw = originalNodeText.get(node) ?? node.nodeValue ?? '';
    const trimmed = raw.trim();
    if (!originalNodeText.has(node)) {
      originalNodeText.set(node, raw);
    }
    const cacheKey = `ti:${trimmed}`;
    if (clientCache.has(cacheKey)) {
      cachedCount++;
      applyTranslation(node, raw, clientCache.get(cacheKey)!);
    } else if (!seen.has(trimmed)) {
      seen.add(trimmed);
      uncachedUnique.push(trimmed);
    }
  }

  if (uncachedUnique.length === 0) {
    return { unavailable: false, translatedCount: 0, cachedCount };
  }

  let unavailable = false;
  let translatedCount = 0;
  const BATCH_SIZE = 70;

  for (let i = 0; i < uncachedUnique.length; i += BATCH_SIZE) {
    if (signal?.aborted) break;
    const chunk = uncachedUnique.slice(i, i + BATCH_SIZE);
    try {
      const resp = await fetch(apiUrl('/api/translate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLang: 'ti', texts: chunk }),
        signal,
      });
      if (!resp.ok) {
        unavailable = true;
        break;
      }
      const data = (await resp.json()) as {
        translations?: string[];
        unavailable?: boolean;
        fallback?: boolean;
      };
      if (data.unavailable || data.fallback) {
        unavailable = true;
        break;
      }
      const translatedChunk = data.translations || [];
      for (let j = 0; j < chunk.length; j++) {
        const src = chunk[j];
        const out = translatedChunk[j];
        if (typeof out === 'string' && out.trim()) {
          clientCache.set(`ti:${src}`, out);
          translatedCount++;
        }
      }
    } catch {
      if (!signal?.aborted) {
        unavailable = true;
      }
      break;
    }
  }

  if (!signal?.aborted) {
    for (const node of nodes) {
      const raw = originalNodeText.get(node);
      if (raw === undefined) continue;
      const hit = clientCache.get(`ti:${raw.trim()}`);
      if (hit) {
        applyTranslation(node, raw, hit);
      }
    }
  }

  return { unavailable, translatedCount, cachedCount };
}
