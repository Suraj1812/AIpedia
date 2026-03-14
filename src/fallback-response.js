const { offlineProfiles } = require("./knowledge-base");
const {
  getRelevantChunksForTopic,
  getLearnedTopicDocument
} = require("./learned-topic-store");

const INTENT_PATTERNS = {
  size: ["size", "big", "large", "small", "long", "length", "height", "tall", "weight", "mass"],
  diet: ["diet", "eat", "food", "feeding", "what do", "what does"],
  habitat: ["habitat", "live", "found", "where do", "where does", "range"],
  behavior: ["behavior", "behaviour", "social", "hunt", "hunting", "act"],
  adaptations: ["adaptation", "adaptations", "survive", "survival", "traits"],
  conservation: ["conservation", "endangered", "threat", "threats", "protect"],
  importance: ["important", "importance", "role", "ecosystem", "why"]
};

const INTENT_SIGNAL_WORDS = {
  size: [
    "size",
    "big",
    "large",
    "small",
    "length",
    "long",
    "height",
    "tall",
    "weight",
    "weigh",
    "mass",
    "metre",
    "meter",
    "feet",
    "foot",
    "ft",
    "kg",
    "kilogram",
    "tonne",
    "tonnes",
    "pound",
    "lb"
  ],
  diet: ["diet", "eat", "food", "feeding", "prey", "hunt"],
  habitat: ["habitat", "live", "found", "range", "ocean", "forest", "river"],
  behavior: ["behavior", "behaviour", "social", "hunt", "communicate", "migrate"],
  adaptations: ["adaptation", "adaptations", "trait", "traits", "survive", "survival"],
  conservation: ["conservation", "endangered", "threat", "threats", "protect", "population"],
  importance: ["important", "importance", "role", "ecosystem", "benefit"]
};

const GENERIC_FOLLOW_UPS = new Set([
  "contents",
  "references",
  "external links",
  "see also",
  "notes",
  "citations",
  "further reading",
  "books",
  "articles",
  "websites",
  "gallery"
]);

const INTENT_SENTENCE_PATTERNS = {
  size: /\b(range in size|largest|smallest|weigh|weight|mass|height|tall|long|measures?|metres?|meters?|feet|foot|ft|kilograms?|kg|tonnes?|pounds?|lbs?)\b/i,
  diet: /\b(diet|eat|eats|eating|feed|feeds|feeding|prey|consume|consumes|food)\b/i,
  habitat: /\b(habitat|live|lives|found|range|inhabit|inhabits|ocean|forest|river|grassland|wetland)\b/i,
  behavior: /\b(behavior|behaviour|hunt|hunting|social|migrate|migration|communicat|sing|song|dive|dives)\b/i,
  adaptations: /\b(adaptation|adaptations|trait|traits|survive|survival|camouflage|blubber|flipper)\b/i,
  conservation: /\b(conservation|endangered|threat|threats|protect|population|vulnerable|critically endangered)\b/i,
  importance: /\b(important|importance|role|ecosystem|benefit|pollinate|balance)\b/i
};

const FILLER_WORDS = new Set([
  "tell",
  "me",
  "about",
  "hi",
  "hello",
  "hey",
  "who",
  "why",
  "how",
  "when",
  "where",
  "what",
  "is",
  "are",
  "the",
  "a",
  "an",
  "do",
  "does",
  "can",
  "you",
  "please",
  "explain",
  "describe",
  "give",
  "info",
  "information",
  "on",
  "of"
]);

const GREETING_WORDS = new Set(["hi", "hello", "hey", "yo", "sup"]);

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countKeywordHits(message, keyword) {
  const normalizedKeyword = normalizeText(keyword);

  if (!normalizedKeyword) {
    return 0;
  }

  const regex = new RegExp(`\\b${escapeForRegex(normalizedKeyword)}\\b`, "g");
  const matches = message.match(regex);
  return matches ? matches.length : 0;
}

function detectIntent(message) {
  const normalizedMessage = normalizeText(message);

  return (
    Object.entries(INTENT_PATTERNS).find(([, patterns]) =>
      patterns.some((pattern) => normalizedMessage.includes(pattern))
    ) || ["overview"]
  )[0];
}

function extractSubjectPhrase(message) {
  const words = normalizeText(message)
    .split(" ")
    .filter(Boolean)
    .filter((word) => !FILLER_WORDS.has(word));

  if (!words.length) {
    return "";
  }

  return words.slice(0, 5).join(" ");
}

function extractMeaningfulTokens(message) {
  return normalizeText(message)
    .split(" ")
    .filter(Boolean)
    .filter((word) => !FILLER_WORDS.has(word))
    .filter((word) => word.length > 2);
}

function isGreetingMessage(message) {
  const tokens = normalizeText(message)
    .split(" ")
    .filter(Boolean);

  return tokens.length > 0 && tokens.every((token) => GREETING_WORDS.has(token));
}

