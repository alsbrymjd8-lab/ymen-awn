import type { Trade, TradeCategory } from '../types';

export interface TradeSearchResult {
  trade: Trade;
  category?: TradeCategory;
  score: number;
  matchType: 'exact' | 'prefix' | 'contains' | 'keyword';
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_RE = /\u0640/g;
const ARABIC_ALEF_RE = /[أإآٱ]/g;
const SEPARATORS_RE = /[/\\(),،.;:!?_\-+]+/g;

/**
 * Normalizes Arabic text for consistent instant search and duplicate detection:
 * - Converts أ/إ/آ/ٱ -> ا
 * - Converts ة -> ه
 * - Converts ى -> ي
 * - Removes Arabic diacritics (tashkeel) and tatweel
 * - Collapses repeated whitespace and trims
 */
export function normalizeArabic(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(ARABIC_TATWEEL_RE, '')
    .replace(ARABIC_ALEF_RE, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Additional phonetic folding used only for fuzzy/similarity scoring
 * (e.g. سائق <-> سايق, كهربائي <-> كهربايي).
 */
function foldForFuzzy(normalized: string): string {
  return normalized
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ء/g, '');
}

function tokenizeArabic(normalized: string): string[] {
  return normalized
    .replace(SEPARATORS_RE, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Light Arabic stemming for similarity matching:
 * strips common prefixes (ال/وال/بال/لل) and plural/feminine endings when safe.
 */
function stemArabicToken(token: string): string {
  let word = foldForFuzzy(token);
  const prefixes = ['وال', 'بال', 'كال', 'فال', 'ال', 'لل'];
  for (const prefix of prefixes) {
    if (word.startsWith(prefix) && word.length - prefix.length >= 3) {
      word = word.slice(prefix.length);
      break;
    }
  }
  const suffixes = ['ات', 'ون', 'ين', 'يه', 'ه'];
  for (const suffix of suffixes) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      word = word.slice(0, word.length - suffix.length);
      break;
    }
  }
  return word;
}

function getMainTradeLabel(tradeName: string): string {
  const idx = tradeName.indexOf('(');
  return (idx >= 0 ? tradeName.slice(0, idx) : tradeName).trim();
}

function bigrams(str: string): string[] {
  if (str.length < 2) return str ? [str] : [];
  const out: string[] = [];
  for (let i = 0; i < str.length - 1; i += 1) {
    out.push(str.slice(i, i + 2));
  }
  return out;
}

function diceSimilarity(aRaw: string, bRaw: string): number {
  const a = foldForFuzzy(aRaw.replace(/\s+/g, ''));
  const b = foldForFuzzy(bRaw.replace(/\s+/g, ''));
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const aGrams = bigrams(a);
  const bGrams = bigrams(b);
  const bCounts = new Map<string, number>();
  for (const g of bGrams) {
    bCounts.set(g, (bCounts.get(g) ?? 0) + 1);
  }
  let overlap = 0;
  for (const g of aGrams) {
    const count = bCounts.get(g) ?? 0;
    if (count > 0) {
      overlap += 1;
      bCounts.set(g, count - 1);
    }
  }
  return (2 * overlap) / (aGrams.length + bGrams.length);
}

function scoreSingleToken(
  token: string,
  nameNorm: string,
  nameTokens: string[],
  categoryTokens: string[],
  keywordNorms: string[],
  keywordTokens: string[]
): { score: number; matchType: TradeSearchResult['matchType'] } | null {
  const fuzzyToken = foldForFuzzy(token);
  const stemmedToken = stemArabicToken(token);

  if (nameTokens.some((t) => t === token || foldForFuzzy(t) === fuzzyToken)) {
    return { score: 220, matchType: 'exact' };
  }
  if (nameTokens.some((t) => t.startsWith(token) || foldForFuzzy(t).startsWith(fuzzyToken))) {
    return { score: 170, matchType: 'prefix' };
  }
  if (nameNorm.includes(token) || foldForFuzzy(nameNorm).includes(fuzzyToken)) {
    return { score: 130, matchType: 'contains' };
  }
  if (
    stemmedToken.length >= 3 &&
    nameTokens.some((t) => stemArabicToken(t) === stemmedToken || stemArabicToken(t).startsWith(stemmedToken))
  ) {
    return { score: 115, matchType: 'contains' };
  }

  if (
    keywordNorms.some((k) => k === token || foldForFuzzy(k) === fuzzyToken) ||
    keywordTokens.some((t) => t === token || foldForFuzzy(t) === fuzzyToken)
  ) {
    return { score: 120, matchType: 'keyword' };
  }
  if (
    keywordNorms.some((k) => k.startsWith(token) || foldForFuzzy(k).startsWith(fuzzyToken)) ||
    keywordTokens.some((t) => t.startsWith(token) || foldForFuzzy(t).startsWith(fuzzyToken))
  ) {
    return { score: 100, matchType: 'keyword' };
  }
  if (keywordNorms.some((k) => k.includes(token) || foldForFuzzy(k).includes(fuzzyToken))) {
    return { score: 85, matchType: 'keyword' };
  }
  if (
    stemmedToken.length >= 3 &&
    keywordTokens.some((t) => stemArabicToken(t) === stemmedToken)
  ) {
    return { score: 80, matchType: 'keyword' };
  }

  if (categoryTokens.some((t) => t === token || foldForFuzzy(t) === fuzzyToken)) {
    return { score: 65, matchType: 'contains' };
  }
  if (categoryTokens.some((t) => t.startsWith(token) || t.includes(token))) {
    return { score: 45, matchType: 'contains' };
  }

  return null;
}

/**
 * Instant Arabic smart search across trade names, category names, and search_keywords.
 * Supports multi-word queries and ranks results:
 * exact match > prefix match > substring match > keyword synonym match.
 */
export function searchTrades(
  query: string,
  trades: Trade[],
  categories: TradeCategory[]
): TradeSearchResult[] {
  const normQuery = normalizeArabic(query);
  if (!normQuery) return [];

  const fuzzyQuery = foldForFuzzy(normQuery);
  const queryTokens = tokenizeArabic(normQuery);
  if (queryTokens.length === 0) return [];

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const results: TradeSearchResult[] = [];

  for (const trade of trades) {
    if (trade.is_active === false) continue;
    const category = categoryMap.get(trade.category_id);
    if (category && category.is_active === false) continue;

    const nameNorm = normalizeArabic(trade.name);
    const mainLabelNorm = normalizeArabic(getMainTradeLabel(trade.name));
    const fuzzyName = foldForFuzzy(nameNorm);
    const fuzzyMain = foldForFuzzy(mainLabelNorm);
    const nameTokens = tokenizeArabic(nameNorm);

    const catNorm = category ? normalizeArabic(category.name) : '';
    const catTokens = tokenizeArabic(catNorm);

    const keywordNorms = (trade.search_keywords ?? [])
      .map(normalizeArabic)
      .filter(Boolean);
    const keywordTokens = keywordNorms.flatMap(tokenizeArabic);

    let fullPhraseScore = 0;
    let matchType: TradeSearchResult['matchType'] = 'keyword';

    if (nameNorm === normQuery || mainLabelNorm === normQuery || fuzzyMain === fuzzyQuery) {
      fullPhraseScore = 1000;
      matchType = 'exact';
    } else if (
      nameNorm.startsWith(normQuery) ||
      mainLabelNorm.startsWith(normQuery) ||
      fuzzyName.startsWith(fuzzyQuery) ||
      fuzzyMain.startsWith(fuzzyQuery)
    ) {
      fullPhraseScore = 820;
      matchType = 'prefix';
    } else if (
      nameTokens.some((t) => t.startsWith(normQuery) || foldForFuzzy(t).startsWith(fuzzyQuery))
    ) {
      fullPhraseScore = 720;
      matchType = 'prefix';
    } else if (nameNorm.includes(normQuery) || fuzzyName.includes(fuzzyQuery)) {
      fullPhraseScore = 600;
      matchType = 'contains';
    } else if (keywordNorms.some((k) => k === normQuery || foldForFuzzy(k) === fuzzyQuery)) {
      fullPhraseScore = 540;
      matchType = 'keyword';
    } else if (
      keywordNorms.some((k) => k.startsWith(normQuery) || foldForFuzzy(k).startsWith(fuzzyQuery))
    ) {
      fullPhraseScore = 470;
      matchType = 'keyword';
    } else if (
      keywordNorms.some((k) => k.includes(normQuery) || foldForFuzzy(k).includes(fuzzyQuery))
    ) {
      fullPhraseScore = 400;
      matchType = 'keyword';
    } else if (catNorm && catNorm.includes(normQuery)) {
      fullPhraseScore = 240;
      matchType = 'contains';
    }

    // Token-by-token evaluation for multi-word queries
    let tokenScore = 0;
    let allTokensMatched = true;
    let bestTokenType: TradeSearchResult['matchType'] | null = null;
    const typeRank: Record<TradeSearchResult['matchType'], number> = {
      exact: 4,
      prefix: 3,
      contains: 2,
      keyword: 1,
    };

    for (const token of queryTokens) {
      const hit = scoreSingleToken(
        token,
        nameNorm,
        nameTokens,
        catTokens,
        keywordNorms,
        keywordTokens
      );
      if (!hit) {
        allTokensMatched = false;
        break;
      }
      tokenScore += hit.score;
      if (!bestTokenType || typeRank[hit.matchType] > typeRank[bestTokenType]) {
        bestTokenType = hit.matchType;
      }
    }

    if (fullPhraseScore === 0 && !allTokensMatched) {
      continue;
    }

    const totalScore = fullPhraseScore + (allTokensMatched ? tokenScore : 0);
    const finalType =
      fullPhraseScore >= 600
        ? matchType
        : bestTokenType && fullPhraseScore === 0
          ? bestTokenType
          : matchType;

    results.push({
      trade,
      category,
      score: totalScore,
      matchType: finalType,
    });
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.trade.is_featured !== b.trade.is_featured) {
      return a.trade.is_featured ? -1 : 1;
    }
    if (a.trade.sort_order !== b.trade.sort_order) {
      return a.trade.sort_order - b.trade.sort_order;
    }
    return a.trade.name.localeCompare(b.trade.name, 'ar');
  });
}

