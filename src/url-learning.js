const { agentProfiles } = require("./knowledge-base");
const { upsertLearnedTopic } = require("./learned-topic-store");

const STOP_WORDS = new Set([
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
  "them",
  "they",
  "have",
  "has",
  "had",
  "are",
  "was",
  "were",
  "can",
  "may",
  "often",
  "also",
  "than",
  "then",
  "such",
  "because",
  "while",
  "where",
  "which",
  "what",
  "when",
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
  "each",
  "used",
  "using",
  "known",
  "knowns"
]);

const AGENT_KEYWORDS = {
  general: [
    "universe",
    "cosmology",
    "galaxy",
    "planet",
    "physics",
    "history",
    "government",
    "election",
    "prime minister",
    "cartoon",
    "character",
    "disney"
  ],
  animal: [
    "animal",
    "mammal",
    "bird",
    "reptile",
    "amphibian",
    "canid",
    "feline",
    "primate",
    "dog",
    "cat",
    "mouse",
    "wolf",
    "tiger",
    "lion",
    "owl",
    "snake"
  ],
  insect: [
    "insect",
    "arthropod",
    "bee",
    "ant",
    "butterfly",
    "mosquito",
    "larva",
    "metamorphosis",
    "pollinator"
  ],
  fish: [
    "fish",
    "marine",
    "ocean",
    "sea",
    "reef",
    "salmon",
    "shark",
    "dolphin",
    "turtle",
    "aquatic",
    "river",
    "whale"
  ],
  wildlife: [
    "ecosystem",
    "habitat",
    "biodiversity",
    "conservation",
    "wildlife",
    "species",
    "wetland",
    "forest",
    "food web",
    "food chain"
  ]
};

const STRONG_ENTITY_HINTS = {
  general: [
    "universe",
    "cosmology",
    "galaxy",
    "planet",
    "disney",
    "cartoon",
    "character",
    "public domain"
  ],
  animal: [
    "canid",
    "mammal",
    "bird",
    "reptile",
    "amphibian",
    "rodent",
    "primate",
    "fox",
    "wolf",
    "tiger",
    "lion",
    "owl",
    "snake",
    "crocodile",
    "eagle",
    "deer",
    "dog",
    "cat",
    "mouse"
  ],
  insect: ["insect", "arthropod", "bee", "ant", "butterfly", "mosquito", "dragonfly", "beetle"],
  fish: ["fish", "shark", "salmon", "octopus", "dolphin", "turtle", "whale", "marine mammal"]
};

const DEFAULT_IMPORT_OPTIONS = {
  maxPages: 1,
  maxDepth: 0,
  sameHostOnly: true,
  includeImages: true,
  maxImagesPerPage: 4,
  maxImageBytes: 450_000,
  maxRelatedUrlsPerPage: 24,
  requestTimeoutMs: 15_000
};

const IGNORED_HEADINGS = new Set([
  "contents",
  "references",
  "external links",
  "see also",
  "notes",
  "citations",
  "further reading",
  "gallery",
  "books",
  "articles",
  "websites"
]);

const GENERIC_PAGE_NAMES = new Set([
  "contents",
  "overview",
  "article",
  "topic",
  "home",
  "index",
  "quick start",
  "cite this entry",
  "menu",
  "navigation",
  "main page"
]);

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.floor(numeric)));
}

