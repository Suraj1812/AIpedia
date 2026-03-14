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

const URL_PATTERN = /(?:https?:\/\/[^\s]+|data:text\/html[^\s]+)/gi;
const IMAGE_REQUEST_PATTERN = /\b(image|images|photo|photos|picture|pictures|pic|pics)\b/i;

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
      "help"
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
      "wikibooks"
    ].some((part) => normalizedUrl.includes(part))
  ) {
    return false;
  }

  return true;
}

function buildImagePayloadFromMatches(matches, limit = 3) {
  for (const match of Array.isArray(matches) ? matches : []) {
    if (!match || !match.id || !match.documentPath) {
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

  const routing = routeMessage(message);
  const imageRequest = isImageRequest(message);
  const imageSelection = imageRequest
    ? buildImagePayloadFromMatches(routing.matches, 3)
    : { match: routing.matches[0] || null, images: [] };
  const primaryMatch = imageSelection.match;
  const images = imageSelection.images;
  let replyText;
  let mode = "fallback";
  let health = getCachedHealthSnapshot();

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
      mode = "ollama";
    } catch (error) {
      health = await checkOllamaHealth();
      replyText = buildFallbackResponse({
        agent: routing.agent,
        matches: routing.matches,
        message,
        health
      });
      mode = "fallback";
    }
  } else {
    replyText = buildFallbackResponse({
      agent: routing.agent,
      matches: routing.matches,
      message,
      health
    });
  }

  if (imageRequest) {
    replyText = buildImageReply({
      match: primaryMatch,
      images
    });
  }

  return {
    reply: replyText,
    agent: routing.agent,
    topics: routing.matches.map((entry) => entry.name),
    images,
    mode,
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
    app: "Wildpedia AI",
    serverTime: new Date().toISOString(),
    ollama: latest,
    learnedTopics: getLearnedTopicCount(),
    corpus: getCorpusStats()
  };
}

function listLearnedTopics() {
  return getLearnedTopics().map((topic) => ({
    id: topic.id,
    name: topic.name,
    agent: topic.agent,
    sourceUrl: topic.sourceUrl,
    sourceTitle: topic.sourceTitle,
    learnedAt: topic.learnedAt,
    chunkCount: topic.chunkCount || 0,
    imageCount: topic.imageCount || 0,
    relatedUrlCount: topic.relatedUrlCount || 0,
    hasFullDocument: Boolean(topic.hasFullDocument)
  }));
}

module.exports = {
  importCorpusFromUrl,
  learnTopicFromUrl,
  listLearnedTopics,
  routeWildpediaMessage,
  getHealthSnapshot
};
