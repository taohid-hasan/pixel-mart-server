import { connectDB } from '../../config/db.js';
import { requestGeminiRecommendations } from '../../config/gemini.js';
import { enrichProductsWithCreator } from '../products/product.service.js';

const PRODUCTS_COLLECTION = 'products';
const MAX_CANDIDATES = 20;
const MAX_RECOMMENDATIONS = 4;

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'with',
  'to',
  'of',
  'in',
  'on',
  'is',
  'are',
  'i',
  'me',
  'my',
  'need',
  'want',
  'looking',
  'find',
  'best',
  'good',
  'some',
]);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function extractSearchKeywords(query) {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9+#-]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  return [...new Set(tokens)].slice(0, 8);
}

async function selectApprovedCandidates(query, db) {
  const productsCol = db.collection(PRODUCTS_COLLECTION);
  const keywords = extractSearchKeywords(query);

  let keywordMatches = [];
  if (keywords.length > 0) {
    const pattern = keywords.map(escapeRegex).join('|');
    const regex = { $regex: pattern, $options: 'i' };

    keywordMatches = await productsCol
      .find({
        status: 'approved',
        $or: [
          { name: regex },
          { shortDescription: regex },
          { fullDescription: regex },
          { tags: regex },
          { 'category.name': regex },
          { fileType: regex },
        ],
      })
      .sort({ salesCount: -1, rating: -1, createdAt: -1 })
      .limit(MAX_CANDIDATES)
      .toArray();
  }

  if (keywordMatches.length >= 12) {
    return keywordMatches;
  }

  const fallbackMatches = await productsCol
    .find({ status: 'approved' })
    .sort({ isFeatured: -1, salesCount: -1, rating: -1, createdAt: -1 })
    .limit(MAX_CANDIDATES)
    .toArray();

  const seen = new Set(keywordMatches.map((doc) => String(doc._id)));
  const combined = [...keywordMatches];

  for (const doc of fallbackMatches) {
    if (combined.length >= MAX_CANDIDATES) {
      break;
    }
    const id = String(doc._id);
    if (!seen.has(id)) {
      seen.add(id);
      combined.push(doc);
    }
  }

  return combined;
}

/**
 * Pick approved candidate products from MongoDB and ask Gemini to select and explain up to 4.
 * Ignores unknown/duplicate product IDs returned by the model.
 * @param {string} query
 * @param {{ database?: import('mongodb').Db | null, askGemini?: typeof requestGeminiRecommendations }} [deps]
 */
export async function getProductRecommendations(
  query,
  { database = null, askGemini = requestGeminiRecommendations } = {}
) {
  const db = database || (await connectDB());
  const candidates = await selectApprovedCandidates(query, db);

  if (!candidates.length) {
    return {
      items: [],
      meta: {
        query,
        total: 0,
        candidateCount: 0,
      },
    };
  }

  const candidateMap = new Map(candidates.map((doc) => [String(doc._id), doc]));
  const aiChoices = await askGemini({ query, candidates });

  const selectedDocs = [];
  const reasonsById = new Map();
  const seenIds = new Set();

  for (const choice of aiChoices) {
    if (!choice || typeof choice !== 'object') {
      continue;
    }

    const rawId = choice.productId ?? choice.id;
    if (typeof rawId !== 'string') {
      continue;
    }

    const id = rawId.trim();
    if (!candidateMap.has(id) || seenIds.has(id)) {
      continue;
    }

    seenIds.add(id);
    selectedDocs.push(candidateMap.get(id));

    const reason =
      typeof choice.reason === 'string' && choice.reason.trim()
        ? choice.reason.trim().slice(0, 400)
        : 'Matches your search criteria.';
    reasonsById.set(id, reason);

    if (selectedDocs.length >= MAX_RECOMMENDATIONS) {
      break;
    }
  }

  const enrichedProducts = await enrichProductsWithCreator(selectedDocs, db);
  const items = enrichedProducts.map((product) => ({
    ...product,
    reason: reasonsById.get(product.id) || 'Matches your search criteria.',
  }));

  return {
    items,
    meta: {
      query,
      total: items.length,
      candidateCount: candidates.length,
    },
  };
}
