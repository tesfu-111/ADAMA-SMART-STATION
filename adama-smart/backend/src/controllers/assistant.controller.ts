import type { Request, Response } from 'express';
import { getDb } from '../database';
import {
  type AssistantLanguage,
  type AssistantTurn,
  checkAssistantRateLimit,
  cleanUserMessage,
  runStationAssistant,
} from '../services/assistant.service';
import { getGeminiClient } from '../services/gemini.service';
import { reconcileScheduledNews } from '../services/news.service';
import { buildPublicStationPayload } from '../services/station.service';
import { checkTranslateRateLimit, translateBatchServerSide } from '../services/translate.service';

export async function chatWithAssistant(req: Request, res: Response) {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = (
    typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress || 'unknown'
  );
  const limit = checkAssistantRateLimit(clientIp);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({
      error: 'Too many questions right now. Please wait a moment and try again.',
    });
    return;
  }

  const cleanedMessage = cleanUserMessage(req.body?.message);
  if (!cleanedMessage) {
    res.status(400).json({
      error: 'Please enter a question about Adama Smart Station.',
    });
    return;
  }

  const rawLang = req.body?.language;
  const uiLanguage: AssistantLanguage =
    rawLang === 'om' || rawLang === 'am' || rawLang === 'ti' || rawLang === 'wal' ? rawLang : 'en';
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const history: AssistantTurn[] = rawHistory
    .slice(-8)
    .filter((t: unknown): t is AssistantTurn => {
      if (!t || typeof t !== 'object') return false;
      const candidate = t as { role?: unknown; text?: unknown };
      return (
        (candidate.role === 'user' || candidate.role === 'assistant') &&
        typeof candidate.text === 'string'
      );
    })
    .map((t: AssistantTurn) => ({ role: t.role, text: t.text.slice(0, 600) }));

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'The station assistant is temporarily unavailable. Please check Live Departures or contact the station desk.',
    });
    return;
  }

  try {
    const db = getDb();
    reconcileScheduledNews(db);
    const bundle = buildPublicStationPayload(db);
    const result = await runStationAssistant({
      ai,
      message: cleanedMessage,
      uiLanguage,
      history,
      bundle,
    });
    res.json({
      reply: result.reply,
      language: result.language,
      stored: false,
    });
  } catch (err) {
    console.error('[StationAssistant] upstream error:', err instanceof Error ? err.message : err);
    res.status(503).json({
      error: 'The station assistant could not respond right now. Please try again shortly or contact the station desk.',
    });
  }
}

export async function translateTexts(req: Request, res: Response) {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress || 'unknown';
  const limit = checkTranslateRateLimit(clientIp);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({
      error: 'Too many translation requests. Showing English text for now.',
      fallback: true,
      unavailable: true,
    });
    return;
  }

  const targetLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang : '';
  const texts = Array.isArray(req.body?.texts) ? req.body.texts : [];
  const result = await translateBatchServerSide({ targetLang, texts });
  res.json(result);
}
