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
          ? `النموذج غير موجود ("${modelId}"): تحقق من اسم النموذج في الإعدادات (مثلاً gemini-4-hydrogen أو gemini-3.1-flash-lite).`
          : `Model not found ("${modelId}"): check or edit the model ID in Settings (for example, gemini-4-hydrogen or gemini-3.1-flash-lite).`
      );
    }
    throw new Error(
      rawMessage
        ? rawMessage.slice(0, 260)
        : `Gemini API (${response.status}): ${response.statusText}`
    );
  }

  const data = (await response.json()) as { text?: string };
  return (data?.text || '').trim();
}

export function extractFirstCodeBlock(markdown: string): string {
  const match = markdown.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : markdown.trim();
}
