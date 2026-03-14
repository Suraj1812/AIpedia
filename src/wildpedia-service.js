const { routeMessage } = require("./agent-router");
const { buildFallbackResponse } = require("./fallback-response");
const {
  getCorpusStats,
  getTopicImageSummaries,
  getLearnedTopics,
  getLearnedTopicCount
} = require("./learned-topic-store");
const { importCorpusFromUrl, learnTopicFromUrl } = require("./url-learning");
const {
  checkOllamaHealth,
  getCachedHealthSnapshot,
  generateWithOllama
} = require("./ollama-client");
const {
  deriveSearchQuery,
  searchAndLearnFromQuery,
  shouldAutoResearch
} = require("./web-research");
const { scoreFuzzyTermMatch } = require("./text-match");

const URL_PATTERN = /(?:https?:\/\/[^\s]+|data:text\/html[^\s]+)/gi;
const IMAGE_REQUEST_PATTERN = /\b(image|images|photo|photos|picture|pictures|pic|pics)\b/i;
const TOPIC_SORT_KEYS = new Set(["recent", "name", "chunks", "images", "links", "relevance"]);
const TOPIC_DIRECTION_KEYS = new Set(["asc", "desc"]);
const AGENT_LABELS = {
  general: "General Agent",
  animal: "Animal Agent",
  insect: "Insect Agent",
  fish: "Fish Agent",
  wildlife: "Wildlife Agent"
};

const TOPIC_QUERY_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "about",
  "can",
  "describe",
  "do",
  "does",
  "explain",
  "for",
  "give",
  "hello",
  "hey",
  "hi",
  "how",
  "i",
  "info",
  "information",
  "is",
  "it",
  "me",
  "of",
  "on",
  "please",
  "tell",
  "thanks",
  "thank",
  "the",
  "this",
  "to",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with",
  "you",
  "your"
]);

function isImageRequest(message) {
  return IMAGE_REQUEST_PATTERN.test(String(message || ""));
}

