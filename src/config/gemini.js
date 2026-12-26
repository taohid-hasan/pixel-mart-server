import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

function stripMarkdownFences(rawText) {
  return rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Ask the Gemini API to select and explain up to 4 candidate products for a user query.
 * Enforces request timeout and handles upstream/parsing errors without leaking secrets.
 * @param {{ query: string, candidates: Array<Record<string, any>> }} params
 * @param {{ config?: typeof env, fetchImpl?: typeof fetch }} [deps]
 */
export async function requestGeminiRecommendations(
  { query, candidates },
  { config = env, fetchImpl = fetch } = {}
) {
  if (!config.geminiApiKey) {
    throw new AppError(503, 'AI recommendation service is not configured');
  }

  const model = config.geminiModel || 'gemini-2.5-flash';
  const timeoutMs = Number(config.geminiTimeoutMs) > 0 ? Number(config.geminiTimeoutMs) : 8000;

  const compactCandidates = candidates.map((c) => ({
    id: String(c._id),
    name: c.name,
    category: c.category?.name || c.category?.slug || '',
    shortDescription: c.shortDescription,
    tags: Array.isArray(c.tags) ? c.tags.slice(0, 8) : [],
    fileType: c.fileType,
    price: c.discountPrice ?? c.price,
    rating: c.rating ?? 0,
    salesCount: c.salesCount ?? 0,
  }));

  const prompt = [
    'You are a digital marketplace shopping assistant for PixelMart.',
    `User query: ${JSON.stringify(query)}`,
    'Select up to 4 most relevant products from the candidate JSON array below and provide a concise 1-sentence reason for each.',
    'Rules:',
    '- Return ONLY valid JSON with shape: {"recommendations":[{"productId":"<id>","reason":"<why it fits>"}]}',
    '- Choose ONLY from the provided candidate "id" values. Never invent product IDs.',
    '- Maximum 4 items. If none match well, return the closest matches or an empty array.',
    `Candidates: ${JSON.stringify(compactCandidates)}`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 600,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new AppError(503, 'Recommendation service is temporarily busy');
      }
      throw new AppError(502, `Recommendation provider returned status ${response.status}`);
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || '')
      .join('')
      .trim();

    if (!rawText) {
      throw new AppError(502, 'Recommendation provider returned an empty response');
    }

    let parsed;
    try {
      parsed = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      throw new AppError(502, 'Recommendation provider returned invalid JSON');
    }

    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.recommendations)
        ? parsed.recommendations
        : null;

    if (!list) {
      throw new AppError(502, 'Recommendation provider returned an unexpected payload');
    }

    return list;
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AppError(504, 'Recommendation request timed out');
    }
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(502, 'Failed to fetch recommendations from provider');
  } finally {
    clearTimeout(timer);
  }
}