/**
 * Suggests up to 3 existing trades that are identical or very close to a custom manual input.
 * Returns [] when input is shorter than 2 normalized characters.
 */
export function findSimilarTrades(
  customInput: string,
  trades: Trade[],
  limit = 3
): Trade[] {
  const normInput = normalizeArabic(customInput);
  if (normInput.length < 2) return [];

  const fuzzyInput = foldForFuzzy(normInput);
  const inputTokens = tokenizeArabic(normInput).filter((t) => t.length >= 2);
  const inputStems = inputTokens.map(stemArabicToken).filter((s) => s.length >= 2);

  const scored: Array<{ trade: Trade; score: number }> = [];

  for (const trade of trades) {
    if (trade.is_active === false) continue;

    const nameNorm = normalizeArabic(trade.name);
    const mainNorm = normalizeArabic(getMainTradeLabel(trade.name));
    const fuzzyName = foldForFuzzy(nameNorm);
    const fuzzyMain = foldForFuzzy(mainNorm);
    const nameTokens = tokenizeArabic(nameNorm);
    const nameStems = nameTokens.map(stemArabicToken);
    const keywordNorms = (trade.search_keywords ?? [])
      .map(normalizeArabic)
      .filter(Boolean);
    const keywordTokens = keywordNorms.flatMap(tokenizeArabic);
    const keywordStems = keywordTokens.map(stemArabicToken);

    let score = 0;

    // Direct match checks
    if (nameNorm === normInput || mainNorm === normInput || fuzzyMain === fuzzyInput) {
      score = Math.max(score, 1000);
    } else if (mainNorm.startsWith(normInput) || fuzzyMain.startsWith(fuzzyInput)) {
      score = Math.max(score, 850);
    } else if (nameTokens.some((nt) => nt === normInput || foldForFuzzy(nt) === fuzzyInput)) {
      score = Math.max(score, 820);
    } else if (nameNorm.includes(normInput) || fuzzyName.includes(fuzzyInput)) {
      score = Math.max(score, 740);
    } else if (normInput.length >= 3 && mainNorm.length >= 3 && normInput.includes(mainNorm)) {
      score = Math.max(score, 680);
    }

    // Keyword checks
    for (const kw of keywordNorms) {
      const fuzzyKw = foldForFuzzy(kw);
      if (kw === normInput || fuzzyKw === fuzzyInput) {
        score = Math.max(score, 700);
      } else if (kw.startsWith(normInput) || fuzzyKw.startsWith(fuzzyInput)) {
        score = Math.max(score, 600);
      } else if (kw.includes(normInput) || (kw.length >= 3 && normInput.includes(kw))) {
        score = Math.max(score, 520);
      }
    }

    // Token / stem overlap for multi-word phrases
    if (inputTokens.length > 0) {
      let matchedTokens = 0;
      for (let i = 0; i < inputTokens.length; i += 1) {
        const tok = inputTokens[i];
        const stem = inputStems[i];
        const fuzzyTok = foldForFuzzy(tok);
        const hitName =
          nameTokens.some(
            (nt, idx) =>
              nt === tok ||
              foldForFuzzy(nt) === fuzzyTok ||
              (tok.length >= 3 && (nt.startsWith(tok) || tok.startsWith(nt))) ||
              (stem && stem.length >= 3 && nameStems[idx] === stem)
          );
        const hitKw = keywordTokens.some(
          (kt, idx) =>
            kt === tok ||
            foldForFuzzy(kt) === fuzzyTok ||
            (tok.length >= 3 && (kt.startsWith(tok) || tok.startsWith(kt))) ||
            (stem && stem.length >= 3 && keywordStems[idx] === stem)
        );
        if (hitName) matchedTokens += 1.25;
        else if (hitKw) matchedTokens += 1;
      }
      if (matchedTokens >= 1) {
        score = Math.max(score, Math.round(280 + matchedTokens * 140));
      }
    }

    // Bigram fuzzy similarity (handles minor spelling mistakes like تنظف خزان, بلااط)
    if (normInput.length >= 3) {
      let bestSim = Math.max(
        diceSimilarity(normInput, mainNorm),
        diceSimilarity(normInput, nameNorm)
      );
      for (const nt of nameTokens) {
        if (nt.length >= 3) {
          bestSim = Math.max(bestSim, diceSimilarity(normInput, nt));
        }
      }
      for (const kw of keywordNorms) {
        if (kw.length >= 3) {
          bestSim = Math.max(bestSim, diceSimilarity(normInput, kw));
        }
      }
      if (inputTokens.length > 1) {
        let tokenSimSum = 0;
        const candidatePool = [...nameTokens, ...keywordTokens].filter((c) => c.length >= 3);
        for (const it of inputTokens) {
          if (it.length < 3) continue;
          let maxT = 0;
          for (const c of candidatePool) {
            maxT = Math.max(maxT, diceSimilarity(it, c));
          }
          tokenSimSum += maxT;
        }
        const avgTokenSim = tokenSimSum / Math.max(1, inputTokens.filter((t) => t.length >= 3).length);
        bestSim = Math.max(bestSim, avgTokenSim);
      }

      const minThreshold = normInput.length <= 5 ? 0.68 : 0.56;
      if (bestSim >= minThreshold) {
        score = Math.max(score, Math.round(bestSim * 520));
      }
    }

    if (score >= 280) {
      scored.push({ trade, score });
    }
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.trade.is_featured !== b.trade.is_featured) {
        return a.trade.is_featured ? -1 : 1;
      }
      return a.trade.sort_order - b.trade.sort_order;
    })
    .slice(0, limit)
    .map((entry) => entry.trade);
}

/**
 * Checks whether a trade with the exact same normalized name already exists.
 */
export function findExactNormalizedTradeMatch(
  name: string,
  trades: Trade[],
  excludeId?: string
): Trade | undefined {
  const target = normalizeArabic(name);
  if (!target) return undefined;
  return trades.find(
    (t) => t.id !== excludeId && normalizeArabic(t.name) === target
  );
}
