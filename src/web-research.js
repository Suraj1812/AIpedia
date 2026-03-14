const { learnTopicFromUrl } = require("./url-learning");
const { removeLearnedTopic } = require("./learned-topic-store");

const DEFAULT_RESEARCH_OPTIONS = {
  searchLimit: 6,
  learnLimit: 3,
  maxImagesPerPage: 6,
  requestTimeoutMs: 12_000
};

const SEARCH_STOP_WORDS = new Set([
  "a",
  "an",
  "about",
  "all",
  "and",
  "anything",
  "are",
  "article",
  "articles",
  "browser",
  "can",
  "data",
  "do",
  "does",
  "explain",
  "find",
  "for",
  "from",
  "get",
  "give",
  "hello",
  "hey",
  "hi",
  "how",
  "i",
  "image",
  "images",
  "info",
  "information",
  "is",
  "learn",
  "lookup",
  "look",
  "me",
  "more",
  "my",
  "of",
  "on",
  "our",
  "page",
  "pages",
  "photo",
  "photos",
  "picture",
  "pictures",
  "please",
  "research",
  "search",
  "show",
  "tell",
  "train",
  "up",
  "url",
  "urls",
  "we",
  "what",
  "when",
  "where",
  "whatever",
  "with",
  "would",
  "who",
  "why",
  "you"
]);

const RESEARCH_TRIGGER_PATTERN =
  /\b(search|look up|lookup|find|browse|research|learn|train|collect data|web)\b/i;
const NON_RESEARCH_QUERIES = new Set([
  "hello",
  "hi",
  "hey",
  "thanks",
  "thank you",
  "bye",
  "goodbye",
  "ok",
  "okay"
]);

const AUTO_RESEARCH_BLOCKED_QUERY_TOKENS = new Set([
  "bye",
  "hello",
  "thanks",
  "thank",
  "porn",
  "pornography",
  "sex",
  "xxx"
]);

const LOW_SIGNAL_AUTO_RESEARCH_HOSTS = [
  "merriam-webster.com",
  "dictionary.com",
  "thesaurus.com",
  "vocabulary.com",
  "legacy.reactjs.org",
  "react.dev",
  "developer.mozilla.org",
  "support.google.com"
];

const BLOCKED_AUTO_RESEARCH_PATTERNS = [
  /\bjailbait\b/i,
  /\bporn(?:ography)?\b/i,
  /\bgoogle images\b/i,
  /\bgetty images\b/i
];

const TRUSTED_KNOWLEDGE_HOSTS = [
  "wikipedia.org",
  "britannica.com",
  "nationalgeographic.com",
  "nationalgeographic.org",
  "smithsonianmag.com",
  "worldwildlife.org"
];

function clamp(value, min, max, fallback) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.floor(numeric)));
}

function createTimeoutSignal(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
    }
  };
}

async function fetchText(url, timeoutMs) {
  const { signal, cleanup } = createTimeoutSignal(timeoutMs);

  try {
    const response = await fetch(url, {
      signal,
      headers: {
        "User-Agent": "AIpedia/1.0"
      }
    });

    if (!response.ok) {
      throw new Error(`Search request failed with status ${response.status}.`);
    }

    return response.text();
  } finally {
    cleanup();
  }
}

async function fetchJson(url, timeoutMs) {
  const text = await fetchText(url, timeoutMs);

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("Search provider returned invalid JSON.");
  }
}

function stripTags(text) {
  return String(text || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shouldAutoResearch(message, hasMatches) {
  const normalized = normalizeText(message);
  const query = normalizeText(deriveSearchQuery(message));
  const queryTokens = buildQueryTokens(query);

  if (
    !normalized ||
    normalized.length < 3 ||
    !query ||
    NON_RESEARCH_QUERIES.has(query) ||
    queryTokens.every((token) => AUTO_RESEARCH_BLOCKED_QUERY_TOKENS.has(token))
  ) {
    return false;
  }

  if (hasMatches) {
    return RESEARCH_TRIGGER_PATTERN.test(message);
  }

  return true;
}

function deriveSearchQuery(message) {
  const cleaned = String(message || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[^\w\s-]/g, " ")
    .toLowerCase();

  const tokens = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => token.length > 1)
    .filter((token) => !SEARCH_STOP_WORDS.has(token));

  if (!tokens.length) {
    return String(message || "").trim();
  }

  return Array.from(new Set(tokens)).slice(0, 8).join(" ");
}

function buildQueryTokens(query) {
  return normalizeText(query)
    .split(" ")
    .filter(Boolean)
    .filter((token) => token.length > 1);
}

function getHostname(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (error) {
    return "";
  }
}

function hostnameMatches(hostname, patterns) {
  return patterns.some((pattern) => hostname === pattern || hostname.endsWith(`.${pattern}`));
}

function isBlockedAutoResearchResult(result) {
  const haystack = `${result && result.title ? result.title : ""} ${result && result.snippet ? result.snippet : ""} ${result && result.url ? result.url : ""}`;
  return BLOCKED_AUTO_RESEARCH_PATTERNS.some((pattern) => pattern.test(haystack));
}

function decodeDuckDuckGoRedirect(url) {
  try {
    const parsed = new URL(url, "https://duckduckgo.com");
    const target = parsed.searchParams.get("uddg");
    return target ? decodeURIComponent(target) : parsed.toString();
  } catch (error) {
    return url;
  }
}

function isUsefulResultUrl(url) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase();
    return ![
      "duckduckgo.com",
      "html.duckduckgo.com",
      "lite.duckduckgo.com",
      "google.com",
      "www.google.com"
    ].includes(hostname);
  } catch (error) {
    return false;
  }
}

