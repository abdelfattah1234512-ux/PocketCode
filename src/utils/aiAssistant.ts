import { AiModelOption, LanguageMode, UILanguage } from '../types/editor';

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

export async function runGeminiAssistant(req: AiAssistRequest): Promise<string> {
  const key = (req.apiKey || '').trim();
  if (!key) {
    throw new Error(
      req.uiLanguage === 'ar'
        ? 'يرجى إدخال مفتاح Gemini API في الإعدادات أولاً.'
        : 'Please add your Gemini API key in Settings first.'
    );
  }

  const replyLang = req.uiLanguage === 'ar' ? 'Arabic (with English code terms)' : 'English';
  let systemInstruction = '';

  if (req.mode === 'explain') {
    systemInstruction = `You are a concise coding tutor. Explain the provided ${req.languageMode.toUpperCase()} code clearly in ${replyLang}. Highlight any bugs or improvements briefly.`;
  } else if (req.mode === 'fix') {
    systemInstruction = `You are a precise code fixer. Return ONLY the corrected ${req.languageMode.toUpperCase()} code (inside a single fenced code block) that fixes this error cleanly without breaking surrounding structure.`;
  } else {
    systemInstruction = `You are a concise web code generator. Return ONLY clean ${req.languageMode.toUpperCase()} code (inside a fenced code block) matching the user request.`;
  }

  const userParts: string[] = [];
  if (req.problemMessage) {
    userParts.push(`Problem reported: ${req.problemMessage}`);
  }
  if (req.prompt) {
    userParts.push(`Request: ${req.prompt}`);
  }
  if (req.codeContext) {
    userParts.push(`Current file (${req.languageMode}):\n\`\`\`${req.languageMode}\n${req.codeContext.slice(0, 12_000)}\n\`\`\``);
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    req.model || 'gemini-4-hydrogen'
  )}:generateContent`;

  const response = await fetch(endpoint, {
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
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 1600,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API (${response.status}): ${errText.slice(0, 180) || response.statusText}`);
  }

  const data = await response.json();
  const text: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p.text || '')
      .join('') || '';

  return text.trim();
}

export function extractFirstCodeBlock(markdown: string): string {
  const match = markdown.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : markdown.trim();
}
