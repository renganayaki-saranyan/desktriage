import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);

const DEFAULT_CATEGORIES = [
  'Billing',
  'Bug',
  'Account & Access',
  'Outage & Performance',
  'Security & Privacy',
  'Feature Request',
  'Shipping & Orders',
  'General',
];

type TicketPriority = 'P1 Critical' | 'P2 High' | 'P3 Normal';
type TicketSentiment = 'Frustrated' | 'Neutral' | 'Positive';

interface TicketAnalysisResult {
  category: string;
  urgent: boolean;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  reason: string;
  reply: string;
  engine: 'gemini' | 'keyword-fallback';
  modelUsed?: string;
  fallbackReason?: string;
  latencyMs: number;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveCategories(rawCategories: unknown): string[] {
  if (!Array.isArray(rawCategories)) return DEFAULT_CATEGORIES;
  const cleaned = rawCategories
    .filter((c): c is string => typeof c === 'string')
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && c.length <= 40);
  const unique = Array.from(new Set(cleaned));
  return unique.length >= 2 ? unique.slice(0, 20) : DEFAULT_CATEGORIES;
}

function analyzeByKeywords(
  text: string,
  allowedCategories: string[]
): Omit<TicketAnalysisResult, 'engine' | 'latencyMs'> {
  const low = text.toLowerCase();
  const pick = (preferred: string, fallback = allowedCategories[allowedCategories.length - 1] || 'General') =>
    allowedCategories.find((c) => c.toLowerCase() === preferred.toLowerCase()) ?? fallback;

  if (
    low.includes('hack') ||
    low.includes('breach') ||
    low.includes('unauthorized') ||
    low.includes('phishing') ||
    low.includes('gdpr') ||
    low.includes('security') ||
    low.includes('revoke')
  ) {
    return {
      category: pick('Security & Privacy', pick('Bug')),
      urgent: true,
      priority: 'P1 Critical',
      sentiment: 'Frustrated',
      reason: 'Matched security or privacy keywords requiring immediate verification.',
      reply: 'Thank you for alerting us immediately. Our security team is reviewing this report right away to protect your account and data.',
    };
  }

  if (
    low.includes('outage') ||
    low.includes('down') ||
    low.includes('timeout') ||
    low.includes('504') ||
    low.includes('latency') ||
    low.includes('slow')
  ) {
    return {
      category: pick('Outage & Performance', pick('Bug')),
      urgent: true,
      priority: 'P1 Critical',
      sentiment: 'Frustrated',
      reason: 'Matched service availability or latency keywords affecting live operations.',
      reply: 'We are sorry for the service disruption. Our infrastructure team is investigating the outage/latency spike urgently and will share updates shortly.',
    };
  }

  if (
    low.includes('login') ||
    low.includes('sso') ||
    low.includes('2fa') ||
    low.includes('password') ||
    low.includes('locked out') ||
    low.includes('permission') ||
    low.includes('access')
  ) {
    return {
      category: pick('Account & Access', pick('General')),
      urgent: low.includes('locked') || low.includes('cannot') || low.includes('blocked'),
      priority: low.includes('locked') || low.includes('cannot') ? 'P1 Critical' : 'P2 High',
      sentiment: 'Frustrated',
      reason: 'Matched authentication or account permission keywords.',
      reply: 'Sorry you are having trouble accessing your account. Our support specialists are checking your authentication settings right now.',
    };
  }

  if (
    low.includes('charged') ||
    low.includes('refund') ||
    low.includes('invoice') ||
    low.includes('payment') ||
    low.includes('billing') ||
    low.includes('vat') ||
    low.includes('receipt')
  ) {
    const urgent = low.includes('charged') || low.includes('refund') || low.includes('failed');
    return {
      category: pick('Billing'),
      urgent,
      priority: urgent ? 'P1 Critical' : 'P2 High',
      sentiment: urgent ? 'Frustrated' : 'Neutral',
      reason: 'Matched billing or payment keywords.',
      reply: 'Sorry for the billing trouble! Our billing team is reviewing your invoice and payment details right now.',
    };
  }

  if (low.includes('crash') || low.includes('error') || low.includes('bug') || low.includes('500') || low.includes('broken')) {
    return {
      category: pick('Bug'),
      urgent: true,
      priority: 'P1 Critical',
      sentiment: 'Frustrated',
      reason: 'Matched technical failure keywords indicating an active product defect.',
      reply: 'Thanks for reporting this issue! Our engineering team is investigating it urgently and will follow up with a fix.',
    };
  }

  if (low.includes('shipping') || low.includes('delivery') || low.includes('order #') || low.includes('package') || low.includes('transit')) {
    return {
      category: pick('Shipping & Orders', pick('General')),
      urgent: low.includes('damaged') || low.includes('lost') || low.includes('delayed'),
      priority: 'P2 High',
      sentiment: 'Neutral',
      reason: 'Matched order fulfillment or shipping keywords.',
      reply: 'Thank you for reaching out about your order. We are checking the latest carrier tracking details and will update you shortly.',
    };
  }

  if (low.includes('feature') || low.includes('would love') || low.includes('add ') || low.includes('roadmap') || low.includes('suggestion')) {
    return {
      category: pick('Feature Request', pick('General')),
      urgent: false,
      priority: 'P3 Normal',
      sentiment: 'Positive',
      reason: 'Matched product enhancement or feature suggestion keywords.',
      reply: 'Thank you for sharing this product idea! We have logged your feedback with our product team for roadmap consideration.',
    };
  }

  return {
    category: pick('General'),
    urgent: false,
    priority: 'P3 Normal',
    sentiment: 'Neutral',
    reason: 'Standard inquiry without urgent escalation indicators.',
    reply: 'Thank you for contacting us! Our support team has received your message and will reply shortly.',
  };
}

