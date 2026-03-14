const SITE_NAME = "Wildpedia AI";
const SITE_TITLE = "Wildpedia AI - Local Wildlife Assistant for Animals, Species, and Ecosystems";
const SITE_DESCRIPTION =
  "Wildpedia AI is a wildlife AI chatbot for animals, insects, fish, species, ecosystems, and conservation. Ask questions, learn from URLs, and explore nature with a local AI-powered wildlife knowledge assistant.";
const DEFAULT_SITE_URL = "https://wildpedia.ai";
const DEFAULT_LOCALE = "en_US";
const THEME_COLOR = "#214e34";
const SOCIAL_IMAGE_PATH = "/og-image.svg";
const FAVICON_PATH = "/favicon.svg";

const SITE_KEYWORDS = [
  "wildlife ai",
  "wildlife chatbot",
  "animal ai chatbot",
  "species ai assistant",
  "local llm wildlife assistant",
  "ollama wildlife chatbot",
  "animal facts ai",
  "ecosystem chatbot",
  "wildlife learning assistant",
  "nature education ai"
].join(", ");

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeBaseUrl(url) {
  return String(url || "")
    .trim()
    .replace(/\/+$/, "");
}

function resolveBaseUrl(request) {
  const configured = normalizeBaseUrl(process.env.SITE_URL);
  if (configured) {
    return configured;
  }

  const forwardedProto = request.headers["x-forwarded-proto"];
  const protocol =
    typeof forwardedProto === "string" && forwardedProto.trim()
      ? forwardedProto.split(",")[0].trim()
      : request.socket && request.socket.encrypted
        ? "https"
        : "http";
  const forwardedHost = request.headers["x-forwarded-host"];
  const host =
    (typeof forwardedHost === "string" && forwardedHost.trim()) ||
    request.headers.host ||
    DEFAULT_SITE_URL.replace(/^https?:\/\//, "");

  return `${protocol}://${host}`;
}

function buildPageUrl(baseUrl, pathname) {
  const normalizedPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  return new URL(normalizedPath, `${baseUrl}/`).toString();
}

function buildStructuredData(baseUrl) {
  const websiteUrl = buildPageUrl(baseUrl, "/");
  const socialImageUrl = buildPageUrl(baseUrl, SOCIAL_IMAGE_PATH);

  return JSON.stringify(
    [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: SITE_NAME,
        url: websiteUrl,
        description: SITE_DESCRIPTION,
        inLanguage: "en-US"
      },
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: SITE_NAME,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web Browser",
        url: websiteUrl,
        image: socialImageUrl,
        description: SITE_DESCRIPTION,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD"
        },
        featureList: [
          "Wildlife question answering",
          "Animals, insects, fish, species, and ecosystem coverage",
          "Agent-based routing by topic",
          "Learn new topics from URLs",
          "Optional Ollama integration for local model responses"
        ]
      }
    ],
    null,
    2
  );
}

function buildTemplateData(request, pathname) {
  const baseUrl = resolveBaseUrl(request);
  const canonicalUrl = buildPageUrl(baseUrl, pathname);
  const websiteUrl = buildPageUrl(baseUrl, "/");
  const socialImageUrl = buildPageUrl(baseUrl, SOCIAL_IMAGE_PATH);
  const faviconUrl = buildPageUrl(baseUrl, FAVICON_PATH);

  return {
    SITE_NAME,
    SITE_TITLE,
    SITE_DESCRIPTION,
    SITE_KEYWORDS,
    SITE_URL: websiteUrl.replace(/\/$/, ""),
    CANONICAL_URL: canonicalUrl,
    OG_IMAGE_URL: socialImageUrl,
    FAVICON_URL: faviconUrl,
    DEFAULT_LOCALE,
    THEME_COLOR,
    STRUCTURED_DATA: buildStructuredData(baseUrl)
  };
}

function applyTemplate(content, data, options = {}) {
  const shouldEscape = options.escapeHtml !== false;

  return Object.entries(data).reduce((output, [key, value]) => {
    const replacement =
      key === "STRUCTURED_DATA" || !shouldEscape
        ? String(value)
        : escapeHtml(String(value));
    return output.replaceAll(`__${key}__`, replacement);
  }, content);
}

function buildSecurityHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
  };
}

module.exports = {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  applyTemplate,
  buildSecurityHeaders,
  buildTemplateData
};
