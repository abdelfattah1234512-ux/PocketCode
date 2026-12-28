import { AiModelOption, DEFAULT_AI_MODEL, LanguageMode, UILanguage } from '../types/editor';

export type AiTaskMode = 'explain' | 'fix' | 'generate';

export interface AiAssistRequest {
  model: AiModelOption;
  mode: AiTaskMode;
  languageMode: LanguageMode;
  uiLanguage: UILanguage;
  codeContext: string;
  problemMessage?: string;
  prompt?: string;
  onChunk?: (accumulatedText: string) => void;
}

export function extractGeminiErrorMessage(status: number, bodyText: string): {
  rawMessage: string;
  isModelNotFound: boolean;
} {
  let rawMessage = bodyText.trim();
  let apiStatus = '';
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed?.error?.message) {
      rawMessage = String(parsed.error.message);
    }
    if (parsed?.error?.status) {
      apiStatus = String(parsed.error.status);
    } else if (parsed?.error?.code) {
      apiStatus = String(parsed.error.code);
    }
  } catch {
    // Plain text fallback
  }
  const lower = rawMessage.toLowerCase();
  const isModelNotFound =
    status === 404 ||
    apiStatus === 'NOT_FOUND' ||
    /not found|not supported for generatecontent|unknown model/i.test(lower);
  return { rawMessage, isModelNotFound };
}

export async function runGeminiAssistant(req: AiAssistRequest): Promise<string> {
  const isAr = req.uiLanguage === 'ar';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(
      isAr
        ? 'يحتاج إلى إنترنت — مساعد الذكاء الاصطناعي يتطلب اتصالاً نشطاً بالإنترنت.'
        : 'Needs internet — the AI assistant requires an active internet connection.'
    );
  }

  const modelId = (req.model || DEFAULT_AI_MODEL).trim() || DEFAULT_AI_MODEL;
  const useStream = typeof req.onChunk === 'function';

  let response: Response;
  try {
    response = await fetch('/api/gemini/assist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        mode: req.mode,
        languageMode: req.languageMode,
        uiLanguage: req.uiLanguage,
        codeContext: req.codeContext,
        problemMessage: req.problemMessage,
        prompt: req.prompt,
        stream: useStream,
      }),
    });
  } catch (err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(
        isAr
          ? 'يحتاج إلى إنترنت — تعذّر الاتصال بالإنترنت.'
          : 'Needs internet — unable to reach the AI service while offline.'
      );
    }
    throw new Error(
      isAr
        ? `يحتاج إلى إنترنت أو تعذّر الوصول إلى الخدمة (${err instanceof Error ? err.message : 'Network error'})`
        : `Needs internet or network error (${err instanceof Error ? err.message : 'Failed to fetch'})`
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const { rawMessage, isModelNotFound } = extractGeminiErrorMessage(response.status, errText);
    if (isModelNotFound && !rawMessage.includes(modelId)) {
      throw new Error(
        isAr
          ? `النموذج غير موجود ("${modelId}"): تحقق من اسم النموذج في الإعدادات (مثلاً gemini-3.5-flash-lite أو gemini-4-hydrogen).`
          : `Model not found ("${modelId}"): check or edit the model ID in Settings (for example, gemini-3.5-flash-lite or gemini-4-hydrogen).`
      );
    }
    throw new Error(
      rawMessage
        ? rawMessage.slice(0, 260)
        : `Gemini API (${response.status}): ${response.statusText}`
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    const processRawEvent = (rawEvent: string) => {
      for (const line of rawEvent.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        let eventData: { delta?: string; done?: boolean; error?: { message?: string } };
        try {
          eventData = JSON.parse(jsonStr);
        } catch {
          continue;
        }
        if (eventData.error?.message) {
          throw new Error(eventData.error.message);
        }
        if (eventData.delta) {
          accumulated += eventData.delta;
          req.onChunk?.(accumulated);
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const rawEvent = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        sepIndex = buffer.indexOf('\n\n');
        processRawEvent(rawEvent);
      }
    }

    if (buffer.trim()) {
      processRawEvent(buffer);
    }

    return accumulated.trim();
  }

  const data = (await response.json()) as { text?: string };
  const text = (data?.text || '').trim();
  if (text) req.onChunk?.(text);
  return text;
}

export function extractFirstCodeBlock(markdown: string): string {
  const match = markdown.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : markdown.trim();
}
