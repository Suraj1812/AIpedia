const fs = require("fs");
const path = require("path");
const { wildlifeKnowledge } = require("./knowledge-base");

const LEARNED_TOPICS_FILE =
  process.env.AIPEDIA_LEARNED_TOPICS_FILE ||
  process.env.WILDPEDIA_LEARNED_TOPICS_FILE ||
  path.join(__dirname, "..", "data", "learned-topics.json");
const DATA_ROOT = path.dirname(LEARNED_TOPICS_FILE);
const DOCUMENTS_DIR = path.join(DATA_ROOT, "topic-documents");
const IMAGE_ASSETS_DIR = path.join(DATA_ROOT, "topic-image-assets");
const MAX_HYDRATED_IMAGE_BYTES = 6 * 1024 * 1024;

const GENERIC_FOLLOW_UPS = new Set([
  "contents",
  "overview",
  "key facts",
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

const KEYWORD_STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "about",
  "their",
  "they",
  "have",
  "has",
  "are",
  "was",
  "were",
  "can",
  "may",
  "also",
  "than",
  "such",
  "while",
  "who",
  "why",
  "how",
  "where",
  "which",
  "what",
  "when",
  "is",
  "do",
  "does",
  "did",
  "often",
  "there",
  "used",
  "known",
  "your",
  "you",
  "over",
  "under",
  "through",
  "many",
  "some",
  "most",
  "more",
  "less",
  "between",
  "other",
  "each"
]);

const AGENT_HINTS = {
  general: [
    "universe",
    "cosmology",
    "galaxy",
    "planet",
    "physics",
    "history",
    "government",
    "election",
    "politician",
    "prime minister",
    "cartoon",
    "character",
    "disney",
    "public domain"
  ],
  animal: [
    "animal",
    "mammal",
    "mammals",
    "bird",
    "birds",
    "reptile",
    "reptiles",
    "dog",
    "dogs",
    "cat",
    "cats",
    "mouse",
    "whale",
    "whales",
    "dolphin",
    "dolphins",
    "porpoise",
    "porpoises",
    "cetacean",
    "cetaceans"
  ],
  insect: ["insect", "insects", "arthropod", "arthropods", "bee", "bees", "ant", "ants"],
  fish: ["fish", "fishes", "shark", "sharks", "salmon", "octopus", "octopi", "marine"],
  wildlife: ["ecosystem", "ecosystems", "habitat", "habitats", "species", "biodiversity", "conservation"]
};