function dedupeResults(results) {
  const seen = new Set();

  return results.filter((result) => {
    if (!result || !result.url || !isUsefulResultUrl(result.url) || isBlockedAutoResearchResult(result)) {
      return false;
    }

    const key = result.url.toLowerCase();
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function countTokenHits(text, token) {
  const normalizedText = normalizeText(text);
  const normalizedToken = normalizeText(token);

  if (!normalizedText || !normalizedToken) {
    return 0;
  }

  const match = normalizedText.match(new RegExp(`\\b${normalizedToken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"));
  return match ? match.length : 0;
}

function scoreSearchResultForQuery(result, query) {
  const tokens = buildQueryTokens(query);
  if (!tokens.length) {
    return 0;
  }

  const title = normalizeText(result && result.title);
  const snippet = normalizeText(result && result.snippet);
  const url = normalizeText(result && result.url);
  const hostname = getHostname(result && result.url);
  const fullQuery = normalizeText(tokens.join(" "));

  let score = 0;

  tokens.forEach((token) => {
    score += countTokenHits(title, token) * 18;
    score += countTokenHits(snippet, token) * 8;
    score += countTokenHits(url, token) * 5;
  });

  if (title.includes(fullQuery)) {
    score += 60;
  }

  if (tokens.every((token) => title.includes(token))) {
    score += 28;
  }

  if (tokens.every((token) => `${title} ${snippet} ${url}`.includes(token))) {
    score += 18;
  }

  if (hostnameMatches(hostname, TRUSTED_KNOWLEDGE_HOSTS)) {
    score += 18;
  }

  if (hostnameMatches(hostname, LOW_SIGNAL_AUTO_RESEARCH_HOSTS)) {
    score -= 70;
  }

  return score;
}

function countResultTokenMatches(result, tokens) {
  const title = normalizeText(result && result.title);
  const snippet = normalizeText(result && result.snippet);
  const url = normalizeText(result && result.url);

  return {
    titleOrUrlHits: tokens.reduce((total, token) => {
      return total + countTokenHits(title, token) + countTokenHits(url, token);
    }, 0),
    totalHits: tokens.reduce((total, token) => {
      return total + countTokenHits(title, token) + countTokenHits(snippet, token) + countTokenHits(url, token);
    }, 0)
  };
}

function isPromisingSearchResult(result, query) {
  const tokens = buildQueryTokens(query);
  if (!tokens.length) {
    return false;
  }

  if (isBlockedAutoResearchResult(result)) {
    return false;
  }

  const hostname = getHostname(result && result.url);
  if (hostnameMatches(hostname, LOW_SIGNAL_AUTO_RESEARCH_HOSTS)) {
    return false;
  }

  const tokenMatches = countResultTokenMatches(result, tokens);
  if (!tokenMatches.totalHits) {
    return false;
  }

  if (tokens.length === 1 && !tokenMatches.titleOrUrlHits) {
    return false;
  }

  const score = scoreSearchResultForQuery(result, query);
  const threshold = tokens.length === 1 ? 18 : 30;
  return score >= threshold;
}

function scoreLearnedTopicForQuery(topic, query) {
  const tokens = buildQueryTokens(query);
  if (!topic || !tokens.length) {
    return 0;
  }

  const fields = [
    { value: topic.name, weight: 18 },
    { value: topic.sourceTitle, weight: 10 },
    { value: topic.summary, weight: 8 },
    { value: Array.isArray(topic.keywords) ? topic.keywords.join(" ") : "", weight: 8 },
    { value: Array.isArray(topic.facts) ? topic.facts.join(" ") : "", weight: 5 }
  ];
  const fullQuery = normalizeText(tokens.join(" "));
  let score = 0;

  tokens.forEach((token) => {
    fields.forEach((field) => {
      score += countTokenHits(field.value, token) * field.weight;
    });
  });

  const normalizedName = normalizeText(topic.name);
  if (normalizedName.includes(fullQuery)) {
    score += 80;
  }

  if (tokens.every((token) => normalizeText(`${topic.name} ${topic.summary} ${topic.sourceTitle}`).includes(token))) {
    score += 35;
  }

  return score;
}

function isRelevantLearnedTopic(topic, query, result) {
  const tokens = buildQueryTokens(query);
  if (!tokens.length) {
    return true;
  }

  if (isBlockedAutoResearchResult(result) || isBlockedAutoResearchResult(topic)) {
    return false;
  }

  const hostname = getHostname(result && result.url ? result.url : topic && topic.sourceUrl);
  const score = scoreLearnedTopicForQuery(topic, query);
  const threshold = tokens.length === 1 ? 28 : 46;

  if (hostnameMatches(hostname, LOW_SIGNAL_AUTO_RESEARCH_HOSTS)) {
    return score >= threshold + 30;
  }

  return score >= threshold;
}

function dedupeLearnedSuccesses(successes) {
  const seen = new Set();

  return (Array.isArray(successes) ? successes : []).filter((item) => {
    const topic = item && item.topic ? item.topic : null;
    const key = normalizeText(topic && (topic.id || topic.name));

    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

async function searchWikipedia(query, options) {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&utf8=1&origin=*&srlimit=" +
    encodeURIComponent(String(options.searchLimit)) +
    "&srsearch=" +
    encodeURIComponent(query);
  const data = await fetchJson(url, options.requestTimeoutMs);
  const items = Array.isArray(data && data.query && data.query.search) ? data.query.search : [];

  return items.map((item) => ({
    provider: "wikipedia",
    title: stripTags(item.title),
    snippet: stripTags(item.snippet || ""),
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title || "").replace(/\s+/g, "_"))}`
  }));
}

async function searchDuckDuckGo(query, options) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const html = await fetchText(url, options.requestTimeoutMs);
  const results = [];
  const regex =
    /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|[\s\S]*?<div[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/gi;
  let match = regex.exec(html);

  while (match && results.length < options.searchLimit) {
    const resolvedUrl = decodeDuckDuckGoRedirect(match[1]);
    results.push({
      provider: "duckduckgo",
      title: stripTags(match[2]),
      snippet: stripTags(match[3] || match[4] || ""),
      url: resolvedUrl
    });
    match = regex.exec(html);
  }

  return results;
}

async function searchWeb(query, options = {}) {
  const settings = {
    searchLimit: clamp(options.searchLimit, 1, 10, DEFAULT_RESEARCH_OPTIONS.searchLimit),
    learnLimit: clamp(options.learnLimit, 1, 5, DEFAULT_RESEARCH_OPTIONS.learnLimit),
    maxImagesPerPage: clamp(
      options.maxImagesPerPage,
      0,
      12,
      DEFAULT_RESEARCH_OPTIONS.maxImagesPerPage
    ),
    requestTimeoutMs: clamp(
      options.requestTimeoutMs,
      2_000,
      20_000,
      DEFAULT_RESEARCH_OPTIONS.requestTimeoutMs
    )
  };

  const providerRuns = await Promise.allSettled([
    searchWikipedia(query, settings),
    searchDuckDuckGo(query, settings)
  ]);

  const results = dedupeResults(
    providerRuns.flatMap((run) => (run.status === "fulfilled" ? run.value : []))
  )
    .map((result) => ({
      ...result,
      score: scoreSearchResultForQuery(result, query)
    }))
    .filter((result) => isPromisingSearchResult(result, query))
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.title.localeCompare(right.title);
    });

  return {
    query,
    results: results.slice(0, settings.searchLimit),
    settings,
    providerErrors: providerRuns
      .filter((run) => run.status === "rejected")
      .map((run) => run.reason && run.reason.message)
      .filter(Boolean)
  };
}