function splitIntoSentences(text) {
  return String(text || "")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9("'])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 30);
}

function sentenceMatchesIntent(sentence, intent) {
  if (!sentence || intent === "overview") {
    return true;
  }

  const pattern = INTENT_SENTENCE_PATTERNS[intent];
  return pattern ? pattern.test(sentence) : true;
}

function isJunkySummary(text) {
  const normalized = normalizeText(text);

  if (!normalized) {
    return true;
  }

  if (!/[.!?]/.test(text) && /\b(parvorder|superfamily|subfamily|infraorder|family|genus)\b/i.test(text)) {
    return true;
  }

  return !/[.!?]/.test(text) && normalized.split(" ").length > 10;
}

function scoreTextForTokens(text, tokens) {
  return tokens.reduce((total, token) => {
    const hits = countKeywordHits(text, token);
    return total + (hits ? hits * (token.length + 4) : 0);
  }, 0);
}

function pickBestOverview(entry, document) {
  const candidates = [
    entry.summary,
    document ? document.summary : "",
    ...(document ? document.facts || [] : []),
    ...((document ? document.chunks || [] : []).map((chunk) => splitIntoSentences(chunk.text)[0] || chunk.text))
  ]
    .map((candidate) => String(candidate || "").trim())
    .filter(Boolean);

  return (
    candidates.find((candidate) => !isJunkySummary(candidate)) ||
    candidates[0] ||
    `${entry.name} is a topic AIpedia has stored locally.`
  );
}

function scoreDocumentSentence(sentence, { tokens, intent, entryName, heading, chunkIndex }) {
  const normalizedSentence = normalizeText(sentence);
  const normalizedHeading = normalizeText(heading);
  const normalizedEntryName = normalizeText(entryName);
  let score = scoreTextForTokens(normalizedSentence, tokens);
  const intentSignals = INTENT_SIGNAL_WORDS[intent] || [];
  const intentScore = scoreTextForTokens(normalizedSentence, intentSignals);

  if (entryName) {
    score += countKeywordHits(normalizedSentence, normalizedEntryName) * 12;
  }

  score += intentScore;

  if (intent !== "overview" && intentSignals.length && intentScore === 0) {
    score -= 18;
  }

  if (intent === "size" && /\d/.test(sentence) && /\b(metres?|meters?|feet|foot|ft|kg|kilograms?|tonnes?|pounds?|lbs?)\b/i.test(sentence)) {
    score += 28;
  }

  if (normalizedHeading && normalizedHeading === normalizedEntryName) {
    score += 18;
  } else if (normalizedHeading === "overview") {
    score += 14;
  } else if (normalizedHeading) {
    score -= 4;
  }

  score += Math.max(0, 14 - chunkIndex * 2);

  if (intent === "overview" && /\b(is|are|was|were)\b/i.test(sentence)) {
    score += 8;
  }

  if (!/[.!?]$/.test(sentence)) {
    score -= 4;
  }

  return score;
}

function findBestDocumentSentences(document, message, entryName, limit = 2) {
  if (!document || !Array.isArray(document.chunks)) {
    return [];
  }

  const tokens = extractMeaningfulTokens(message);
  const intent = detectIntent(message);
  const seen = new Set();
  const candidates = [];

  document.chunks.forEach((chunk, chunkIndex) => {
    splitIntoSentences(chunk.text).forEach((sentence, sentenceIndex) => {
      const normalizedSentence = normalizeText(sentence);

      if (!normalizedSentence || seen.has(normalizedSentence)) {
        return;
      }

      seen.add(normalizedSentence);
      if (!sentenceMatchesIntent(sentence, intent)) {
        return;
      }

      candidates.push({
        sentence,
        chunkIndex,
        sentenceIndex,
        score: scoreDocumentSentence(sentence, {
          tokens,
          intent,
          entryName,
          heading: chunk.heading,
          chunkIndex
        })
      });
    });
  });

  return candidates
    .filter((candidate) => candidate.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      if (left.chunkIndex !== right.chunkIndex) {
        return left.chunkIndex - right.chunkIndex;
      }

      return left.sentenceIndex - right.sentenceIndex;
    })
    .slice(0, limit)
    .map((candidate) => candidate.sentence);
}

function cleanFollowUps(followUps) {
  return Array.from(
    new Set(
      (Array.isArray(followUps) ? followUps : [])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .filter((value) => !GENERIC_FOLLOW_UPS.has(value.toLowerCase()))
    )
  ).slice(0, 4);
}

