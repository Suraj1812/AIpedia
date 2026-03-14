function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeForRegex(text) {
  return String(text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countKeywordHits(message, keyword) {
  const normalizedMessage = normalizeText(message);
  const normalizedKeyword = normalizeText(keyword);

  if (!normalizedMessage || !normalizedKeyword) {
    return 0;
  }

  const regex = new RegExp(`\\b${escapeForRegex(normalizedKeyword)}\\b`, "g");
  const matches = normalizedMessage.match(regex);
  return matches ? matches.length : 0;
}

function getCandidateTerms(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [values])
        .map((value) => normalizeText(value))
        .filter(Boolean)
    )
  );
}

function getCandidateTokens(values) {
  return Array.from(
    new Set(
      getCandidateTerms(values)
        .flatMap((value) => value.split(" "))
        .filter((token) => token.length > 1)
    )
  );
}

function jaroSimilarity(left, right) {
  const source = normalizeText(left);
  const target = normalizeText(right);

  if (!source || !target) {
    return 0;
  }

  if (source === target) {
    return 1;
  }

  const sourceLength = source.length;
  const targetLength = target.length;
  const matchDistance = Math.max(Math.floor(Math.max(sourceLength, targetLength) / 2) - 1, 0);
  const sourceMatches = new Array(sourceLength).fill(false);
  const targetMatches = new Array(targetLength).fill(false);

  let matches = 0;

  for (let index = 0; index < sourceLength; index += 1) {
    const start = Math.max(0, index - matchDistance);
    const end = Math.min(index + matchDistance + 1, targetLength);

    for (let offset = start; offset < end; offset += 1) {
      if (targetMatches[offset] || source[index] !== target[offset]) {
        continue;
      }

      sourceMatches[index] = true;
      targetMatches[offset] = true;
      matches += 1;
      break;
    }
  }

  if (!matches) {
    return 0;
  }

  let transpositions = 0;
  let offset = 0;

  for (let index = 0; index < sourceLength; index += 1) {
    if (!sourceMatches[index]) {
      continue;
    }

    while (!targetMatches[offset]) {
      offset += 1;
    }

    if (source[index] !== target[offset]) {
      transpositions += 1;
    }

    offset += 1;
  }

  const matchScore = matches;
  return (
    (matchScore / sourceLength +
      matchScore / targetLength +
      (matchScore - transpositions / 2) / matchScore) /
    3
  );
}

function getStringSimilarity(left, right) {
  const source = normalizeText(left);
  const target = normalizeText(right);

  if (!source || !target) {
    return 0;
  }

  const jaro = jaroSimilarity(source, target);
  let prefixLength = 0;

  for (
    let index = 0;
    index < Math.min(4, source.length, target.length) && source[index] === target[index];
    index += 1
  ) {
    prefixLength += 1;
  }

  return jaro + prefixLength * 0.1 * (1 - jaro);
}

function getBestSimilarity(value, candidates) {
  return getCandidateTerms(candidates).reduce((best, candidate) => {
    return Math.max(best, getStringSimilarity(value, candidate));
  }, 0);
}

function scoreFuzzyTermMatch(tokens, candidates, options = {}) {
  const normalizedTokens = Array.from(
    new Set(
      (Array.isArray(tokens) ? tokens : [])
        .map((token) => normalizeText(token))
        .filter(Boolean)
        .filter((token) => token.length > 1)
    )
  );
  const candidateTerms = getCandidateTerms(candidates);
  const candidateTokens = getCandidateTokens(candidates);

  if (!normalizedTokens.length || !candidateTerms.length) {
    return {
      score: 0,
      phraseSimilarity: 0,
      exactHits: 0,
      fuzzyHits: 0,
      strongestTokenSimilarity: 0
    };
  }

  const phrase = normalizedTokens.join(" ");
  const phraseSimilarity = phrase ? getBestSimilarity(phrase, candidateTerms) : 0;
  const tokenThreshold = Number(options.tokenThreshold || 0.9);
  const phraseThreshold = Number(options.phraseThreshold || 0.88);
  const allowLoosePhrase = options.allowLoosePhrase === true;

  let exactHits = 0;
  let fuzzyHits = 0;
  let strongestTokenSimilarity = 0;
  let score = 0;

  normalizedTokens.forEach((token) => {
    const exact = candidateTokens.some((candidate) => candidate === token);
    const bestSimilarity = getBestSimilarity(token, candidateTokens);
    strongestTokenSimilarity = Math.max(strongestTokenSimilarity, bestSimilarity);

    if (exact) {
      exactHits += 1;
      score += 40;
      return;
    }

    if (bestSimilarity >= tokenThreshold) {
      fuzzyHits += 1;
      score += 24;
      return;
    }

    if (token.length >= 4 && bestSimilarity >= tokenThreshold - 0.08) {
      score += 10;
    }
  });

  if (phraseSimilarity >= phraseThreshold) {
    score += 110;
  } else if (allowLoosePhrase && phraseSimilarity >= phraseThreshold - 0.06) {
    score += 70;
  }

  if (normalizedTokens.length === 1) {
    const keyword = normalizedTokens[0];
    const exactPhraseHit = candidateTerms.some((candidate) => candidate === keyword);

    if (!exactPhraseHit && strongestTokenSimilarity < tokenThreshold && phraseSimilarity < phraseThreshold) {
      return {
        score: 0,
        phraseSimilarity,
        exactHits,
        fuzzyHits,
        strongestTokenSimilarity
      };
    }
  }

  if (
    normalizedTokens.length > 1 &&
    fuzzyHits + exactHits < Math.min(2, normalizedTokens.length) &&
    phraseSimilarity < phraseThreshold
  ) {
    score = 0;
  }

  return {
    score,
    phraseSimilarity,
    exactHits,
    fuzzyHits,
    strongestTokenSimilarity
  };
}

module.exports = {
  countKeywordHits,
  getBestSimilarity,
  getCandidateTerms,
  getCandidateTokens,
  getStringSimilarity,
  normalizeText,
  scoreFuzzyTermMatch
};