async function searchAndLearnFromQuery(message, options = {}) {
  const query = deriveSearchQuery(message);

  if (!query) {
    throw new Error("AIpedia could not derive a useful search query.");
  }

  const search = await searchWeb(query, options);
  const selectedResults = search.results.slice(0, search.settings.learnLimit);
  const successes = [];
  const failures = [];

  for (const result of selectedResults) {
    try {
      const learned = await learnTopicFromUrl(result.url, {
        includeImages: options.includeImages !== false,
        maxImagesPerPage: search.settings.maxImagesPerPage
      });

      if (!isRelevantLearnedTopic(learned.topic, query, result)) {
        removeLearnedTopic(learned.topic.id);
        failures.push({
          ...result,
          error: "Learned page was not relevant enough to keep."
        });
        continue;
      }

      successes.push({
        ...learned,
        result
      });
    } catch (error) {
      failures.push({
        ...result,
        error: error.message || "Unknown import error."
      });
    }
  }

  const uniqueSuccesses = dedupeLearnedSuccesses(successes);

  return {
    query,
    results: search.results,
    searchedCount: search.results.length,
    learnedCount: uniqueSuccesses.length,
    successes: uniqueSuccesses,
    failures,
    providerErrors: search.providerErrors
  };
}

module.exports = {
  deriveSearchQuery,
  searchAndLearnFromQuery,
  searchWeb,
  shouldAutoResearch
};
