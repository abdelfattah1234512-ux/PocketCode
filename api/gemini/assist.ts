import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_MODES = new Set(['explain', 'fix', 'generate']);
const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{1,80}$/;
const LANGUAGE_MODE_REGEX = /^[a-zA-Z0-9_+#-]{1,24}$/;

const MAX_BODY_BYTES = 100 * 1024;
const MAX_CODE_CONTEXT_LENGTH = 12_000;
const MAX_PROMPT_LENGTH = 4_000;
const MAX_PROBLEM_LENGTH = 2_000;
const UPSTREAM_TIMEOUT_MS = 50_000;

export interface GeminiAssistResult {
  status: number;
  payload:
    | { text: string }
    | { error: { code: string; message: string } };
}

interface ParsedAssistInput {
  modelId: string;
  mode: string;
  languageMode: string;
  isAr: boolean;
  systemInstruction: string;
  input: string;
  wantStream: boolean;
  thinkingLevel?: 'low' | 'minimal';
}

let cachedClient: { key: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedClient.key !== apiKey) {
    cachedClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }),
    };
  }
  return cachedClient.client;
}

function resolveThinkingLevel(modelId: string): 'low' | 'minimal' | undefined {
  const lower = modelId.toLowerCase();
  if (lower.includes('flash-lite')) {
    return undefined; // Defaults to minimal (lowest latency)
  }
  if (lower === 'gemini-helium') {
    return 'minimal';
  }
  if (
    lower.startsWith('gemini-4-') ||
    lower.includes('hydrogen') ||
    lower.includes('neon') ||
    lower.includes('argon') ||
    lower.includes('carbon')
  ) {
    return 'low';
  }
  return undefined;
}

function buildSystemInstruction(
  mode: string,
  languageMode: string,
  isAr: boolean
): string {
  const langUpper = languageMode.toUpperCase();
  const replyLang = isAr ? 'Arabic (with English code terms)' : 'English';
  if (mode === 'explain') {
    return `You are a concise coding tutor. Explain the provided ${langUpper} code clearly in ${replyLang}. Highlight any bugs or improvements briefly.`;
  }
  if (mode === 'fix') {
    return `You are a precise code fixer. Return ONLY the corrected ${langUpper} code (inside a single fenced code block) that fixes this error cleanly without breaking surrounding structure.`;
  }
  return `You are a concise web code generator. Return ONLY clean ${langUpper} code (inside a single fenced code block) matching the user request.`;
}

function parseAssistInput(
  rawBody: unknown
): { ok: true; data: ParsedAssistInput } | { ok: false; result: GeminiAssistResult } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<
    string,
    unknown
  >;

  const uiLanguage = body.uiLanguage === 'ar' ? 'ar' : 'en';
  const isAr = uiLanguage === 'ar';

  const mode = typeof body.mode === 'string' ? body.mode : '';
  if (!ALLOWED_MODES.has(mode)) {
    return {
      ok: false,
      result: {
        status: 400,
        payload: {
          error: {
            code: 'INVALID_MODE',
            message: isAr ? 'نوع المهمة غير صالح.' : 'Invalid AI task mode.',
          },
        },
      },
    };
  }

  const rawModel = typeof body.model === 'string' ? body.model.trim() : '';
  const modelId = rawModel || DEFAULT_AI_MODEL;
  if (!MODEL_ID_REGEX.test(modelId)) {
    return {
      ok: false,
      result: {
        status: 400,
        payload: {
          error: {
            code: 'INVALID_MODEL',
            message: isAr ? 'معرّف النموذج غير صالح.' : 'Invalid Gemini model identifier.',
          },
        },
      },
    };
  }

  const rawLanguageMode =
    typeof body.languageMode === 'string' ? body.languageMode.trim() : 'html';
  const languageMode = LANGUAGE_MODE_REGEX.test(rawLanguageMode)
    ? rawLanguageMode
    : 'html';

  const codeContext =
    typeof body.codeContext === 'string'
      ? body.codeContext.slice(0, MAX_CODE_CONTEXT_LENGTH)
      : '';
  const problemMessage =
    typeof body.problemMessage === 'string'
      ? body.problemMessage.trim().slice(0, MAX_PROBLEM_LENGTH)
      : '';
  const prompt =
    typeof body.prompt === 'string'
      ? body.prompt.trim().slice(0, MAX_PROMPT_LENGTH)
      : '';

  const userParts: string[] = [];
  if (problemMessage) {
    userParts.push(`Problem reported: ${problemMessage}`);
  }
  if (prompt) {
    userParts.push(`Request: ${prompt}`);
  }
  if (codeContext) {
    userParts.push(
      `Current file (${languageMode}):\n\`\`\`${languageMode}\n${codeContext}\n\`\`\``
    );
  }

  if (userParts.length === 0) {
    return {
      ok: false,
      result: {
        status: 400,
        payload: {
          error: {
            code: 'EMPTY_INPUT',
            message: isAr
              ? 'يرجى تقديم كود أو سؤال أو وصف للخطأ.'
              : 'Please provide code, a prompt, or a problem description.',
          },
        },
      },
    };
  }

  return {
    ok: true,
    data: {
      modelId,
      mode,
      languageMode,
      isAr,
      systemInstruction: buildSystemInstruction(mode, languageMode, isAr),
      input: userParts.join('\n\n'),
      wantStream: body.stream === true,
      thinkingLevel: resolveThinkingLevel(modelId),
    },
  };
}