let cacheLoaded = false;
let learnedTopics = [];
let lastLoadedMtimeMs = 0;
let repairInProgress = false;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function cleanReadableText(value) {
  return String(value || "")
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, " ")
    .replace(/\[\s*edit\s*\]/gi, " ")
    .replace(/\[\s*note\s+\d+\s*\]/gi, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function ensureLeadingCapital(value) {
  return String(value || "").replace(/^[a-z]/, (character) => character.toUpperCase());
}

function normalizeSearchText(value) {
  return cleanReadableText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function ensureStoreDirectories() {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.mkdirSync(DOCUMENTS_DIR, { recursive: true });
  fs.mkdirSync(IMAGE_ASSETS_DIR, { recursive: true });
}

function normalizeList(items, { lowerCase = false } = {}) {
  if (!Array.isArray(items)) {
    return [];
  }

  return Array.from(
    new Set(
      items
        .map((item) => normalizeText(item))
        .filter(Boolean)
        .map((item) => (lowerCase ? item.toLowerCase() : item))
    )
  );
}

function normalizeSection(section, index) {
  return {
    id: normalizeText(section.id) || `section-${index + 1}`,
    heading: normalizeText(section.heading) || `Section ${index + 1}`,
    level: Number.isFinite(section.level) ? Math.max(1, Math.min(6, Number(section.level))) : 2,
    paragraphs: normalizeList(section.paragraphs).map(cleanReadableText).filter(Boolean)
  };
}

function normalizeChunk(chunk, index) {
  return {
    id: normalizeText(chunk.id) || `chunk-${index + 1}`,
    heading: normalizeText(chunk.heading),
    text: cleanReadableText(chunk.text),
    order: Number.isFinite(chunk.order) ? Number(chunk.order) : index
  };
}

function normalizeImage(image, index) {
  return {
    id: slugify(image.id || image.alt || `image-${index + 1}`) || `image-${index + 1}`,
    sourceUrl: normalizeText(image.sourceUrl),
    alt: cleanReadableText(image.alt),
    mimeType: normalizeText(image.mimeType) || "image/jpeg",
    byteLength: Number.isFinite(image.byteLength) ? Number(image.byteLength) : 0,
    width: Number.isFinite(image.width) ? Number(image.width) : null,
    height: Number.isFinite(image.height) ? Number(image.height) : null,
    dataUriPath: normalizeText(image.dataUriPath),
    dataUri: normalizeText(image.dataUri)
  };
}

function normalizeLearnedTopic(topic) {
  return {
    id: normalizeText(topic.id),
    name: normalizeText(topic.name),
    agent: normalizeText(topic.agent || "wildlife"),
    keywords: normalizeList(topic.keywords, { lowerCase: true }),
    summary: cleanReadableText(topic.summary),
    facts: normalizeList(topic.facts).map(cleanReadableText).filter(Boolean).slice(0, 8),
    followUps: normalizeList(topic.followUps).map(cleanReadableText).filter(Boolean).slice(0, 8),
    sourceUrl: normalizeText(topic.sourceUrl),
    sourceTitle: normalizeText(topic.sourceTitle),
    learnedAt: normalizeText(topic.learnedAt || new Date().toISOString()),
    searchText: cleanReadableText(topic.searchText),
    documentPath: normalizeText(topic.documentPath),
    chunkCount: Number.isFinite(topic.chunkCount) ? Number(topic.chunkCount) : 0,
    imageCount: Number.isFinite(topic.imageCount) ? Number(topic.imageCount) : 0,
    relatedUrlCount: Number.isFinite(topic.relatedUrlCount) ? Number(topic.relatedUrlCount) : 0,
    hasFullDocument: Boolean(topic.hasFullDocument),
    crawlDepth: Number.isFinite(topic.crawlDepth) ? Number(topic.crawlDepth) : 0,
    crawlParentUrl: normalizeText(topic.crawlParentUrl)
  };
}

function normalizeTopicDocument(document) {
  const id = normalizeText(document.id) || slugify(document.name || document.sourceTitle || document.sourceUrl);

  return {
    id,
    name: normalizeText(document.name),
    agent: normalizeText(document.agent || "wildlife"),
    keywords: normalizeList(document.keywords, { lowerCase: true }),
    summary: cleanReadableText(document.summary),
    facts: normalizeList(document.facts).map(cleanReadableText).filter(Boolean).slice(0, 12),
    followUps: normalizeList(document.followUps).map(cleanReadableText).filter(Boolean).slice(0, 12),
    sourceUrl: normalizeText(document.sourceUrl),
    sourceTitle: normalizeText(document.sourceTitle),
    learnedAt: normalizeText(document.learnedAt || new Date().toISOString()),
    fullText: cleanReadableText(document.fullText),
    sections: Array.isArray(document.sections)
      ? document.sections.map(normalizeSection).filter((section) => section.paragraphs.length)
      : [],
    chunks: Array.isArray(document.chunks)
      ? document.chunks.map(normalizeChunk).filter((chunk) => chunk.text)
      : [],
    relatedUrls: normalizeList(document.relatedUrls).slice(0, 200),
    images: Array.isArray(document.images)
      ? document.images.map(normalizeImage).filter((image) => image.sourceUrl || image.dataUri || image.dataUriPath)
      : [],
    crawlDepth: Number.isFinite(document.crawlDepth) ? Number(document.crawlDepth) : 0,
    crawlParentUrl: normalizeText(document.crawlParentUrl)
  };
}

function resolveDocumentPath(topicId) {
  return path.join(DOCUMENTS_DIR, `${topicId}.json`);
}

function resolveImageAssetPath(topicId, imageId) {
  return path.join(IMAGE_ASSETS_DIR, `${topicId}--${imageId}.txt`);
}

function splitIntoSentences(text) {
  return cleanReadableText(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9("'])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 30);
}

function isGenericFollowUp(value) {
  return GENERIC_FOLLOW_UPS.has(normalizeSearchText(value));
}

function isLowValueSentence(sentence) {
  const normalized = normalizeSearchText(sentence);

  return (
    !normalized ||
    normalized.startsWith("see also") ||
    normalized.startsWith("main article") ||
    normalized.startsWith("further information") ||
    normalized.includes("citation needed") ||
    /\b(and|or|the|a|an|are|is|was|were)\.$/i.test(cleanReadableText(sentence)) ||
    normalized.includes("edit")
  );
}

function isNearDuplicate(left, right) {
  const normalizedLeft = normalizeSearchText(left);
  const normalizedRight = normalizeSearchText(right);

  if (!normalizedLeft || !normalizedRight) {
    return false;
  }

  return (
    normalizedLeft === normalizedRight ||
    normalizedLeft.includes(normalizedRight) ||
    normalizedRight.includes(normalizedLeft)
  );
}

function isDirtySummary(summary) {
  const normalized = normalizeSearchText(summary);
  const leadingWindow = normalized.split(" ").slice(0, 24).join(" ");

  if (!normalized) {
    return true;
  }

  if (isLowValueSentence(summary) || isGenericFollowUp(summary)) {
    return true;
  }

  if (/\btraits height\b/.test(normalized) && /\bweight\b/.test(normalized)) {
    return true;
  }

  if (
    /\b(height|weight|coat|colour|color|population|years active|born|died|standards)\b/.test(leadingWindow) &&
    /\d/.test(leadingWindow)
  ) {
    return true;
  }

  if (/\b(is|are|was|were)\.$/.test(normalized)) {
    return true;
  }

  if (!/[.!?]$/.test(cleanReadableText(summary)) && normalized.split(" ").length > 18) {
    return true;
  }

  return false;
}

function isUsefulStoredImage(image) {
  const normalizedAlt = normalizeSearchText(image && image.alt);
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

  if (!image.width && !image.height && /\.(svg|gif)(?:$|\?)/i.test(normalizedUrl)) {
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
      "texvc",
      "/images/svg/",
      "sidebar-nav-item-icon",
      "show-more-arrow",
      "dots.svg"
    ].some((part) => normalizedUrl.includes(part))
  ) {
    return false;
  }

  return Boolean(image && (image.sourceUrl || image.dataUri || image.dataUriPath));
}

function inferAgentFromDocument(document, fallbackAgent) {
  const haystack = normalizeSearchText(
    [
      document.name,
      document.summary,
      ...(document.facts || []),
      ...(document.keywords || [])
    ].join(" ")
  );

  const scores = Object.keys(AGENT_HINTS).reduce((accumulator, agentId) => {
    accumulator[agentId] = 0;
    return accumulator;
  }, {});

  Object.entries(AGENT_HINTS).forEach(([agentId, keywords]) => {
    keywords.forEach((keyword) => {
      scores[agentId] += countWholeWordHits(haystack, keyword) * (keyword.length + 4);
    });
  });

  const top = Object.entries(scores).sort((left, right) => right[1] - left[1])[0];

  if (top && top[1] > 0) {
    return top[0];
  }

  if (fallbackAgent === "general") {
    return "general";
  }

  return "general";
}

function pickDocumentLeadSentence(document, fallbackSummary) {
  const preferredHeadings = new Set([
    "",
    "overview",
    normalizeSearchText(document.name)
  ]);

  const orderedChunks = [
    ...(document.chunks || []).filter((chunk) => preferredHeadings.has(normalizeSearchText(chunk.heading))),
    ...(document.chunks || []).filter((chunk) => !preferredHeadings.has(normalizeSearchText(chunk.heading)))
  ];

  const namePattern = normalizeText(document.name)
    ? new RegExp(`(?:(?:a|an|the)\\s+)?${escapeForRegex(normalizeText(document.name))}[^.?!]{0,260}\\b(is|are|was|were)\\b[^.?!]*[.?!]`, "i")
    : null;

  for (const chunk of orderedChunks) {
    if (!namePattern) {
      break;
    }

    const match = cleanReadableText(chunk.text).match(namePattern);
    if (match && !isLowValueSentence(match[0])) {
      return cleanReadableText(match[0]);
    }
  }

  for (const chunk of orderedChunks) {
    const heading = normalizeSearchText(chunk.heading);
    if (isGenericFollowUp(heading)) {
      continue;
    }

    const sentence = splitIntoSentences(chunk.text).find((item) => !isLowValueSentence(item));
    if (sentence) {
      return cleanReadableText(sentence);
    }
  }

  return cleanReadableText(fallbackSummary);
}

function deriveFactsFromDocument(document, summary) {
  const facts = [];

  for (const chunk of document.chunks || []) {
    if (isGenericFollowUp(chunk.heading)) {
      continue;
    }

    for (const sentence of splitIntoSentences(chunk.text)) {
      if (isLowValueSentence(sentence) || isNearDuplicate(sentence, summary)) {
        continue;
      }

      if (!facts.some((fact) => isNearDuplicate(fact, sentence))) {
        facts.push(cleanReadableText(sentence));
      }

      if (facts.length >= 8) {
        return facts;
      }
    }
  }

  return facts;
}

function deriveFollowUpsFromDocument(document) {
  return Array.from(
    new Set(
      [...(document.sections || []), ...(document.chunks || [])]
        .map((item) => cleanReadableText(item.heading))
        .filter(Boolean)
        .filter((heading) => !isGenericFollowUp(heading))
        .filter((heading) => normalizeSearchText(heading) !== normalizeSearchText(document.name))
    )
  ).slice(0, 8);
}

function buildKeywordsFromDocument(document) {
  const keywords = new Set();

  function addPhrase(value) {
    const normalized = normalizeSearchText(value);
    if (!normalized || isGenericFollowUp(normalized)) {
      return;
    }

    const words = normalized.split(" ").filter(Boolean);
    if (words.length <= 8 && normalized.length <= 80) {
      keywords.add(normalized);
    }

    words.forEach((word) => {
      if (word.length > 2 && !KEYWORD_STOP_WORDS.has(word) && !isGenericFollowUp(word)) {
        keywords.add(word);
      }
    });
  }

  addPhrase(document.name);
  addPhrase(document.sourceTitle);
  (document.sections || []).slice(0, 6).forEach((section) => addPhrase(section.heading));
  (document.facts || []).slice(0, 4).forEach(addPhrase);
  return Array.from(keywords).slice(0, 30);
}

function buildSearchTextFromDocument(document) {
  return cleanReadableText(
    [
      document.summary,
      ...(document.facts || []).slice(0, 8),
      ...(document.followUps || []).slice(0, 8),
      ...(document.chunks || []).slice(0, 8).map((chunk) => `${chunk.heading} ${chunk.text}`)
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function sanitizeTopicDocument(document, fallbackEntry = {}) {
  const normalizedDocument = normalizeTopicDocument(document);
  const images = normalizedDocument.images.filter(isUsefulStoredImage);
  const summary = isDirtySummary(normalizedDocument.summary)
    ? pickDocumentLeadSentence(normalizedDocument, fallbackEntry.summary || normalizedDocument.summary)
    : cleanReadableText(normalizedDocument.summary);
  const facts = deriveFactsFromDocument(normalizedDocument, summary);
  const followUps = deriveFollowUpsFromDocument(normalizedDocument);
  const keywords = buildKeywordsFromDocument({
    ...normalizedDocument,
    summary,
    facts
  });
  const agent = inferAgentFromDocument(
    {
      ...normalizedDocument,
      summary,
      facts,
      keywords
    },
    fallbackEntry.agent || normalizedDocument.agent
  );

  return normalizeTopicDocument({
    ...normalizedDocument,
    id: fallbackEntry.id || normalizedDocument.id,
    name: fallbackEntry.name || normalizedDocument.name,
    agent,
    summary: ensureLeadingCapital(summary),
    facts,
    followUps,
    keywords,
    images
  });
}

function buildIndexEntryFromDocument(documentToPersist, documentPath) {
  return normalizeLearnedTopic({
    ...documentToPersist,
    searchText: buildSearchTextFromDocument(documentToPersist),
    documentPath,
    chunkCount: Array.isArray(documentToPersist.chunks) ? documentToPersist.chunks.length : 0,
    imageCount: Array.isArray(documentToPersist.images) ? documentToPersist.images.length : 0,
    relatedUrlCount: Array.isArray(documentToPersist.relatedUrls) ? documentToPersist.relatedUrls.length : 0,
    hasFullDocument: true
  });
}

function loadLearnedTopics() {
  ensureStoreDirectories();

  if (!fs.existsSync(LEARNED_TOPICS_FILE)) {
    fs.writeFileSync(LEARNED_TOPICS_FILE, "[]\n", "utf8");
    cacheLoaded = true;
    learnedTopics = [];
    lastLoadedMtimeMs = fs.statSync(LEARNED_TOPICS_FILE).mtimeMs;
    return learnedTopics;
  }

  const stats = fs.statSync(LEARNED_TOPICS_FILE);
  if (cacheLoaded && stats.mtimeMs === lastLoadedMtimeMs) {
    return learnedTopics;
  }

  try {
    const raw = fs.readFileSync(LEARNED_TOPICS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    learnedTopics = Array.isArray(parsed) ? parsed.map(normalizeLearnedTopic) : [];
  } catch (error) {
    learnedTopics = [];
  }

  cacheLoaded = true;
  lastLoadedMtimeMs = stats.mtimeMs;
  repairLoadedCorpus();
  return learnedTopics;
}

function persistLearnedTopics() {
  ensureStoreDirectories();
  fs.writeFileSync(LEARNED_TOPICS_FILE, `${JSON.stringify(learnedTopics, null, 2)}\n`, "utf8");
  lastLoadedMtimeMs = fs.statSync(LEARNED_TOPICS_FILE).mtimeMs;
}

function readTopicDocumentByPath(documentPath) {
  if (!documentPath) {
    return null;
  }

  const resolvedPath = path.isAbsolute(documentPath) ? documentPath : path.join(DATA_ROOT, documentPath);

  if (!fs.existsSync(resolvedPath)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(resolvedPath, "utf8");
    return normalizeTopicDocument(JSON.parse(raw));
  } catch (error) {
    return null;
  }
}

function readImageDataUri(image) {
  if (!image) {
    return null;
  }

  if (image.dataUri) {
    return image.dataUri;
  }

  if (!image.dataUriPath) {
    return null;
  }

  const resolvedPath = path.isAbsolute(image.dataUriPath)
    ? image.dataUriPath
    : path.join(DATA_ROOT, image.dataUriPath);

  if (!fs.existsSync(resolvedPath)) {
    return null;
  }

  try {
    return fs.readFileSync(resolvedPath, "utf8");
  } catch (error) {
    return null;
  }
}

function resolveStoredImageAssetPath(topicId, image) {
  if (!image) {
    return null;
  }

  if (image.dataUriPath) {
    return path.isAbsolute(image.dataUriPath)
      ? image.dataUriPath
      : path.join(DATA_ROOT, image.dataUriPath);
  }

  return resolveImageAssetPath(topicId, image.id || "image");
}

async function fetchImageAsDataUri(sourceUrl) {
  if (!sourceUrl) {
    return null;
  }

  try {
    const response = await fetch(sourceUrl, {
      headers: {
        "User-Agent": "AIpedia/1.0 (local image hydration)"
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      return null;
    }

    const mimeType = normalizeText(response.headers.get("content-type")).split(";")[0] || "image/jpeg";
    if (!mimeType.startsWith("image/")) {
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!buffer.length || buffer.length > MAX_HYDRATED_IMAGE_BYTES) {
      return null;
    }

    return {
      dataUri: `data:${mimeType};base64,${buffer.toString("base64")}`,
      mimeType,
      byteLength: buffer.length
    };
  } catch (error) {
    return null;
  }
}

async function hydrateImageDataUriForTopic(topicId, imageId) {
  loadLearnedTopics();

  const entryIndex = learnedTopics.findIndex((entry) => entry.id === topicId);
  if (entryIndex < 0) {
    return null;
  }

  const entry = learnedTopics[entryIndex];
  const documentPath = entry.documentPath
    ? path.isAbsolute(entry.documentPath)
      ? entry.documentPath
      : path.join(DATA_ROOT, entry.documentPath)
    : resolveDocumentPath(topicId);
  const relativeDocumentPath = path.relative(DATA_ROOT, documentPath);
  const baseDocument = entry.documentPath
    ? readTopicDocumentByPath(entry.documentPath)
    : buildDocumentFallback(entry);

  if (!baseDocument || !Array.isArray(baseDocument.images)) {
    return null;
  }

  const imageIndex = baseDocument.images.findIndex((image) => image.id === imageId);
  if (imageIndex < 0) {
    return null;
  }

  const existingImage = baseDocument.images[imageIndex];
  const cachedDataUri = readImageDataUri(existingImage);
  if (cachedDataUri) {
    return cachedDataUri;
  }

  const hydratedImage = await fetchImageAsDataUri(existingImage.sourceUrl);
  if (!hydratedImage) {
    return null;
  }

  ensureStoreDirectories();

  const assetPath = resolveStoredImageAssetPath(topicId, existingImage);
  const relativeAssetPath = path.relative(DATA_ROOT, assetPath);
  fs.writeFileSync(assetPath, hydratedImage.dataUri, "utf8");

  const updatedDocument = normalizeTopicDocument({
    ...baseDocument,
    images: baseDocument.images.map((image, index) =>
      index === imageIndex
        ? {
            ...image,
            mimeType: image.mimeType || hydratedImage.mimeType,
            byteLength: image.byteLength || hydratedImage.byteLength,
            dataUriPath: relativeAssetPath,
            dataUri: ""
          }
        : image
    )
  });

  fs.writeFileSync(documentPath, `${JSON.stringify(updatedDocument, null, 2)}\n`, "utf8");

  learnedTopics[entryIndex] = buildIndexEntryFromDocument(updatedDocument, relativeDocumentPath);
  persistLearnedTopics();

  return hydratedImage.dataUri;
}

function removeImageAssets(document) {
  if (!document || !Array.isArray(document.images)) {
    return;
  }

  document.images.forEach((image) => {
    if (!image.dataUriPath) {
      return;
    }

    const resolvedPath = path.isAbsolute(image.dataUriPath)
      ? image.dataUriPath
      : path.join(DATA_ROOT, image.dataUriPath);

    if (fs.existsSync(resolvedPath)) {
      try {
        fs.unlinkSync(resolvedPath);
      } catch (error) {
        // Best-effort cleanup; keep import resilient.
      }
    }
  });
}

function removeDocumentAsset(documentPath) {
  if (!documentPath) {
    return;
  }

  const resolvedPath = path.isAbsolute(documentPath) ? documentPath : path.join(DATA_ROOT, documentPath);

  if (fs.existsSync(resolvedPath)) {
    try {
      fs.unlinkSync(resolvedPath);
    } catch (error) {
      // Best-effort cleanup keeps deletes resilient.
    }
  }
}

function persistImageAssets(topicId, images) {
  ensureStoreDirectories();

  return images.map((image, index) => {
    const normalizedImage = normalizeImage(image, index);
    const assetId = normalizedImage.id || `image-${index + 1}`;
    const assetPath = resolveImageAssetPath(topicId, assetId);
    const relativeAssetPath = path.relative(DATA_ROOT, assetPath);
    const dataUri = normalizedImage.dataUri || readImageDataUri(normalizedImage);

    if (dataUri) {
      fs.writeFileSync(assetPath, dataUri, "utf8");
    }

    return {
      ...normalizedImage,
      dataUriPath: dataUri ? relativeAssetPath : normalizedImage.dataUriPath,
      dataUri: ""
    };
  });
}

function buildDocumentFallback(entry) {
  return {
    id: entry.id,
    name: entry.name,
    agent: entry.agent,
    keywords: entry.keywords || [],
    summary: entry.summary || "",
    facts: entry.facts || [],
    followUps: entry.followUps || [],
    sourceUrl: entry.sourceUrl || "",
    sourceTitle: entry.sourceTitle || "",
    learnedAt: entry.learnedAt || "",
    fullText: [entry.summary, ...(entry.facts || [])].filter(Boolean).join("\n\n"),
    sections: entry.summary
      ? [
          {
            id: "overview",
            heading: "Overview",
            level: 2,
            paragraphs: [entry.summary, ...(entry.facts || [])].filter(Boolean)
          }
        ]
      : [],
    chunks: [entry.summary, ...(entry.facts || [])]
      .filter(Boolean)
      .map((text, index) => ({
        id: `chunk-${index + 1}`,
        heading: index === 0 ? "Overview" : "Key facts",
        text,
        order: index
      })),
    relatedUrls: [],
    images: [],
    crawlDepth: entry.crawlDepth || 0,
    crawlParentUrl: entry.crawlParentUrl || ""
  };
}

function getLearnedTopics() {
  loadLearnedTopics();
  return clone(learnedTopics);
}

function getAllKnowledgeEntries() {
  loadLearnedTopics();
  return [...wildlifeKnowledge, ...learnedTopics];
}

function getLearnedTopicById(topicId) {
  loadLearnedTopics();
  return clone(learnedTopics.find((entry) => entry.id === topicId) || null);
}

function getLearnedTopicDocument(topicId) {
  loadLearnedTopics();
  const entry = learnedTopics.find((item) => item.id === topicId);

  if (!entry) {
    return null;
  }

  if (entry.documentPath) {
    const document = readTopicDocumentByPath(entry.documentPath);
    if (document) {
      return document;
    }
  }

  return buildDocumentFallback(entry);
}

function extractSearchTokens(query) {
  return normalizeSearchText(query)
    .split(" ")
    .filter(Boolean)
    .filter((token) => token.length > 2);
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countWholeWordHits(text, token) {
  const normalizedToken = normalizeSearchText(token);

  if (!normalizedToken) {
    return 0;
  }

  const regex = new RegExp(`\\b${escapeForRegex(normalizedToken)}\\b`, "g");
  const matches = normalizeSearchText(text).match(regex);
  return matches ? matches.length : 0;
}

function getRelevantChunksForTopic(topicId, query, limit = 3) {
  const document = getLearnedTopicDocument(topicId);

  if (!document || !Array.isArray(document.chunks) || !document.chunks.length) {
    return [];
  }

  const tokens = extractSearchTokens(query);

  const scoredChunks = document.chunks.map((chunk, index) => {
    const haystack = normalizeText(`${chunk.heading} ${chunk.text}`);
    const score = tokens.reduce((total, token) => {
      const hits = countWholeWordHits(haystack, token);
      return total + (hits ? hits * (token.length + 4) : 0);
    }, 0);

    return {
      ...chunk,
      score,
      index
    };
  });

  return scoredChunks
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.index - right.index;
    })
    .slice(0, limit)
    .sort((left, right) => left.index - right.index)
    .map(({ score, index, ...chunk }) => chunk);
}

function getTopicImageSummaries(topicId, limit = 3) {
  const document = getLearnedTopicDocument(topicId);

  if (!document || !Array.isArray(document.images)) {
    return [];
  }

  return document.images
    .filter(isUsefulStoredImage)
    .slice(0, limit)
    .map((image) => ({
    id: image.id,
    alt: image.alt,
    sourceUrl: image.sourceUrl,
    mimeType: image.mimeType,
    byteLength: image.byteLength,
    width: image.width,
    height: image.height,
    dataUriPath: image.dataUriPath
    }));
}

function getImageDataUriForTopic(topicId, imageId) {
  const document = getLearnedTopicDocument(topicId);

  if (!document || !Array.isArray(document.images)) {
    return null;
  }

  const image = document.images.find((item) => item.id === imageId);
  return readImageDataUri(image);
}

function getCorpusStats() {
  loadLearnedTopics();

  return learnedTopics.reduce(
    (stats, topic) => {
      stats.topicCount += 1;
      stats.totalChunks += topic.chunkCount || 0;
      stats.totalImages += topic.imageCount || 0;
      stats.totalRelatedUrls += topic.relatedUrlCount || 0;
      return stats;
    },
    {
      topicCount: 0,
      totalChunks: 0,
      totalImages: 0,
      totalRelatedUrls: 0
    }
  );
}

function repairLoadedCorpus() {
  if (repairInProgress || !cacheLoaded || !learnedTopics.length) {
    return {
      repairedTopics: 0,
      changedTopics: 0
    };
  }

  repairInProgress = true;

  try {
    let changedTopics = 0;

    learnedTopics = learnedTopics.map((entry) => {
      const fallbackDocument = buildDocumentFallback(entry);
      const existingDocument = entry.documentPath ? readTopicDocumentByPath(entry.documentPath) : null;
      const sourceDocument = existingDocument || fallbackDocument;
      const repairedDocument = sanitizeTopicDocument(sourceDocument, entry);

      if (existingDocument) {
        const currentSerialized = JSON.stringify(existingDocument);
        const repairedSerialized = JSON.stringify(repairedDocument);

        if (currentSerialized !== repairedSerialized) {
          removeImageAssets(existingDocument);
          const storedImages = persistImageAssets(entry.id, repairedDocument.images);
          const documentPath = resolveDocumentPath(entry.id);
          const relativeDocumentPath = path.relative(DATA_ROOT, documentPath);
          const documentToPersist = {
            ...repairedDocument,
            id: entry.id,
            images: storedImages
          };

          fs.writeFileSync(documentPath, `${JSON.stringify(documentToPersist, null, 2)}\n`, "utf8");
          changedTopics += 1;

          return buildIndexEntryFromDocument(documentToPersist, relativeDocumentPath);
        }

        const relativeDocumentPath = path.relative(DATA_ROOT, resolveDocumentPath(entry.id));
        const rebuiltEntry = buildIndexEntryFromDocument(
          {
            ...repairedDocument,
            id: entry.id,
            images: existingDocument.images
          },
          relativeDocumentPath
        );

        if (JSON.stringify(rebuiltEntry) !== JSON.stringify(normalizeLearnedTopic(entry))) {
          changedTopics += 1;
        }

        return rebuiltEntry;
      }

      const rebuiltEntry = normalizeLearnedTopic({
        ...entry,
        agent: repairedDocument.agent,
        summary: repairedDocument.summary,
        facts: repairedDocument.facts,
        followUps: repairedDocument.followUps,
        keywords: repairedDocument.keywords,
        searchText: buildSearchTextFromDocument(repairedDocument),
        chunkCount: Array.isArray(repairedDocument.chunks) ? repairedDocument.chunks.length : entry.chunkCount,
        imageCount: Array.isArray(repairedDocument.images) ? repairedDocument.images.length : entry.imageCount,
        relatedUrlCount: Array.isArray(repairedDocument.relatedUrls)
          ? repairedDocument.relatedUrls.length
          : entry.relatedUrlCount
      });

      if (JSON.stringify(rebuiltEntry) !== JSON.stringify(normalizeLearnedTopic(entry))) {
        changedTopics += 1;
      }

      return rebuiltEntry;
    });

    if (changedTopics > 0) {
      persistLearnedTopics();
    }

    return {
      repairedTopics: learnedTopics.length,
      changedTopics
    };
  } finally {
    repairInProgress = false;
  }
}

function upsertLearnedTopic(topic) {
  loadLearnedTopics();
  const normalizedDocument = sanitizeTopicDocument(topic);

  if (!normalizedDocument.id || !normalizedDocument.name || !normalizedDocument.summary) {
    throw new Error("Learned topic is missing required fields.");
  }

  const existingIndex = learnedTopics.findIndex((entry) => {
    return (
      entry.id === normalizedDocument.id ||
      (entry.sourceUrl && normalizedDocument.sourceUrl && entry.sourceUrl === normalizedDocument.sourceUrl)
    );
  });

  const existingDocument =
    existingIndex >= 0 ? getLearnedTopicDocument(learnedTopics[existingIndex].id) : null;
  if (existingDocument) {
    removeImageAssets(existingDocument);
  }

  const storedImages = persistImageAssets(normalizedDocument.id, normalizedDocument.images);
  const documentPath = resolveDocumentPath(normalizedDocument.id);
  const relativeDocumentPath = path.relative(DATA_ROOT, documentPath);
  const documentToPersist = {
    ...normalizedDocument,
    images: storedImages
  };

  fs.writeFileSync(documentPath, `${JSON.stringify(documentToPersist, null, 2)}\n`, "utf8");

  const indexEntry = buildIndexEntryFromDocument(documentToPersist, relativeDocumentPath);

  if (existingIndex >= 0) {
    learnedTopics[existingIndex] = indexEntry;
  } else {
    learnedTopics.unshift(indexEntry);
  }

  persistLearnedTopics();
  return clone(indexEntry);
}

function removeLearnedTopic(topicId) {
  loadLearnedTopics();

  const existingIndex = learnedTopics.findIndex((entry) => entry.id === topicId);
  if (existingIndex < 0) {
    return null;
  }

  const [removedEntry] = learnedTopics.splice(existingIndex, 1);
  const existingDocument = removedEntry.documentPath
    ? readTopicDocumentByPath(removedEntry.documentPath)
    : buildDocumentFallback(removedEntry);

  if (existingDocument) {
    removeImageAssets(existingDocument);
  }

  removeDocumentAsset(removedEntry.documentPath || resolveDocumentPath(removedEntry.id));
  persistLearnedTopics();
  return clone(removedEntry);
}

function listStoredDocumentIds() {
  loadLearnedTopics();
  return learnedTopics.map((topic) => topic.id);
}

module.exports = {
  DATA_ROOT,
  DOCUMENTS_DIR,
  IMAGE_ASSETS_DIR,
  LEARNED_TOPICS_FILE,
  getAllKnowledgeEntries,
  getCorpusStats,
  getImageDataUriForTopic,
  hydrateImageDataUriForTopic,
  getLearnedTopicById,
  getLearnedTopicCount: () => {
    loadLearnedTopics();
    return learnedTopics.length;
  },
  getLearnedTopicDocument,
  getLearnedTopics,
  getRelevantChunksForTopic,
  getTopicImageSummaries,
  listStoredDocumentIds,
  removeLearnedTopic,
  repairLearnedCorpus: () => {
    loadLearnedTopics();
    return repairLoadedCorpus();
  },
  upsertLearnedTopic
};
