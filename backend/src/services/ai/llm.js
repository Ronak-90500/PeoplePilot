import { env } from '../../config/env.js';
import { geminiFetch } from './geminiClient.js';

export async function generateWithGemini({ system, prompt, history = [], generationConfig = {} }) {
  const contents = [
    ...history.flatMap((h) => [
      { role: 'user', parts: [{ text: h.question }] },
      { role: 'model', parts: [{ text: h.answer }] },
    ]),
    { role: 'user', parts: [{ text: prompt }] },
  ];
  const data = await geminiFetch(`models/${env.geminiModel}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096, ...generationConfig },
  }, { timeoutMs: 60000 });
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text) {
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'empty response';
    throw new Error(`Gemini returned no text (${reason})`);
  }
  return text;
}