function isNearDuplicateSentence(left, right) {
  const normalizedLeft = normalizeText(left);
  const normalizedRight = normalizeText(right);

  if (!normalizedLeft || !normalizedRight) {
    return false;
  }

  if (normalizedLeft === normalizedRight) {
    return true;
  }

  if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) {
    return true;
  }

  const leftTokens = Array.from(new Set(normalizedLeft.split(" ").filter((token) => token.length > 2)));
  const rightTokens = new Set(normalizedRight.split(" ").filter((token) => token.length > 2));
  const overlap = leftTokens.filter((token) => rightTokens.has(token)).length;
  return overlap >= Math.min(leftTokens.length, rightTokens.size, 6);
}

function isLowValueSentence(sentence) {
  const normalized = normalizeText(sentence);

  return (
    normalized.startsWith("see also") ||
    normalized.startsWith("main article") ||
    normalized.startsWith("further information") ||
    normalized.startsWith("for the") ||
    normalized.includes("edit") ||
    normalized.includes("citation needed")
  );
}

function pickBestChunkSentence(chunk, message, entryName) {
  const intent = detectIntent(message);
  const tokens = extractMeaningfulTokens(message);
  const sentences = splitIntoSentences(chunk.text)
    .filter((sentence) => !isLowValueSentence(sentence))
    .filter((sentence) => sentenceMatchesIntent(sentence, intent))
    .map((sentence, sentenceIndex) => ({
      sentence,
      sentenceIndex,
      score: scoreDocumentSentence(sentence, {
        tokens,
        intent,
        entryName,
        heading: chunk.heading,
        chunkIndex: chunk.order || 0
      })
    }))
    .filter((item) => item.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.sentenceIndex - right.sentenceIndex;
    });

  return sentences[0] ? sentences[0].sentence : "";
}

function getLeadingDocumentSentences(document, limit = 4) {
  if (!document || !Array.isArray(document.chunks)) {
    return [];
  }

  const sentences = [];
  const seen = new Set();

  document.chunks.forEach((chunk) => {
    const heading = String(chunk.heading || "").trim().toLowerCase();

    if (GENERIC_FOLLOW_UPS.has(heading) || heading === "etymology" || heading === "etymology and definitions") {
      return;
    }

    splitIntoSentences(chunk.text).forEach((sentence) => {
      const normalizedSentence = normalizeText(sentence);

      if (!normalizedSentence || seen.has(normalizedSentence) || isJunkySummary(sentence)) {
        return;
      }

      seen.add(normalizedSentence);
      sentences.push(sentence);
    });
  });

  return sentences.slice(0, limit);
}

function findOfflineProfile(message, agent) {
  const normalizedMessage = normalizeText(message);

  const candidates = offlineProfiles
    .map((profile) => {
      const score = profile.keywords.reduce((total, keyword) => {
        const hits = countKeywordHits(normalizedMessage, keyword);
        return hits ? total + hits * 25 + keyword.length : total;
      }, 0);

      return {
        profile,
        score: score + (profile.agent === agent.id ? 10 : 0)
      };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score);

  return candidates.length ? candidates[0].profile : null;
}

function findRegionalNote(profile, message) {
  if (!profile.regionalNotes || !profile.regionalNotes.length) {
    return null;
  }

  const normalizedMessage = normalizeText(message);
  return (
    profile.regionalNotes.find((note) =>
      note.keywords.some((keyword) => countKeywordHits(normalizedMessage, keyword))
    ) || null
  );
}

function pickRelevantFacts(entry, message) {
  const tokens = extractMeaningfulTokens(message);
  const scoredFacts = entry.facts.map((fact, index) => {
    const normalizedFact = normalizeText(fact);
    const score = scoreTextForTokens(normalizedFact, tokens);

    return {
      fact,
      score,
      index
    };
  });

  const topFacts = scoredFacts
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.index - right.index;
    })
    .slice(0, 3)
    .sort((left, right) => left.index - right.index)
    .map((item) => item.fact);

  return topFacts.length ? topFacts : entry.facts.slice(0, 3);
}