function formatUpstreamError(
  err: unknown,
  modelId: string,
  isAr: boolean
): { status: number; message: string; code: string } {
  const errObj = (err && typeof err === 'object' ? err : {}) as {
    name?: string;
    status?: number;
    code?: number | string;
    message?: string;
    error?: { status?: string; code?: number; message?: string };
  };

  if (errObj.name === 'AbortError') {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: isAr
        ? `استغرق النموذج ("${modelId}") وقتاً طويلاً للرد. جرّب النموذج السريع gemini-3.5-flash-lite من الإعدادات.`
        : `Model ("${modelId}") took too long to respond. Try switching to the fast model gemini-3.5-flash-lite in Settings.`,
    };
  }

  const rawStatus =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.error?.code === 'number'
        ? errObj.error.code
        : 500;
  const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  const rawMessage = String(
    errObj.error?.message || errObj.message || 'Upstream AI request failed'
  ).slice(0, 240);
  const apiStatus = String(errObj.error?.status || errObj.code || '');
  const lower = rawMessage.toLowerCase();

  if (
    status === 404 ||
    apiStatus === 'NOT_FOUND' ||
    /not found|not supported for generatecontent|unknown model/i.test(lower)
  ) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: isAr
        ? `النموذج غير موجود ("${modelId}"): تحقق من اسم النموذج في الإعدادات (مثلاً gemini-3.5-flash-lite أو gemini-4-hydrogen).`
        : `Model not found ("${modelId}"): check or edit the model ID in Settings (for example, gemini-3.5-flash-lite or gemini-4-hydrogen).`,
    };
  }

  if (
    status === 403 ||
    apiStatus === 'PERMISSION_DENIED' ||
    /api_key_invalid|api key not valid|invalid api key/i.test(lower)
  ) {
    return {
      status: status === 403 ? 403 : 400,
      code: status === 403 ? 'PERMISSION_DENIED' : 'API_KEY_INVALID',
      message: isAr
        ? 'تعذّر التحقق من مفتاح Gemini API على الخادم. يرجى التحقق منه في إعدادات المتغيرات البيئية (GEMINI_API_KEY).'
        : 'Unable to verify the Gemini API key on the server. Please check GEMINI_API_KEY in your environment variables.',
    };
  }

  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: isAr
        ? 'تم تجاوز حصة استخدام Gemini API حالياً. حاول لاحقاً أو راجع خطة المفتاح.'
        : 'Gemini API quota exceeded. Please try again later or check your key tier.',
    };
  }

  return {
    status,
    code: apiStatus || 'UPSTREAM_ERROR',
    message: `Gemini API (${status}): ${rawMessage}`,
  };
}

function createTimeoutError(): Error {
  const err = new Error('Upstream AI request timed out');
  err.name = 'AbortError';
  return err;
}

async function withHardTimeout<T>(promise: Promise<T>, ms: number, controller: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(createTimeoutError());
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Non-streaming request handler shared between server.ts and Vercel serverless function.
 */
export async function handleGeminiAssist(rawBody: unknown): Promise<GeminiAssistResult> {
  const parsed = parseAssistInput(rawBody);
  if (!parsed.ok) return parsed.result;

  const { modelId, isAr, systemInstruction, input, thinkingLevel } = parsed.data;
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      payload: {
        error: {
          code: 'MISSING_API_KEY',
          message: isAr
            ? 'مفتاح Gemini API غير مضبوط على الخادم. يرجى إضافة المتغير GEMINI_API_KEY.'
            : 'Gemini API key is not configured on the server. Please add the GEMINI_API_KEY environment variable.',
        },
      },
    };
  }

  const controller = new AbortController();
  try {
    const interaction = await withHardTimeout(
      ai.interactions.create(
        {
          model: modelId,
          system_instruction: systemInstruction,
          input,
          ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
          store: false,
        },
        { signal: controller.signal }
      ),
      UPSTREAM_TIMEOUT_MS,
      controller
    );

    return {
      status: 200,
      payload: { text: (interaction.output_text ?? '').trim() },
    };
  } catch (err) {
    const formatted = formatUpstreamError(err, modelId, isAr);
    return {
      status: formatted.status,
      payload: {
        error: {
          code: formatted.code,
          message: formatted.message,
        },
      },
    };
  }
}