function normalizeImportOptions(options = {}) {
  return {
    maxPages: clampNumber(options.maxPages, 1, 100, DEFAULT_IMPORT_OPTIONS.maxPages),
    maxDepth: clampNumber(options.maxDepth, 0, 4, DEFAULT_IMPORT_OPTIONS.maxDepth),
    sameHostOnly: options.sameHostOnly !== false,
    includeImages: options.includeImages !== false,
    maxImagesPerPage: clampNumber(
      options.maxImagesPerPage,
      0,
      12,
      DEFAULT_IMPORT_OPTIONS.maxImagesPerPage
    ),
    maxImageBytes: clampNumber(
      options.maxImageBytes,
      20_000,
      2_000_000,
      DEFAULT_IMPORT_OPTIONS.maxImageBytes
    ),
    maxRelatedUrlsPerPage: clampNumber(
      options.maxRelatedUrlsPerPage,
      0,
      100,
      DEFAULT_IMPORT_OPTIONS.maxRelatedUrlsPerPage
    ),
    requestTimeoutMs: clampNumber(
      options.requestTimeoutMs,
      2_000,
      30_000,
      DEFAULT_IMPORT_OPTIONS.requestTimeoutMs
    )
  };
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function cleanExtractedText(text) {
  return String(text || "")
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, " ")
    .replace(/\[\s*note\s+\d+\s*\]/gi, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(text) {
  return cleanExtractedText(decodeHtmlEntities(String(text || "").replace(/<[^>]+>/g, " ")));
}

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(text) {
  return normalizeText(text).replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function sanitizeHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<table[\s\S]*?<\/table>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ");
}

function getAttribute(attributes, name) {
  const pattern = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const match = String(attributes || "").match(pattern);
  return match ? match[2] || match[3] || match[4] || "" : "";
}

function resolveUrl(candidate, baseUrl) {
  if (!candidate) {
    return null;
  }

  const normalized = String(candidate).trim();
  if (!normalized || normalized.startsWith("#") || normalized.startsWith("javascript:")) {
    return null;
  }

  const withProtocol = normalized.startsWith("//") ? `https:${normalized}` : normalized;

  try {
    return new URL(withProtocol, baseUrl).toString();
  } catch (error) {
    return null;
  }
}

function getContentHtml(safeHtml) {
  const articleMatch = safeHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch) {
    return articleMatch[1];
  }

  const mainMatch = safeHtml.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) {
    return mainMatch[1];
  }

  const bodyMatch = safeHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    return bodyMatch[1];
  }

  return safeHtml;
}

function extractMatches(html, regex) {
  const matches = [];
  let match = regex.exec(html);

  while (match) {
    const value = stripTags(match[1]);
    if (value) {
      matches.push(value);
    }
    match = regex.exec(html);
  }

  return matches;
}

function chooseName({ title, headings, url }) {
  const heading = headings.find((item) => !isGenericPageName(item) && !looksLikeSectionHeading(item));
  const parsedUrl = new URL(url);
  const fallbackName = decodeURIComponent(parsedUrl.pathname.split("/").pop() || "Learned Topic");
  const candidates = [heading, cleanTitle(title), fallbackName]
    .map((item) => cleanTitle(item))
    .filter(Boolean);
  const rawName = candidates.find((item) => !isGenericPageName(item)) || candidates[0] || fallbackName;

  return rawName
    .replace(/\s*[-|]\s*Wikipedia$/i, "")
    .replace(/\s*[-|]\s*Britannica$/i, "")
    .replace(/\s*[-|]\s*National Geographic$/i, "")
    .trim();
}