function buildMatchedKnowledgeResponse(matches, message) {
  const primaryMatch = matches[0];
  const intent = detectIntent(message);
  const document = primaryMatch && primaryMatch.documentPath
    ? getLearnedTopicDocument(primaryMatch.id)
    : null;
  const relevantChunks =
    primaryMatch && primaryMatch.documentPath
      ? getRelevantChunksForTopic(primaryMatch.id, message, 2)
      : [];
  const overview = pickBestOverview(primaryMatch, document);
  const directSentences = findBestDocumentSentences(document, message, primaryMatch.name, 2);
  const lead = intent === "overview" ? overview : directSentences[0] || overview;
  const parts = [lead];
  const normalizedLead = normalizeText(lead);
  const normalizedOverview = normalizeText(overview);

  if (overview && normalizedOverview !== normalizedLead && intent !== "overview") {
    parts.push(`Quick context: ${overview}`);
  }

  const supportingLines = [];

  if (intent === "overview") {
    getLeadingDocumentSentences(document, 4)
      .filter((sentence) => !isNearDuplicateSentence(sentence, lead))
      .slice(0, 2)
      .forEach((sentence) => supportingLines.push(`- ${sentence}`));
  } else {
    directSentences
      .slice(normalizedOverview === normalizedLead ? 0 : 1)
      .filter((sentence) => !isNearDuplicateSentence(sentence, lead))
      .slice(0, 1)
      .forEach((sentence) => supportingLines.push(`- ${sentence}`));
  }

  if (!supportingLines.length && relevantChunks.length) {
    relevantChunks.forEach((chunk) => {
      const sentence = pickBestChunkSentence(chunk, message, primaryMatch.name);
      if (sentence && !isNearDuplicateSentence(sentence, lead)) {
        supportingLines.push(`- ${sentence}`);
      }
    });
  }

  if (!supportingLines.length && intent === "overview") {
    pickRelevantFacts(primaryMatch, message)
      .filter((fact) => !isNearDuplicateSentence(fact, lead))
      .slice(0, 2)
      .forEach((fact) => supportingLines.push(`- ${fact}`));
  }

  if (supportingLines.length) {
    parts.push(supportingLines.slice(0, 2).join("\n"));
  }

  return parts.join("\n\n");
}

function buildProfileResponse(profile, message) {
  const intent = detectIntent(message);
  const regionalNote = findRegionalNote(profile, message);
  const parts = [profile.overview];

  if (intent === "diet" && profile.diet) {
    parts.push(`- Diet: ${profile.diet}`);
  } else if (intent === "habitat" && profile.habitat) {
    parts.push(`- Habitat: ${profile.habitat}`);
  } else if (intent === "behavior" && profile.behavior) {
    parts.push(`- Behavior: ${profile.behavior}`);
  } else if (intent === "adaptations" && profile.traits) {
    parts.push(`- Adaptations and traits: ${profile.traits}`);
  } else if (intent === "conservation" && profile.conservation) {
    parts.push(`- Conservation: ${profile.conservation}`);
  } else if (intent === "importance" && profile.importance) {
    parts.push(`- Why they matter: ${profile.importance}`);
  } else {
    if (profile.traits) {
      parts.push(`- Key traits: ${profile.traits}`);
    }

    if (profile.habitat) {
      parts.push(`- Habitat and lifestyle: ${profile.habitat}`);
    }

    if (profile.behavior) {
      parts.push(`- Behavior: ${profile.behavior}`);
    }
  }

  if (regionalNote) {
    parts.push(`- Regional note: ${regionalNote.text}`);
  }

  if (intent !== "diet" && profile.diet) {
    parts.push(`- Diet: ${profile.diet}`);
  }

  if (intent !== "conservation" && profile.conservation) {
    parts.push(`- Conservation: ${profile.conservation}`);
  }

  if (profile.followUps && profile.followUps.length) {
    parts.push(`Ask next about ${profile.followUps.join(", ")}.`);
  }

  return parts.join("\n\n");
}

function buildGenericResponse(agentProfile, message, health) {
  const subject = extractSubjectPhrase(message);
  const isGeneral = agentProfile && agentProfile.id === "general";
  const opening = isGeneral
    ? subject
      ? `I do not have a saved local note for "${subject}" yet.`
      : "I do not have a saved local note for that topic yet."
    : subject
      ? `I do not have a saved local wildlife note for "${subject}" yet.`
      : "I do not have a saved local wildlife note for that topic yet.";
  const modeLine =
    health && health.available === false
      ? "The local model is offline right now, so this reply is limited to built-in knowledge mode."
      : null;
  const nextStep = isGeneral
    ? "You can ask a more specific question, paste a source URL to teach me, or start Ollama for richer general answers."
    : "Try a more specific animal, habitat, or behavior question, or start Ollama for richer AI answers.";

  return [opening, modeLine, agentProfile.genericGuidance, nextStep]
    .filter(Boolean)
    .join("\n\n");
}

function buildGreetingResponse(health) {
  const modeLine =
    health && health.available === false
      ? "The local model is offline right now, so I am answering in built-in knowledge mode."
      : null;

  return [
    "Hi. You can ask me general questions, and I am especially strong on animals, habitats, species, ecosystems, and wildlife images.",
    modeLine,
    "You can also paste a URL and I will try to learn from it."
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildFallbackResponse({ agent, matches, message, health }) {
  if (matches.length) {
    return buildMatchedKnowledgeResponse(matches, message);
  }

  if (isGreetingMessage(message)) {
    return buildGreetingResponse(health);
  }

  const profile = findOfflineProfile(message, agent);

  if (profile) {
    return buildProfileResponse(profile, message);
  }

  return buildGenericResponse(agent, message, health);
}

module.exports = {
  buildFallbackResponse
};