function isUsefulStoredImage(image) {
  const normalizedAlt = String(image && image.alt ? image.alt : "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const normalizedUrl = String(image && image.sourceUrl ? image.sourceUrl : "").toLowerCase();

  if (
    [
      "page semi protected",
      "this is a good article",
      "good article",
      "icon",
      "logo",
      "edit",
      "help",
      "displaystyle",
      "equation",
      "formula"
    ].some((phrase) => normalizedAlt.includes(phrase))
  ) {
    return false;
  }

  if ((image && image.width && image.width < 100) || (image && image.height && image.height < 100)) {
    return false;
  }

  if (
    [
      "symbol_support_vote",
      "semi-protection",
      "wiki.png",
      "commons-logo",
      "wiktionary",
      "wikibooks",
      "/media/math/render/",
      "math/render/svg",
      "texvc"
    ].some((part) => normalizedUrl.includes(part))
  ) {
    return false;
  }

  return true;
}

function buildImagePayloadFromMatches(matches, limit = 3) {
  for (const match of Array.isArray(matches) ? matches : []) {
    if (!match || !match.id) {
      continue;
    }

    const images = getTopicImageSummaries(match.id, Math.max(limit * 3, limit))
      .filter(isUsefulStoredImage)
      .slice(0, limit)
      .map((image) => ({
        id: image.id,
        topicId: match.id,
        topicName: match.name,
        alt: image.alt || `${match.name} image`,
        sourceUrl: image.sourceUrl,
        src: `/api/topics/${encodeURIComponent(match.id)}/images/${encodeURIComponent(image.id)}`
      }));

    if (images.length) {
      return {
        match,
        images
      };
    }
  }

  return {
    match: matches && matches[0] ? matches[0] : null,
    images: []
  };
}

function buildImageReply({ match, images }) {
  if (!match) {
    return "I could not find a matching topic with stored images yet.";
  }

  if (!images.length) {
    return `I found ${match.name}, but there are no stored images for this topic yet. Re-import the source page with image storage enabled to add images.`;
  }

  return `Here ${images.length === 1 ? "is" : "are"} ${images.length} stored ${images.length === 1 ? "image" : "images"} for ${match.name}.`;
}

function dedupeEntries(entries) {
  const seen = new Set();

  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    const key = normalizeTopicText(entry && (entry.id || entry.name));

    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function buildImagePayloadForMessage(message, matches, limit = 3) {
  const searchQuery = deriveSearchQuery(message);
  const searchedTopics = searchQuery
    ? queryLearnedTopics({
        query: searchQuery,
        sort: "relevance",
        limit: 8
      }).topics.filter((topic) => topic.imageCount > 0)
    : [];

  return buildImagePayloadFromMatches(dedupeEntries([...(matches || []), ...searchedTopics]), limit);
}

function hasStrongLocalMatch(message, matches) {
  if (!Array.isArray(matches) || !matches.length) {
    return false;
  }

  const tokens = normalizeTopicText(deriveSearchQuery(message))
    .split(" ")
    .filter(Boolean)
    .filter((token) => token.length > 1);

  if (!tokens.length) {
    return false;
  }

  const primary = matches[0];
  const haystack = normalizeTopicText(
    [
      primary.name || "",
      primary.summary || "",
      ...(Array.isArray(primary.keywords) ? primary.keywords : []),
      ...(Array.isArray(primary.facts) ? primary.facts : [])
    ].join(" ")
  );
  const normalizedName = normalizeTopicText(primary.name || "");
  const hitCount = tokens.filter((token) => haystack.includes(token)).length;
  const fuzzyMatch = scoreFuzzyTermMatch(tokens, [primary.name, ...(primary.keywords || [])], {
    tokenThreshold: 0.9,
    phraseThreshold: 0.88,
    allowLoosePhrase: tokens.length >= 2
  });

  if (normalizedName && normalizedName.includes(tokens.join(" "))) {
    return true;
  }

  if (tokens.length === 1) {
    return hitCount >= 1 || fuzzyMatch.strongestTokenSimilarity >= 0.9 || fuzzyMatch.phraseSimilarity >= 0.9;
  }

  return (
    hitCount >= Math.min(2, tokens.length) ||
    fuzzyMatch.phraseSimilarity >= 0.89 ||
    fuzzyMatch.fuzzyHits + fuzzyMatch.exactHits >= Math.min(2, tokens.length)
  );
}

function buildResearchStatusLine(research) {
  if (!research) {
    return "";
  }

  if (research.learnedCount > 0) {
    const names = research.successes.map((item) => item.topic.name);
    return research.learnedCount === 1
      ? `AIpedia searched the web for "${research.query}" and learned ${names[0]}.`
      : `AIpedia searched the web for "${research.query}" and learned ${research.learnedCount} topics: ${names.join(", ")}.`;
  }

  if (research.failures.length || research.providerErrors.length) {
    return `AIpedia searched the web for "${research.query}", but could not learn a reliable page this time.`;
  }

  return "";
}

function prependResearchStatus(replyText, research) {
  const statusLine = buildResearchStatusLine(research);
  return statusLine ? `${statusLine}\n\n${replyText}` : replyText;
}

function shouldTriggerResearch({ message, routing, imageSelection, imageRequest }) {
  const strongLocalMatch = hasStrongLocalMatch(message, routing.matches);

  if (!strongLocalMatch) {
    return shouldAutoResearch(message, false);
  }

  if (imageRequest && !imageSelection.images.length) {
    return true;
  }

  return shouldAutoResearch(message, true);
}

async function maybeResearchMessage({ message, routing, imageSelection, imageRequest }) {
  if (!shouldTriggerResearch({ message, routing, imageSelection, imageRequest })) {
    return null;
  }

  const research = await searchAndLearnFromQuery(message, {
    includeImages: true,
    maxImagesPerPage: imageRequest ? 8 : 6
  });

  if (!research.learnedCount) {
    return {
      research,
      routing,
      imageSelection
    };
  }

  const rerouted = routeMessage(message);
  const refreshedImageSelection = imageRequest
    ? buildImagePayloadForMessage(message, rerouted.matches, 4)
    : { match: rerouted.matches[0] || null, images: [] };

  return {
    research,
    routing: rerouted,
    imageSelection: refreshedImageSelection
  };
}

function extractUrlsFromText(text) {
  const matches = String(text || "").match(URL_PATTERN) || [];

  return Array.from(
    new Set(
      matches
        .map((match) => match.replace(/["')\],.;!?]+$/g, ""))
        .filter(Boolean)
    )
  ).slice(0, 3);
}

function buildLearnReply(successes, failures) {
  const lines = [];

  if (successes.length === 1) {
    lines.push(`Learned ${successes[0].topic.name} from your URL.`);
  } else if (successes.length > 1) {
    lines.push(`Learned ${successes.length} topics from your URLs: ${successes.map((item) => item.topic.name).join(", ")}.`);
  }

  if (successes.length) {
    lines.push("You can ask about the new topic right away.");
  }

  if (failures.length) {
    lines.push(
      failures
        .map((failure) => `Could not learn ${failure.url}: ${failure.error}`)
        .join("\n")
    );
  }

  if (!lines.length) {
    return "I could not learn from that URL.";
  }

  return lines.join("\n\n");
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function normalizeTopicText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTopicQueryTokens(query) {
  return normalizeTopicText(query)
    .split(" ")
    .filter(Boolean)
    .filter((token) => token.length > 1)
    .filter((token) => !TOPIC_QUERY_STOP_WORDS.has(token));
}

function escapeForRegex(text) {
  return String(text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countTokenHits(text, token) {
  const normalizedText = normalizeTopicText(text);
  const normalizedToken = normalizeTopicText(token);

  if (!normalizedText || !normalizedToken) {
    return 0;
  }

  const matches = normalizedText.match(new RegExp(`\\b${escapeForRegex(normalizedToken)}\\b`, "g"));
  return matches ? matches.length : 0;
}

function summarizeLearnedTopic(topic) {
  return {
    id: topic.id,
    name: topic.name,
    agent: topic.agent,
    agentLabel: AGENT_LABELS[topic.agent] || "Knowledge Agent",
    summary: topic.summary,
    keywords: Array.isArray(topic.keywords) ? topic.keywords.slice(0, 6) : [],
    sourceUrl: topic.sourceUrl,
    sourceTitle: topic.sourceTitle,
    learnedAt: topic.learnedAt,
    chunkCount: topic.chunkCount || 0,
    imageCount: topic.imageCount || 0,
    relatedUrlCount: topic.relatedUrlCount || 0,
    hasFullDocument: Boolean(topic.hasFullDocument)
  };
}

function scoreTopicForQuery(topic, tokens) {
  if (!tokens.length) {
    return 0;
  }

  const fields = [
    { text: topic.name, weight: 14 },
    { text: topic.sourceTitle, weight: 6 },
    { text: Array.isArray(topic.keywords) ? topic.keywords.join(" ") : "", weight: 8 },
    { text: topic.summary, weight: 5 },
    { text: topic.searchText, weight: 3 }
  ];

  let score = 0;
  tokens.forEach((token) => {
    fields.forEach((field) => {
      score += countTokenHits(field.text, token) * field.weight;
    });
  });

  const normalizedName = normalizeTopicText(topic.name);
  const normalizedQuery = normalizeTopicText(tokens.join(" "));
  if (normalizedName && normalizedQuery && normalizedName.includes(normalizedQuery)) {
    score += 140;
  }

  if (tokens.every((token) => normalizeTopicText(topic.searchText || topic.summary || topic.name).includes(token))) {
    score += 60;
  }

  return score;
}

function buildAgentFacets(topics) {
  const counts = topics.reduce((accumulator, topic) => {
    const agentId = topic.agent || "wildlife";
    accumulator[agentId] = (accumulator[agentId] || 0) + 1;
    return accumulator;
  }, {});

  return [
    {
      id: "all",
      label: "All Agents",
      count: topics.length
    },
    ...Object.keys(AGENT_LABELS).map((agentId) => ({
      id: agentId,
      label: AGENT_LABELS[agentId],
      count: counts[agentId] || 0
    }))
  ];
}

function sortTopicResults(items, sort, direction) {
  const multiplier = direction === "asc" ? 1 : -1;

  return [...items].sort((left, right) => {
    switch (sort) {
      case "name":
        return multiplier * left.topic.name.localeCompare(right.topic.name);
      case "chunks":
        return multiplier * ((left.topic.chunkCount || 0) - (right.topic.chunkCount || 0));
      case "images":
        return multiplier * ((left.topic.imageCount || 0) - (right.topic.imageCount || 0));
      case "links":
        return multiplier * ((left.topic.relatedUrlCount || 0) - (right.topic.relatedUrlCount || 0));
      case "relevance":
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        return left.topic.name.localeCompare(right.topic.name);
      case "recent":
      default: {
        const leftTime = new Date(left.topic.learnedAt || 0).getTime();
        const rightTime = new Date(right.topic.learnedAt || 0).getTime();

        if (leftTime !== rightTime) {
          return multiplier * (leftTime - rightTime);
        }

        return left.topic.name.localeCompare(right.topic.name);
      }
    }
  });
}

function queryLearnedTopics(options = {}) {
  const query = typeof options.query === "string" ? options.query.trim() : "";
  const agent = typeof options.agent === "string" && options.agent.trim() ? options.agent.trim() : "all";
  const requestedSort = typeof options.sort === "string" ? options.sort.trim() : "";
  const requestedDirection = typeof options.direction === "string" ? options.direction.trim() : "";
  const sort = TOPIC_SORT_KEYS.has(requestedSort)
    ? requestedSort === "relevance" && !query
      ? "recent"
      : requestedSort
    : query
      ? "relevance"
      : "recent";
  const direction =
    TOPIC_DIRECTION_KEYS.has(requestedDirection) ? requestedDirection : sort === "name" ? "asc" : "desc";
  const limit = clamp(Number(options.limit) || 18, 1, 60);
  const offset = Math.max(0, Number(options.offset) || 0);
  const tokens = extractTopicQueryTokens(query);
  const topics = getLearnedTopics();
  const withScores = topics.map((topic) => ({
    topic,
    score: scoreTopicForQuery(topic, tokens)
  }));
  const searched = tokens.length
    ? withScores.filter(({ topic, score }) => {
        if (score > 0) {
          return true;
        }

        const haystack = normalizeTopicText(
          [topic.name, topic.summary, topic.sourceTitle, topic.searchText].filter(Boolean).join(" ")
        );
        return haystack.includes(normalizeTopicText(query));
      })
    : withScores;
  const facets = buildAgentFacets(searched.map((item) => item.topic));
  const filtered = agent === "all" ? searched : searched.filter(({ topic }) => topic.agent === agent);
  const sorted = sortTopicResults(filtered, sort, direction);
  const paginated = sorted.slice(offset, offset + limit);

  return {
    topics: paginated.map(({ topic }) => summarizeLearnedTopic(topic)),
    total: filtered.length,
    count: paginated.length,
    offset,
    limit,
    hasMore: offset + paginated.length < filtered.length,
    filters: {
      query,
      agent,
      sort,
      direction
    },
    facets: {
      agents: facets
    }
  };
}

async function handleUrlLearningMessage(message) {
  const urls = extractUrlsFromText(message);

  if (!urls.length) {
    return null;
  }

  const successes = [];
  const failures = [];

  for (const url of urls) {
    try {
      const result = await learnTopicFromUrl(url);
      successes.push(result);
    } catch (error) {
      failures.push({
        url,
        error: error.message || "Unknown error"
      });
    }
  }

  let health = getCachedHealthSnapshot();
  if (!health.checkedAt) {
    health = await checkOllamaHealth();
  }

  return {
    reply: buildLearnReply(successes, failures),
    agent: {
      id: "learning",
      label: "Learning Pipeline"
    },
    topics: successes.map((item) => item.topic.name),
    mode: "learn",
    health: {
      ...health,
      learnedTopics: getLearnedTopicCount(),
      corpus: getCorpusStats()
    }
  };
}

async function routeWildpediaMessage({ message, history }) {
  const learningResult = await handleUrlLearningMessage(message);

  if (learningResult) {
    return learningResult;
  }

  let routing = routeMessage(message);
  const imageRequest = isImageRequest(message);
  let imageSelection = imageRequest
    ? buildImagePayloadForMessage(message, routing.matches, 4)
    : { match: routing.matches[0] || null, images: [] };
  let researchResult = null;
  let replyText;
  let mode = "fallback";
  let health = getCachedHealthSnapshot();

  try {
    const researched = await maybeResearchMessage({
      message,
      routing,
      imageSelection,
      imageRequest
    });

    if (researched) {
      researchResult = researched.research;
      routing = researched.routing;
      imageSelection = researched.imageSelection;
    }
  } catch (error) {
    researchResult = {
      query: deriveSearchQuery(message),
      searchedCount: 0,
      learnedCount: 0,
      successes: [],
      failures: [],
      providerErrors: [error.message || "Web research failed."]
    };
  }

  const primaryMatch = imageSelection.match;
  const images = imageSelection.images;

  if (!health.checkedAt) {
    health = await checkOllamaHealth();
  }

  if (health.available) {
    try {
      replyText = await generateWithOllama({
        message,
        history,
        agent: routing.agent,
        matches: routing.matches
      });
      mode = researchResult && researchResult.learnedCount > 0 ? "research" : "ollama";
    } catch (error) {
      health = await checkOllamaHealth();
      replyText = buildFallbackResponse({
        agent: routing.agent,
        matches: routing.matches,
        message,
        health
      });
      mode = researchResult && researchResult.learnedCount > 0 ? "research" : "fallback";
    }
  } else {
    replyText = buildFallbackResponse({
      agent: routing.agent,
      matches: routing.matches,
      message,
      health
    });
    mode = researchResult && researchResult.learnedCount > 0 ? "research" : "fallback";
  }

  if (imageRequest) {
    replyText = buildImageReply({
      match: primaryMatch,
      images
    });
    if (researchResult && researchResult.learnedCount > 0) {
      replyText = prependResearchStatus(replyText, researchResult);
    }
  } else if (researchResult) {
    replyText = prependResearchStatus(replyText, researchResult);
  }

  return {
    reply: replyText,
    agent: routing.agent,
    topics: routing.matches.map((entry) => entry.name),
    images,
    mode,
    research: researchResult
      ? {
          query: researchResult.query,
          searchedCount: researchResult.searchedCount,
          learnedCount: researchResult.learnedCount,
          sourceUrls: researchResult.successes.map((item) => item.result.url),
          providerErrors: researchResult.providerErrors
        }
      : null,
    health: {
      ...health,
      learnedTopics: getLearnedTopicCount(),
      corpus: getCorpusStats()
    }
  };
}

async function getHealthSnapshot() {
  const latest = await checkOllamaHealth();

  return {
    app: "AIpedia",
    serverTime: new Date().toISOString(),
    ollama: latest,
    learnedTopics: getLearnedTopicCount(),
    corpus: getCorpusStats()
  };
}

function listLearnedTopics() {
  return getLearnedTopics().map(summarizeLearnedTopic);
}

module.exports = {
  importCorpusFromUrl,
  learnTopicFromUrl,
  listLearnedTopics,
  queryLearnedTopics,
  routeWildpediaMessage,
  getHealthSnapshot
};