function extractCustomerName(sender?: string): string | null {
  if (!sender) return null;
  const cleaned = sender.replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
  if (!cleaned || cleaned.includes('@')) {
    const localPart = sender.split('@')[0]?.replace(/.*<|["']/g, '').trim();
    if (!localPart) return null;
    const low = localPart.toLowerCase();
    if (
      low.includes('noreply') ||
      low.includes('no-reply') ||
      low.includes('notification') ||
      low.includes('support') ||
      low.includes('billing') ||
      low.includes('info') ||
      low.includes('admin')
    ) {
      return null;
    }
    const first = localPart.split(/[._-]/)[0];
    if (first && first.length >= 2 && /^[a-zA-Z]+$/.test(first)) {
      return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
    }
    return null;
  }

  const lowName = cleaned.toLowerCase();
  if (
    lowName.includes('no-reply') ||
    lowName.includes('noreply') ||
    lowName.includes('team') ||
    lowName.includes('notifications')
  ) {
    return null;
  }

  const firstWord = cleaned.split(/\s+/)[0];
  if (firstWord && firstWord.length >= 2) {
    return firstWord;
  }
  return null;
}

async function analyzeTicketWithGemini(
  text: string,
  allowedCategories: string[],
  requestedModel?: string,
  meta?: { sender?: string; subject?: string }
): Promise<TicketAnalysisResult> {
  const start = Date.now();
  const model = requestedModel && ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : 'gemini-3.5-flash-lite';

  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const categoryList = allowedCategories.join(', ');
  const customerName = extractCustomerName(meta?.sender);
  const contextParts: string[] = [];
  if (customerName) contextParts.push(`Customer Name: ${customerName}`);
  if (meta?.sender) contextParts.push(`From: ${meta.sender}`);
  if (meta?.subject) contextParts.push(`Subject: ${meta.subject}`);
  const contextHeader = contextParts.length > 0 ? `${contextParts.join('\n')}\n` : '';

  const response = await ai.models.generateContent({
    model,
    contents: `Analyze this incoming customer support ticket or email. Classify it into exactly one of these categories: [${categoryList}]. Mark urgent=true if it involves double charges, failed payments, security/data incidents, SSO/account lockouts, outages, crashes, or blockers requiring immediate action. Assign priority ("P1 Critical", "P2 High", or "P3 Normal"), sentiment ("Frustrated", "Neutral", or "Positive"), a concise 1-sentence rationale, and write a short polite, actionable customer reply. ${
      customerName
        ? `Greet the customer by their first name ("Hi ${customerName},").`
        : 'Use a warm, natural greeting like "Hi there," without placeholder brackets.'
    }\n\n${contextHeader}Ticket: ${text}`,
    config: {
      systemInstruction:
        'You are a senior customer support triage specialist. Always return valid JSON matching the requested schema. Keep replies empathetic, concise (2-3 sentences), natural-sounding, and completely free of placeholder brackets like [Name].',
      thinkingConfig: {
        thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: allowedCategories,
          },
          urgent: {
            type: Type.BOOLEAN,
          },
          priority: {
            type: Type.STRING,
            enum: ['P1 Critical', 'P2 High', 'P3 Normal'],
          },
          sentiment: {
            type: Type.STRING,
            enum: ['Frustrated', 'Neutral', 'Positive'],
          },
          reason: {
            type: Type.STRING,
            description: 'A single concise sentence explaining the classification and urgency.',
          },
          reply: {
            type: Type.STRING,
            description: 'A short polite reply ready to send to the customer.',
          },
        },
        required: ['category', 'urgent', 'priority', 'sentiment', 'reason', 'reply'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Empty response received from Gemini.');
  }

  const parsed = JSON.parse(rawText);
  const matchedCategory =
    allowedCategories.find((c) => c.toLowerCase() === String(parsed.category ?? '').toLowerCase()) ??
    allowedCategories[allowedCategories.length - 1] ??
    'General';
  const urgent = Boolean(parsed.urgent);
  const priority: TicketPriority =
    parsed.priority === 'P1 Critical' || parsed.priority === 'P2 High' || parsed.priority === 'P3 Normal'
      ? parsed.priority
      : urgent
        ? 'P1 Critical'
        : 'P3 Normal';
  const sentiment: TicketSentiment =
    parsed.sentiment === 'Frustrated' || parsed.sentiment === 'Positive'
      ? parsed.sentiment
      : 'Neutral';

  return {
    category: matchedCategory,
    urgent,
    priority,
    sentiment,
    reason: typeof parsed.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : 'Classified by Gemini triage model.',
    reply: typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : 'Thank you for reaching out. Our team is reviewing your request.',
    engine: 'gemini',
    modelUsed: model,
    latencyMs: Date.now() - start,
  };
}

async function analyzeWithOptionalFallback(
  text: string,
  allowedCategories: string[],
  model?: string,
  allowFallback = true,
  meta?: { sender?: string; subject?: string }
): Promise<TicketAnalysisResult> {
  const start = Date.now();
  try {
    return await analyzeTicketWithGemini(text, allowedCategories, model, meta);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    if (!allowFallback) {
      throw new Error(message);
    }
    const fallback = analyzeByKeywords(text, allowedCategories);
    return {
      ...fallback,
      engine: 'keyword-fallback',
      fallbackReason: message,
      latencyMs: Date.now() - start,
    };
  }
}

function decodeBase64Url(encoded?: string): string {
  if (!encoded) return '';
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return Buffer.from(base64, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
  headers?: Array<{ name?: string; value?: string }>;
}

function extractGmailBody(payload?: GmailPayloadPart): string {
  if (!payload) return '';

  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/\s+/g, ' ').trim();
  }

  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        const txt = decodeBase64Url(part.body.data).replace(/\s+/g, ' ').trim();
        if (txt) return txt;
      }
    }
    for (const part of payload.parts) {
      const nested = extractGmailBody(part);
      if (nested) return nested;
    }
  }

  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtmlTags(decodeBase64Url(payload.body.data));
  }

  if (payload.body?.data) {
    return stripHtmlTags(decodeBase64Url(payload.body.data));
  }

  return '';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(getAiClient()) });
  });

  app.post('/api/tickets/analyze', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const sender = typeof req.body?.sender === 'string' ? req.body.sender.trim() : undefined;
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : undefined;
    const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
    const allowFallback = req.body?.allowFallback !== false;
    const categories = resolveCategories(req.body?.categories);

    if (!text) {
      res.status(400).json({ error: 'Ticket text is required.' });
      return;
    }
    if (text.length > 4000) {
      res.status(400).json({ error: 'Ticket text must be 4,000 characters or fewer.' });
      return;
    }

    try {
      const result = await analyzeWithOptionalFallback(text, categories, model, allowFallback, {
        sender,
        subject,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze ticket.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/tickets/analyze-batch', async (req, res) => {
    const rawTickets = Array.isArray(req.body?.tickets) ? req.body.tickets : [];
    const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
    const allowFallback = req.body?.allowFallback !== false;
    const categories = resolveCategories(req.body?.categories);

    const cleanTickets = rawTickets
      .map((item: unknown) => {
        if (typeof item === 'string') {
          return { text: item.trim() };
        }
        if (item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string') {
          const obj = item as { text: string; sender?: unknown; subject?: unknown };
          return {
            text: obj.text.trim(),
            sender: typeof obj.sender === 'string' ? obj.sender.trim() : undefined,
            subject: typeof obj.subject === 'string' ? obj.subject.trim() : undefined,
          };
        }
        return { text: '' };
      })
      .filter((item: { text: string }) => item.text.length > 0)
      .slice(0, 50);

    if (cleanTickets.length === 0) {
      res.status(400).json({ error: 'Provide at least one non-empty ticket line.' });
      return;
    }

    try {
      const results: Array<{ text: string } & TicketAnalysisResult> = new Array(cleanTickets.length);
      const concurrency = 4;
      let cursor = 0;

      async function worker() {
        while (cursor < cleanTickets.length) {
          const idx = cursor++;
          const item = cleanTickets[idx];
          const analysis = await analyzeWithOptionalFallback(
            item.text,
            categories,
            model,
            allowFallback,
            { sender: item.sender, subject: item.subject }
          );
          results[idx] = { text: item.text, ...analysis };
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(concurrency, cleanTickets.length) }, () => worker())
      );

      res.json({ results });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Batch analysis failed.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/gmail/messages', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Gmail OAuth Bearer token.' });
      return;
    }

    const q = typeof req.query.q === 'string' && req.query.q.trim()
      ? req.query.q.trim()
      : 'in:inbox newer_than:2d';
    const pageToken =
      typeof req.query.pageToken === 'string' && req.query.pageToken.trim()
        ? req.query.pageToken.trim()
        : undefined;
    const maxResultsRaw = Number(req.query.maxResults) || 25;
    const maxResults = Math.min(Math.max(maxResultsRaw, 1), 50);

    try {
      const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
      listUrl.searchParams.set('q', q);
      listUrl.searchParams.set('maxResults', String(maxResults));
      if (pageToken) {
        listUrl.searchParams.set('pageToken', pageToken);
      }

      const listRes = await fetch(listUrl.toString(), {
        headers: { Authorization: authHeader },
      });

      if (!listRes.ok) {
        const errBody = await listRes.text();
        res.status(listRes.status).json({
          error: `Gmail API error (${listRes.status}): ${errBody}`,
        });
        return;
      }

      const listData = (await listRes.json()) as {
        messages?: Array<{ id: string; threadId: string }>;
        nextPageToken?: string;
      };
      const messageRefs = listData.messages ?? [];

      if (messageRefs.length === 0) {
        res.json({ messages: [], nextPageToken: null });
        return;
      }

      const messages = await Promise.all(
        messageRefs.map(async (ref) => {
          const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
            { headers: { Authorization: authHeader } }
          );
          if (!msgRes.ok) return null;
          const msgData = (await msgRes.json()) as {
            id: string;
            threadId: string;
            snippet?: string;
            payload?: GmailPayloadPart;
          };

          const headers = msgData.payload?.headers ?? [];
          const findHeader = (name: string) =>
            headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';

          const subject = findHeader('Subject') || '(No Subject)';
          const from = findHeader('From') || 'Unknown Sender';
          const date = findHeader('Date') || '';
          const cleanSnippet = decodeHtmlEntities(msgData.snippet ?? '');
          const extractedBody = decodeHtmlEntities(extractGmailBody(msgData.payload)) || cleanSnippet;

          return {
            id: msgData.id,
            threadId: msgData.threadId,
            subject,
            from,
            date,
            snippet: cleanSnippet,
            bodyText: extractedBody.slice(0, 3000),
          };
        })
      );

      res.json({
        messages: messages.filter(Boolean),
        nextPageToken: listData.nextPageToken ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Gmail messages.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DeskTriage server running on http://localhost:${PORT}`);
  });
}

startServer();