type VercelLikeRequest = IncomingMessage & { body?: unknown };
type VercelLikeResponse = ServerResponse & {
  status?: (code: number) => VercelLikeResponse;
  json?: (body: unknown) => VercelLikeResponse | void;
};

function sendJson(res: VercelLikeResponse, status: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const response = res.status(status);
    if (typeof response.json === 'function') {
      response.json(payload);
      return;
    }
  }
  res.statusCode = status;
  res.end(JSON.stringify(payload));
}

function writeSseEvent(res: VercelLikeResponse, data: unknown): void {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * Streams Gemini output over Server-Sent Events (SSE) so responses start arriving
 * immediately instead of risking serverless timeouts waiting for full completion.
 */
export async function handleGeminiAssistStream(
  rawBody: unknown,
  res: VercelLikeResponse
): Promise<void> {
  const parsed = parseAssistInput(rawBody);
  if (!parsed.ok) {
    sendJson(res, parsed.result.status, parsed.result.payload);
    return;
  }

  const { modelId, isAr, systemInstruction, input, thinkingLevel } = parsed.data;
  const ai = getGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: {
        code: 'MISSING_API_KEY',
        message: isAr
          ? 'مفتاح Gemini API غير مضبوط على الخادم. يرجى إضافة المتغير GEMINI_API_KEY.'
          : 'Gemini API key is not configured on the server. Please add the GEMINI_API_KEY environment variable.',
      },
    });
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof (res as { flushHeaders?: () => void }).flushHeaders === 'function') {
    (res as { flushHeaders: () => void }).flushHeaders();
  }

  // Send initial SSE comment immediately so proxies/browsers keep the stream open
  res.write(': start\n\n');

  const controller = new AbortController();
  const hardTimeoutMs = modelId === 'gemini-4-hydrogen' ? 20_000 : UPSTREAM_TIMEOUT_MS;
  try {
    const stream = await withHardTimeout(
      ai.interactions.create(
        {
          model: modelId,
          system_instruction: systemInstruction,
          input,
          ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
          stream: true,
          store: false,
        },
        { signal: controller.signal }
      ),
      hardTimeoutMs,
      controller
    );

    const iterator = stream[Symbol.asyncIterator]();
    const firstTimeoutMs = hardTimeoutMs;
    let receivedAnyDelta = false;
    while (true) {
      if (res.writableEnded || res.destroyed) break;
      const step = receivedAnyDelta
        ? await withHardTimeout(iterator.next(), UPSTREAM_TIMEOUT_MS, controller)
        : await withHardTimeout(iterator.next(), firstTimeoutMs, controller);
      if (step.done) break;
      const event = step.value;
      if (
        event.event_type === 'step.delta' &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        receivedAnyDelta = true;
        writeSseEvent(res, { delta: event.delta.text });
      }
    }

    if (!res.writableEnded && !res.destroyed) {
      writeSseEvent(res, { done: true });
      res.end();
    }
  } catch (err) {
    if (!res.writableEnded && !res.destroyed) {
      const formatted = formatUpstreamError(err, modelId, isAr);
      writeSseEvent(res, {
        error: {
          code: formatted.code,
          message: formatted.message,
        },
      });
      res.end();
    }
  }
}

async function readJsonBody(req: VercelLikeRequest): Promise<
  { ok: true; value: unknown } | { ok: false; status: number; message: string }
> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        return { ok: false, status: 413, message: 'Request payload too large.' };
      }
      try {
        return { ok: true, value: JSON.parse(req.body) };
      } catch {
        return { ok: false, status: 400, message: 'Invalid request payload.' };
      }
    }
    return { ok: true, value: req.body };
  }

  return await new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        resolve({ ok: false, status: 413, message: 'Request payload too large.' });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({ ok: true, value: {} });
        return;
      }
      try {
        resolve({ ok: true, value: JSON.parse(raw) });
      } catch {
        resolve({ ok: false, status: 400, message: 'Invalid request payload.' });
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, status: 400, message: 'Invalid request payload.' });
    });
  });
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, {
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST requests are supported.',
      },
    });
    return;
  }

  const parsed = await readJsonBody(req);
  if (!parsed.ok) {
    sendJson(res, parsed.status, {
      error: {
        code: 'BAD_REQUEST',
        message: parsed.message,
      },
    });
    return;
  }

  const bodyObj = (parsed.value && typeof parsed.value === 'object'
    ? parsed.value
    : {}) as Record<string, unknown>;

  if (bodyObj.stream === true) {
    await handleGeminiAssistStream(parsed.value, res);
    return;
  }

  const result = await handleGeminiAssist(parsed.value);
  sendJson(res, result.status, result.payload);
}