function cleanTitle(title) {
  return String(title || "")
    .replace(/\s*[-|]\s*Wikipedia$/i, "")
    .replace(/\s*[-|]\s*Britannica$/i, "")
    .replace(/\s*[-|]\s*National Geographic$/i, "")
    .replace(/\s*[-|]\s*Merriam[- ]Webster$/i, "")
    .replace(/\s*[-|]\s*Dictionary\.com$/i, "")
    .replace(/\s*[-|]\s*Cambridge Dictionary$/i, "")
    .replace(/[•·]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isGenericPageName(value) {
  return GENERIC_PAGE_NAMES.has(normalizeText(value));
}

function looksLikeSectionHeading(value) {
  const cleaned = cleanTitle(value);

  return (
    /^[ivxlcdm]+\.\s+/i.test(cleaned) ||
    /^\d+\.\s+/.test(cleaned) ||
    /^chapter\s+\d+\b/i.test(cleaned) ||
    /^section\s+\d+\b/i.test(cleaned) ||
    /^news\s*$/i.test(cleaned)
  );
}

function truncateSentence(text, maxLength = 260) {
  if (text.length <= maxLength) {
    return text;
  }

  const shortened = text.slice(0, maxLength);
  const lastSpace = shortened.lastIndexOf(" ");
  return `${shortened.slice(0, lastSpace > 80 ? lastSpace : maxLength).trim()}.`;
}

function sentenceSplit(text) {
  return String(text || "")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9("'])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 40);
}

function looksLikeListText(text) {
  const trimmed = cleanExtractedText(text);

  if (!trimmed) {
    return true;
  }

  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const punctuationCount = (trimmed.match(/[.!?]/g) || []).length;
  const colonCount = (trimmed.match(/:/g) || []).length;
  const titleCaseCount = (trimmed.match(/\b[A-Z][a-z]{2,}\b/g) || []).length;
  const hasCommonVerb = /\b(is|are|was|were|has|have|can|may|includes|include|belongs|lives|found)\b/i.test(
    trimmed
  );

  if (punctuationCount === 0 && colonCount >= 2) {
    return true;
  }

  if (punctuationCount === 0 && titleCaseCount >= 5 && !hasCommonVerb) {
    return true;
  }

  return wordCount > 12 && punctuationCount === 0 && !hasCommonVerb;
}

function isUsefulParagraph(text) {
  const normalized = normalizeText(text);

  if (normalized.length < 35) {
    return false;
  }

  const ignoredPhrases = [
    "this article",
    "learn more",
    "privacy policy",
    "cookie policy",
    "terms of use",
    "citation needed",
    "edit this page",
    "jump to content"
  ];

  if (looksLikeListText(text)) {
    return false;
  }

  return !ignoredPhrases.some((phrase) => normalized.includes(phrase));
}

function buildSections(contentHtml) {
  const tokenRegex = /<(h[1-6]|p|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  const sections = [];
  let currentSection = {
    id: "overview",
    heading: "Overview",
    level: 2,
    paragraphs: []
  };
  let match = tokenRegex.exec(contentHtml);

  while (match) {
    const tag = match[1].toLowerCase();
    const text = stripTags(match[2]);

    if (!text) {
      match = tokenRegex.exec(contentHtml);
      continue;
    }

    if (tag.startsWith("h")) {
      if (currentSection.paragraphs.length) {
        sections.push(currentSection);
      }

      currentSection = {
        id: slugify(text) || `section-${sections.length + 1}`,
        heading: text,
        level: Number(tag[1]),
        paragraphs: []
      };
      match = tokenRegex.exec(contentHtml);
      continue;
    }

    if (isUsefulParagraph(text)) {
      currentSection.paragraphs.push(text);
    }

    match = tokenRegex.exec(contentHtml);
  }

  if (currentSection.paragraphs.length) {
    sections.push(currentSection);
  }

  return sections.filter((section) => section.paragraphs.length);
}

function buildChunks(sections, summary) {
  const chunks = [];
  let chunkIndex = 0;

  sections.forEach((section) => {
    let buffer = [];
    let bufferLength = 0;

    section.paragraphs.forEach((paragraph) => {
      const nextLength = bufferLength + paragraph.length;
      if (buffer.length && nextLength > 550) {
        chunkIndex += 1;
        chunks.push({
          id: `chunk-${chunkIndex}`,
          heading: section.heading,
          text: buffer.join(" "),
          order: chunkIndex
        });
        buffer = [];
        bufferLength = 0;
      }

      buffer.push(paragraph);
      bufferLength += paragraph.length + 1;
    });

    if (buffer.length) {
      chunkIndex += 1;
      chunks.push({
        id: `chunk-${chunkIndex}`,
        heading: section.heading,
        text: buffer.join(" "),
        order: chunkIndex
      });
    }
  });

  if (!chunks.length && summary) {
    chunks.push({
      id: "chunk-1",
      heading: "Overview",
      text: summary,
      order: 1
    });
  }

  return chunks;
}

function deriveSummary(url, sections, description, name) {
  const firstParagraph = sections.find((section) => section.paragraphs.length)?.paragraphs[0] || "";
  const host = (() => {
    try {
      return new URL(url).host.toLowerCase();
    } catch (error) {
      return "";
    }
  })();
  const descriptionFirst = description && host && !host.includes("wikipedia.org");
  const candidate = descriptionFirst
    ? description || firstParagraph || `${name} is a topic AIpedia learned from a web page.`
    : firstParagraph || description || `${name} is a topic AIpedia learned from a web page.`;
  const firstSentence = sentenceSplit(candidate)[0];
  return truncateSentence(firstSentence || candidate, 280);
}

function deriveFacts(sections, summary) {
  const facts = [];

  sections.forEach((section) => {
    section.paragraphs.forEach((paragraph) => {
      sentenceSplit(paragraph).forEach((sentence) => {
        if (facts.length >= 8) {
          return;
        }

        if (normalizeText(sentence) === normalizeText(summary)) {
          return;
        }

        if (!facts.some((existing) => normalizeText(existing) === normalizeText(sentence))) {
          facts.push(truncateSentence(sentence, 220));
        }
      });
    });
  });

  return facts;
}

function deriveFollowUps(headings) {
  return Array.from(
    new Set(
      headings
        .map((heading) => heading.trim())
        .filter((heading) => heading.length > 2)
        .filter((heading) => !IGNORED_HEADINGS.has(heading.toLowerCase()))
        .slice(0, 8)
    )
  );
}

function deriveKeywords({ name, title, url, headings, sections }) {
  const tokens = new Set();

  function addPhrase(value) {
    const normalized = normalizeText(value);
    if (!normalized) {
      return;
    }

    const words = normalized.split(" ").filter(Boolean);
    if (normalized.length <= 80 && words.length <= 8) {
      tokens.add(normalized);
    }

    words.forEach((word) => {
      if (word.length > 2 && !STOP_WORDS.has(word)) {
        tokens.add(word);
      }
    });
  }

  addPhrase(name);
  addPhrase(cleanTitle(title));
  headings
    .filter((heading) => !IGNORED_HEADINGS.has(heading.trim().toLowerCase()))
    .slice(0, 8)
    .forEach(addPhrase);
  sections.slice(0, 3).forEach((section) => {
    addPhrase(section.heading);
    addPhrase(sentenceSplit(section.paragraphs[0] || "")[0] || section.paragraphs[0] || "");
  });

  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "data:") {
    const pathname = decodeURIComponent(parsedUrl.pathname.replace(/[_/]+/g, " "));
    addPhrase(pathname);
  }

  return Array.from(tokens).slice(0, 30);
}

function countMatches(text, keywords) {
  const normalized = normalizeText(text);
  return keywords.reduce((total, keyword) => {
    return total + (normalized.includes(keyword) ? keyword.length + 4 : 0);
  }, 0);
}

function scoreAgent(parts) {
  const scores = Object.keys(agentProfiles).reduce((accumulator, agentId) => {
    accumulator[agentId] = 0;
    return accumulator;
  }, {});

  Object.entries(AGENT_KEYWORDS).forEach(([agentId, keywords]) => {
    scores[agentId] += countMatches(parts.name, keywords) * 4;
    scores[agentId] += countMatches(parts.title, keywords);
    scores[agentId] += countMatches(parts.summary, keywords) * 3;
    scores[agentId] += countMatches(parts.headings, keywords) * 2;
    scores[agentId] += countMatches(parts.paragraphs, keywords);
  });

  const top = Object.entries(scores).sort((left, right) => right[1] - left[1])[0];
  return top && top[1] > 0 ? top[0] : "general";
}

function inferStrongAgentHint(parts) {
  const priorityText = normalizeText(`${parts.name} ${parts.summary}`);

  for (const [agentId, keywords] of Object.entries(STRONG_ENTITY_HINTS)) {
    if (keywords.some((keyword) => priorityText.includes(keyword))) {
      return agentId;
    }
  }

  return null;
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
      throw new Error(`Could not fetch the page. Status ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!url.startsWith("data:") && !contentType.includes("text/html")) {
      throw new Error("AIpedia can currently learn from HTML pages only.");
    }

    return response.text();
  } finally {
    cleanup();
  }
}

async function fetchImageAsDataUri(url, options) {
  const { signal, cleanup } = createTimeoutSignal(options.requestTimeoutMs);

  try {
    const response = await fetch(url, {
      signal,
      headers: {
        "User-Agent": "AIpedia/1.0"
      }
    });

    if (!response.ok) {
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      return null;
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength > options.maxImageBytes) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > options.maxImageBytes) {
      return null;
    }

    return {
      mimeType: contentType,
      byteLength: buffer.length,
      dataUri: `data:${contentType};base64,${buffer.toString("base64")}`
    };
  } catch (error) {
    return null;
  } finally {
    cleanup();
  }
}

function extractImages(contentHtml, pageUrl, options) {
  const imageRegex = /<img\b([^>]*?)>/gi;
  const images = [];
  const seen = new Set();
  let match = imageRegex.exec(contentHtml);

  while (match && images.length < options.maxImagesPerPage) {
    const attributes = match[1];
    const sourceCandidate =
      getAttribute(attributes, "src") ||
      getAttribute(attributes, "data-src") ||
      getAttribute(attributes, "data-original");
    const sourceUrl = resolveUrl(sourceCandidate, pageUrl);
    const alt = stripTags(getAttribute(attributes, "alt"));

    const width = Number(getAttribute(attributes, "width")) || null;
    const height = Number(getAttribute(attributes, "height")) || null;

    if (sourceUrl && !seen.has(sourceUrl) && isUsefulImageCandidate({ sourceUrl, alt, width, height })) {
      seen.add(sourceUrl);
      images.push({
        id: slugify(alt || pathLikeIdFromUrl(sourceUrl)) || `image-${images.length + 1}`,
        sourceUrl,
        alt,
        width,
        height
      });
    }

    match = imageRegex.exec(contentHtml);
  }

  return images;
}

function isUsefulImageCandidate({ sourceUrl, alt, width, height }) {
  const normalizedAlt = normalizeText(alt);
  const normalizedUrl = String(sourceUrl || "").toLowerCase();
  const ignoredAltPhrases = [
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
  ];

  if (ignoredAltPhrases.some((phrase) => normalizedAlt.includes(phrase))) {
    return false;
  }

  if ((width && width < 100) || (height && height < 100)) {
    return false;
  }

  const smallThumbMatch = normalizedUrl.match(/\/(\d+)px-/);
  if (smallThumbMatch && Number(smallThumbMatch[1]) < 100) {
    return false;
  }

  const ignoredUrlParts = [
    "symbol_support_vote",
    "semi-protection",
    "wiki.png",
    "commons-logo",
    "wiktionary",
    "wikibooks",
    "/media/math/render/",
    "texvc",
    "math/render/svg"
  ];

  return !ignoredUrlParts.some((part) => normalizedUrl.includes(part));
}

function pathLikeIdFromUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname.split("/").pop() || "image";
  } catch (error) {
    return "image";
  }
}

function shouldKeepRelatedUrl(candidateUrl, rootUrl, options) {
  try {
    const candidate = new URL(candidateUrl);
    const root = new URL(rootUrl);

    if (!["http:", "https:"].includes(candidate.protocol)) {
      return false;
    }

    if (options.sameHostOnly && candidate.host !== root.host) {
      return false;
    }

    if (candidate.hash) {
      candidate.hash = "";
    }

    const normalizedPath = candidate.pathname.toLowerCase();
    const ignoredSegments = [
      "/file:",
      "/special:",
      "/help:",
      "/template:",
      "/talk:",
      "/category:"
    ];
    if (ignoredSegments.some((segment) => normalizedPath.includes(segment))) {
      return false;
    }

    return true;
  } catch (error) {
    return false;
  }
}

function extractRelatedUrls(contentHtml, pageUrl, options) {
  const anchorRegex = /<a\b([^>]*?)>/gi;
  const relatedUrls = [];
  const seen = new Set();
  let match = anchorRegex.exec(contentHtml);

  while (match && relatedUrls.length < options.maxRelatedUrlsPerPage) {
    const href = getAttribute(match[1], "href");
    const resolved = resolveUrl(href, pageUrl);

    if (resolved && shouldKeepRelatedUrl(resolved, pageUrl, options) && !seen.has(resolved)) {
      seen.add(resolved);
      relatedUrls.push(resolved);
    }

    match = anchorRegex.exec(contentHtml);
  }

  return relatedUrls;
}

async function extractDocumentData(html, url, options = {}) {
  const settings = normalizeImportOptions(options);
  const safeHtml = sanitizeHtml(html);
  const contentHtml = getContentHtml(safeHtml);
  const title = stripTags((safeHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  const metaDescription = stripTags(
    (
      safeHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      safeHtml.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
      safeHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ||
      []
    )[1] || ""
  );
  const sections = buildSections(contentHtml);
  const headings = sections.map((section) => section.heading);
  const name = chooseName({ title, headings, url });
  const summary = deriveSummary(url, sections, metaDescription, name);
  const facts = deriveFacts(sections, summary);
  const followUps = deriveFollowUps(headings).filter(
    (heading) => normalizeText(heading) !== normalizeText(name)
  );
  const fullText = sections
    .map((section) => `${section.heading}\n${section.paragraphs.join("\n")}`)
    .join("\n\n")
    .trim();
  const chunks = buildChunks(sections, summary);
  const scoringParts = {
    name,
    title: cleanTitle(title),
    summary,
    headings: headings.join(" "),
    paragraphs: sections.map((section) => section.paragraphs.join(" ")).join(" ")
  };
  const agent = inferStrongAgentHint(scoringParts) || scoreAgent(scoringParts);
  const keywords = deriveKeywords({ name, title, url, headings, sections });
  const relatedUrls = extractRelatedUrls(contentHtml, url, settings);

  let images = [];
  if (settings.includeImages && settings.maxImagesPerPage > 0) {
    const imageCandidates = extractImages(contentHtml, url, settings);
    images = [];

    for (const imageCandidate of imageCandidates) {
      const payload = await fetchImageAsDataUri(imageCandidate.sourceUrl, settings);
      if (payload) {
        images.push({
          ...imageCandidate,
          mimeType: payload.mimeType,
          byteLength: payload.byteLength,
          dataUri: payload.dataUri
        });
      }
    }
  }

  return {
    id: slugify(name),
    name,
    agent,
    keywords,
    summary,
    facts,
    followUps,
    sourceUrl: url,
    sourceTitle: cleanTitle(title) || name,
    learnedAt: new Date().toISOString(),
    fullText,
    sections,
    chunks,
    relatedUrls,
    images,
    crawlDepth: Number.isFinite(options.crawlDepth) ? options.crawlDepth : 0,
    crawlParentUrl: options.crawlParentUrl || ""
  };
}

async function fetchDocument(url, options = {}) {
  const cleanUrl = String(url || "").trim();

  if (!cleanUrl) {
    throw new Error("A URL is required.");
  }

  const parsedUrl = new URL(cleanUrl);
  if (!["http:", "https:", "data:"].includes(parsedUrl.protocol)) {
    throw new Error("Only http, https, and data URLs are supported.");
  }

  return fetchText(cleanUrl, normalizeImportOptions(options).requestTimeoutMs);
}

function canonicalizeUrl(url) {
  const parsed = new URL(url);
  parsed.hash = "";

  if ((parsed.protocol === "http:" && parsed.port === "80") || (parsed.protocol === "https:" && parsed.port === "443")) {
    parsed.port = "";
  }

  return parsed.toString();
}

async function importCorpusFromUrl(rootUrl, options = {}) {
  const settings = normalizeImportOptions(options);
  const queue = [
    {
      url: String(rootUrl || "").trim(),
      depth: 0,
      parentUrl: ""
    }
  ];
  const seen = new Set();
  const topics = [];
  const failures = [];

  while (queue.length && topics.length < settings.maxPages) {
    const current = queue.shift();

    if (!current || !current.url) {
      continue;
    }

    let canonicalUrl;
    try {
      canonicalUrl = canonicalizeUrl(current.url);
    } catch (error) {
      failures.push({
        url: current.url,
        error: "Invalid URL."
      });
      continue;
    }

    if (seen.has(canonicalUrl)) {
      continue;
    }

    seen.add(canonicalUrl);

    try {
      const html = await fetchDocument(canonicalUrl, settings);
      const document = await extractDocumentData(html, canonicalUrl, {
        ...settings,
        crawlDepth: current.depth,
        crawlParentUrl: current.parentUrl
      });

      if (!document.name || !document.summary || !document.fullText) {
        throw new Error("AIpedia could not extract enough useful content from that page.");
      }

      const savedTopic = upsertLearnedTopic(document);
      topics.push(savedTopic);

      if (current.depth < settings.maxDepth) {
        document.relatedUrls.forEach((relatedUrl) => {
          if (topics.length + queue.length >= settings.maxPages) {
            return;
          }

          let relatedCanonical;
          try {
            relatedCanonical = canonicalizeUrl(relatedUrl);
          } catch (error) {
            return;
          }

          if (!seen.has(relatedCanonical)) {
            queue.push({
              url: relatedUrl,
              depth: current.depth + 1,
              parentUrl: canonicalUrl
            });
          }
        });
      }
    } catch (error) {
      failures.push({
        url: canonicalUrl,
        error: error.message || "Unknown import error."
      });
    }
  }

  const message = topics.length
    ? topics.length === 1
      ? `Learned ${topics[0].name} from ${new URL(String(rootUrl).trim()).hostname || "the provided URL"}.`
      : `Imported ${topics.length} topics from ${new URL(String(rootUrl).trim()).hostname || "the provided URL"}.`
    : "AIpedia could not import any topics from that URL.";

  return {
    rootUrl: String(rootUrl || "").trim(),
    topics,
    failures,
    visitedCount: seen.size,
    options: settings,
    message
  };
}

async function learnTopicFromUrl(url, options = {}) {
  const result = await importCorpusFromUrl(url, {
    ...options,
    maxPages: 1,
    maxDepth: 0
  });

  if (!result.topics.length) {
    const failure = result.failures[0];
    throw new Error(failure ? failure.error : "AIpedia could not learn from that URL.");
  }

  return {
    topic: result.topics[0],
    message: `Learned ${result.topics[0].name} from ${new URL(String(url).trim()).hostname || "the provided URL"}.`,
    stats: {
      visitedCount: result.visitedCount,
      failureCount: result.failures.length
    }
  };
}

module.exports = {
  DEFAULT_IMPORT_OPTIONS,
  extractDocumentData,
  fetchDocument,
  importCorpusFromUrl,
  learnTopicFromUrl,
  normalizeImportOptions
};
