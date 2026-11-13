import { AiModelOption, DEFAULT_AI_MODEL, LanguageMode, UILanguage } from '../types/editor';

export type AiTaskMode = 'explain' | 'fix' | 'generate';

export interface AiAssistRequest {
  apiKey: string;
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
  const key = (req.apiKey || '').trim();
  if (!key) {
    throw new Error(
      isAr
        ? 'يرجى إدخال مفتاح Gemini API في الإعدادات أولاً.'
        : 'Please add your Gemini API key in Settings first.'
    );
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(
      isAr
        ? 'يحتاج إلى إنترنت — مساعد الذكاء الاصطناعي يتطلب اتصالاً نشطاً بالإنترنت.'
        : 'Needs internet — the AI assistant requires an active internet connection.'
    );
  }

  const modelId = (req.model || DEFAULT_AI_MODEL).trim() || DEFAULT_AI_MODEL;
  const replyLang = isAr ? 'Arabic (with English code terms)' : 'English';
  let systemInstruction = '';

  if (req.mode === 'explain') {
    systemInstruction = `You are a concise coding tutor. Explain the provided ${req.languageMode.toUpperCase()} code clearly in ${replyLang}. Highlight any bugs or improvements briefly.`;
  } else if (req.mode === 'fix') {
    systemInstruction = `You are a precise code fixer. Return ONLY the corrected ${req.languageMode.toUpperCase()} code (inside a single fenced code block) that fixes this error cleanly without breaking surrounding structure.`;
  } else {
    systemInstruction = `You are a concise web code generator. Return ONLY clean ${req.languageMode.toUpperCase()} code (inside a single fenced code block) matching the user request.`;
  }

  const userParts: string[] = [];
  if (req.problemMessage) {
    userParts.push(`Problem reported: ${req.problemMessage}`);
  }
  if (req.prompt) {
    userParts.push(`Request: ${req.prompt}`);
  }
  if (req.codeContext) {
    userParts.push(
      `Current file (${req.languageMode}):\n\`\`\`${req.languageMode}\n${req.codeContext.slice(0, 12_000)}\n\`\`\``
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelId
  )}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userParts.join('\n\n') }],
          },
        ],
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
    if (isModelNotFound) {
      throw new Error(
        isAr
          ? `النموذج غير موجود ("${modelId}"): تحقق من اسم النموذج في الإعدادات (مثلاً gemini-4-hydrogen أو gemini-3.1-flash-lite).`
          : `Model not found ("${modelId}"): check or edit the model ID in Settings (for example, gemini-4-hydrogen or gemini-3.1-flash-lite).`
      );
    }
    throw new Error(
      `Gemini API (${response.status}): ${(rawMessage || response.statusText).slice(0, 220)}`
    );
  }

  const data = await response.json();
  const text: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('') || '';

  return text.trim();
}

export function extractFirstCodeBlock(markdown: string): string {
  const match = markdown.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : markdown.trim();
}
