const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatLog = document.getElementById("chatLog");
const clearChatButton = document.getElementById("clearChatButton");
const sendButton = document.getElementById("sendButton");
const messageTemplate = document.getElementById("messageTemplate");

const learnForm = document.getElementById("learnForm");
const learnUrlInput = document.getElementById("learnUrlInput");
const learnButton = document.getElementById("learnButton");
const learnStatus = document.getElementById("learnStatus");
const learnMaxPagesInput = document.getElementById("learnMaxPagesInput");
const learnMaxDepthInput = document.getElementById("learnMaxDepthInput");
const learnIncludeImagesInput = document.getElementById("learnIncludeImagesInput");

const topicSearchInput = document.getElementById("topicSearchInput");
const topicSortSelect = document.getElementById("topicSortSelect");
const topicAgentFilters = document.getElementById("topicAgentFilters");
const learnedTopicsList = document.getElementById("learnedTopicsList");
const topicCount = document.getElementById("topicCount");
const corpusStats = document.getElementById("corpusStats");
const topicResultMeta = document.getElementById("topicResultMeta");
const loadMoreTopicsButton = document.getElementById("loadMoreTopicsButton");
const libraryCard = document.getElementById("libraryCard");
const libraryChrome = document.getElementById("libraryChrome");
const libraryEmptyState = document.getElementById("libraryEmptyState");

const topicPreviewModal = document.getElementById("topicPreviewModal");
const closeTopicPreviewButton = document.getElementById("closeTopicPreviewButton");
const topicPreviewTitle = document.getElementById("topicPreviewTitle");
const topicPreviewMeta = document.getElementById("topicPreviewMeta");
const topicPreviewSummary = document.getElementById("topicPreviewSummary");
const topicPreviewChunkCount = document.getElementById("topicPreviewChunkCount");
const topicPreviewImageCount = document.getElementById("topicPreviewImageCount");
const topicPreviewLinkCount = document.getElementById("topicPreviewLinkCount");
const topicPreviewFacts = document.getElementById("topicPreviewFacts");
const topicPreviewFollowUps = document.getElementById("topicPreviewFollowUps");
const askTopicButton = document.getElementById("askTopicButton");
const topicSourceLink = document.getElementById("topicSourceLink");

const conversation = [];
const MAX_TEXTAREA_HEIGHT = 220;
const TOPIC_PAGE_SIZE = 18;
const SEARCH_DEBOUNCE_MS = 220;

const libraryState = {
  query: "",
  agent: "all",
  sort: "name",
  offset: 0,
  total: 0,
  hasMore: false,
  loading: false,
  error: "",
  requestId: 0,
  topics: [],
  previewCache: new Map(),
  activeTopicId: null
};

let isSending = false;
let isLearning = false;
let topicSearchDebounceId = null;

function hasElement(node) {
  return Boolean(node);
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function formatSourceHost(sourceUrl) {
  try {
    return new URL(sourceUrl).hostname || sourceUrl;
  } catch (error) {
    return sourceUrl || "Unknown source";
  }
}

function formatSavedAt(value) {
  if (!value) {
    return "Saved recently";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Saved recently";
  }

  return `Saved ${date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  })}`;
}

function getAgentTone(agent) {
  const tones = {
    general: "general",
    animal: "animal",
    insect: "insect",
    fish: "fish",
    wildlife: "wildlife"
  };

  return tones[agent] || "wildlife";
}

function getEffectiveTopicSort() {
  return libraryState.sort;
}

function getSortLabel(sort) {
  const labels = {
    recent: "newest first",
    relevance: "best match",
    name: "name A-Z",
    chunks: "most chunks",
    images: "most images",
    links: "most links"
  };

  return labels[sort] || "newest first";
}

function buildTopicPrompt(topicName, followUp) {
  const normalizedFollowUp = String(followUp || "").trim();

  if (!normalizedFollowUp) {
    return `Tell me about ${topicName}.`;
  }

  if (/^(what|why|how|when|where|who)\b/i.test(normalizedFollowUp)) {
    return normalizedFollowUp;
  }

  return `Explain ${normalizedFollowUp} for ${topicName}.`;
}

function autoResizeComposer() {
  messageInput.style.height = "auto";

  const nextHeight = Math.min(Math.max(messageInput.scrollHeight, 88), MAX_TEXTAREA_HEIGHT);
  messageInput.style.height = `${nextHeight}px`;
  messageInput.style.overflowY = messageInput.scrollHeight > MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
}

function updateSendButtonState() {
  if (!hasElement(sendButton) || !hasElement(messageInput)) {
    return;
  }

  sendButton.disabled = isSending || !messageInput.value.trim();
  sendButton.textContent = isSending ? "Sending..." : "Send";
}

function updateLearnButtonState() {
  if (!hasElement(learnButton) || !hasElement(learnUrlInput)) {
    return;
  }

  learnButton.disabled = isLearning || !learnUrlInput.value.trim();
  learnButton.textContent = isLearning ? "Learning..." : "Learn URL";
}

function updateLoadMoreButton() {
  if (!hasElement(loadMoreTopicsButton)) {
    return;
  }

  const remaining = Math.max(libraryState.total - libraryState.topics.length, 0);

  if (!libraryState.hasMore || !libraryState.topics.length) {
    loadMoreTopicsButton.classList.add("hidden");
    loadMoreTopicsButton.disabled = true;
    loadMoreTopicsButton.textContent = "Load more topics";
    return;
  }

  loadMoreTopicsButton.classList.remove("hidden");
  loadMoreTopicsButton.disabled = libraryState.loading;
  loadMoreTopicsButton.textContent = libraryState.loading
    ? "Loading..."
    : remaining > 0
      ? `Load more topics (${formatNumber(remaining)} left)`
      : "Load more topics";
}

function setLearnStatus(message, tone = "neutral") {
  if (!hasElement(learnStatus)) {
    return;
  }

  learnStatus.textContent = message;
  learnStatus.dataset.tone = tone;
}

function renderCorpusStats(corpus) {
  if (!hasElement(corpusStats)) {
    return;
  }

  const chunkTotal = corpus && typeof corpus.totalChunks === "number" ? corpus.totalChunks : 0;
  const imageTotal = corpus && typeof corpus.totalImages === "number" ? corpus.totalImages : 0;
  const linkTotal = corpus && typeof corpus.totalRelatedUrls === "number" ? corpus.totalRelatedUrls : 0;

  corpusStats.textContent = `${formatNumber(chunkTotal)} chunks indexed · ${formatNumber(imageTotal)} images stored · ${formatNumber(linkTotal)} related links`;
}

function renderMessage({ role, content, agentLabel, modeLabel, images = [] }) {
  const fragment = messageTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".message");
  const roleElement = fragment.querySelector(".message-role");
  const agentElement = fragment.querySelector(".message-agent");
  const modeElement = fragment.querySelector(".message-mode");
  const contentElement = fragment.querySelector(".message-content");
  const galleryElement = fragment.querySelector(".message-gallery");

  article.classList.add(role);
  roleElement.textContent = role === "user" ? "You" : "AIpedia";
  agentElement.textContent = agentLabel || (role === "assistant" ? "Coordinator" : "Question");

  if (modeLabel) {
    modeElement.textContent = modeLabel;
    modeElement.classList.remove("hidden");
  } else {
    modeElement.textContent = "";
    modeElement.classList.add("hidden");
  }

  contentElement.textContent = content;
  galleryElement.innerHTML = "";

  if (Array.isArray(images) && images.length) {
    galleryElement.classList.remove("hidden");

    images.forEach((image) => {
      const figure = document.createElement("figure");
      figure.className = "message-image-card";

      const img = document.createElement("img");
      img.className = "message-image";
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = image.alt || "Stored topic image";
      img.src = image.src;
      img.addEventListener("error", () => {
        if (!img.dataset.fallbackTried && image.sourceUrl && img.src !== image.sourceUrl) {
          img.dataset.fallbackTried = "true";
          img.src = image.sourceUrl;
          return;
        }

        figure.classList.add("is-broken");
      });

      const caption = document.createElement("figcaption");
      caption.className = "message-image-caption";

      if (image.sourceUrl) {
        const sourceLink = document.createElement("a");
        sourceLink.href = image.sourceUrl;
        sourceLink.target = "_blank";
        sourceLink.rel = "noreferrer";
        sourceLink.textContent = image.alt || `${image.topicName || "Topic"} image`;
        caption.appendChild(sourceLink);
      } else {
        caption.textContent = image.alt || `${image.topicName || "Topic"} image`;
      }

      figure.appendChild(img);
      figure.appendChild(caption);
      galleryElement.appendChild(figure);
    });
  } else {
    galleryElement.classList.add("hidden");
  }

  chatLog.appendChild(fragment);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function clearChatLog() {
  chatLog.innerHTML = "";
}

function renderTopicSkeletons(count = 6) {
  if (!hasElement(learnedTopicsList)) {
    return;
  }

  learnedTopicsList.innerHTML = "";

  for (let index = 0; index < count; index += 1) {
    const skeleton = document.createElement("div");
    skeleton.className = "topic-card topic-card-skeleton";
    skeleton.innerHTML = `
      <div class="skeleton-line skeleton-title"></div>
      <div class="skeleton-line skeleton-body"></div>
      <div class="skeleton-line skeleton-body short"></div>
      <div class="skeleton-chip-row">
        <span class="skeleton-chip"></span>
        <span class="skeleton-chip"></span>
      </div>
    `;
    learnedTopicsList.appendChild(skeleton);
  }
}

function updateTopicSelection() {
  if (!hasElement(learnedTopicsList)) {
    return;
  }

  const cards = learnedTopicsList.querySelectorAll(".topic-card[data-topic-id]");
  cards.forEach((card) => {
    card.classList.toggle("active", card.dataset.topicId === libraryState.activeTopicId);
  });
}

function renderTopicFilters(facets) {
  if (!hasElement(topicAgentFilters)) {
    return;
  }

  topicAgentFilters.innerHTML = "";

  (Array.isArray(facets) ? facets : []).forEach((facet) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `filter-chip${facet.id === libraryState.agent ? " active" : ""}`;
    button.dataset.agent = facet.id;
    button.textContent = `${facet.label} (${formatNumber(facet.count)})`;
    button.disabled = libraryState.loading;
    topicAgentFilters.appendChild(button);
  });
}

function renderTopicCount(total) {
  if (!hasElement(topicCount)) {
    return;
  }

  topicCount.textContent = `${formatNumber(total)} topic${Number(total) === 1 ? "" : "s"}`;
}

function updateLibraryPanelState() {
  const hasSavedTopics = libraryState.total > 0 || libraryState.topics.length > 0;
  const showEmptyState =
    !libraryState.loading &&
    !libraryState.error &&
    !libraryState.query &&
    !hasSavedTopics;

  if (hasElement(libraryChrome)) {
    libraryChrome.classList.toggle("hidden", showEmptyState);
  }

  if (hasElement(libraryEmptyState)) {
    libraryEmptyState.classList.toggle("hidden", !showEmptyState);
  }

  if (hasElement(learnedTopicsList)) {
    learnedTopicsList.classList.toggle("hidden", showEmptyState);
  }

  if (hasElement(libraryCard)) {
    libraryCard.classList.toggle("library-card-empty", showEmptyState);
  }
}

function renderTopicResultMeta() {
  if (!hasElement(topicResultMeta)) {
    return;
  }

  if (libraryState.error) {
    topicResultMeta.textContent = libraryState.error;
    return;
  }

  if (libraryState.loading && !libraryState.topics.length) {
    topicResultMeta.textContent = "Loading saved topics...";
    return;
  }

  if (!libraryState.total) {
    topicResultMeta.textContent = libraryState.query
      ? `No topics matched "${libraryState.query}".`
      : "No topics saved yet. Learn a URL to start building the library.";
    return;
  }

  const base = `Showing ${formatNumber(libraryState.topics.length)} of ${formatNumber(libraryState.total)} topics`;
  const parts = [base];

  if (libraryState.query) {
    parts.push(`matching "${libraryState.query}"`);
  }

  if (libraryState.agent !== "all") {
    const activeFilter = topicAgentFilters.querySelector(`[data-agent="${libraryState.agent}"]`);
    if (activeFilter) {
      parts.push(`filtered to ${activeFilter.textContent.replace(/\s*\(\d+\)$/, "")}`);
    }
  }

  parts.push(`sorted by ${getSortLabel(getEffectiveTopicSort())}`);
  topicResultMeta.textContent = parts.join(" · ");
}

function createTopicStat(text) {
  const chip = document.createElement("span");
  chip.className = "topic-stat-pill";
  chip.textContent = text;
  return chip;
}

function createTopicKeyword(keyword) {
  const chip = document.createElement("span");
  chip.className = "topic-keyword";
  chip.textContent = keyword;
  return chip;
}

function buildTopicCard(topic) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = `topic-card${topic.id === libraryState.activeTopicId ? " active" : ""}`;
  card.dataset.topicId = topic.id;
  card.setAttribute("aria-label", `Open preview for ${topic.name}`);

  const headingRow = document.createElement("div");
  headingRow.className = "topic-card-head";

  const titleWrap = document.createElement("div");
  titleWrap.className = "topic-card-title-wrap";

  const title = document.createElement("h3");
  title.className = "learned-topic-name";
  title.textContent = topic.name;

  const source = document.createElement("p");
  source.className = "topic-source";
  source.textContent = `${topic.agentLabel || "Knowledge Agent"} · ${formatSourceHost(topic.sourceUrl)}`;

  titleWrap.appendChild(title);
  titleWrap.appendChild(source);

  const badge = document.createElement("span");
  badge.className = `agent-badge tone-${getAgentTone(topic.agent)}`;
  badge.textContent = topic.agentLabel || "Agent";

  headingRow.appendChild(titleWrap);
  headingRow.appendChild(badge);

  const summary = document.createElement("p");
  summary.className = "topic-summary";
  summary.textContent = topic.summary || "No summary stored yet.";

  const statsRow = document.createElement("div");
  statsRow.className = "topic-stat-row";
  statsRow.appendChild(createTopicStat(`${formatNumber(topic.chunkCount || 0)} chunks`));
  statsRow.appendChild(createTopicStat(`${formatNumber(topic.imageCount || 0)} images`));
  statsRow.appendChild(createTopicStat(`${formatNumber(topic.relatedUrlCount || 0)} links`));

  const keywords = document.createElement("div");
  keywords.className = "topic-keyword-row";
  (Array.isArray(topic.keywords) ? topic.keywords.slice(0, 3) : []).forEach((keyword) => {
    keywords.appendChild(createTopicKeyword(keyword));
  });

  const footer = document.createElement("div");
  footer.className = "topic-card-footer";

  const savedAt = document.createElement("p");
  savedAt.className = "learned-topic-date";
  savedAt.textContent = formatSavedAt(topic.learnedAt);

  const previewHint = document.createElement("span");
  previewHint.className = "preview-hint";
  previewHint.textContent = "Preview";

  footer.appendChild(savedAt);
  footer.appendChild(previewHint);

  card.appendChild(headingRow);
  card.appendChild(summary);
  card.appendChild(statsRow);
  if (keywords.childNodes.length) {
    card.appendChild(keywords);
  }
  card.appendChild(footer);

  return card;
}

function renderLearnedTopics(topics, { append = false } = {}) {
  if (!hasElement(learnedTopicsList)) {
    return;
  }

  if (!append) {
    learnedTopicsList.innerHTML = "";
  }

  if (!libraryState.loading && !libraryState.topics.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "learn-empty";
    emptyState.textContent = libraryState.query
      ? `No topics matched "${libraryState.query}". Try a broader search or switch agent filters.`
      : "No learned topics yet. Add a URL to teach AIpedia something new.";
    learnedTopicsList.appendChild(emptyState);
    updateLibraryPanelState();
    return;
  }

  const fragment = document.createDocumentFragment();
  (Array.isArray(topics) ? topics : []).forEach((topic) => {
    fragment.appendChild(buildTopicCard(topic));
  });
  learnedTopicsList.appendChild(fragment);
  updateTopicSelection();
  updateLibraryPanelState();
}

function setLibraryLoading(isLoading, { append = false } = {}) {
  libraryState.loading = isLoading;

  if (hasElement(topicSortSelect)) {
    topicSortSelect.disabled = isLoading;
  }

  if (hasElement(loadMoreTopicsButton)) {
    loadMoreTopicsButton.disabled = isLoading;
  }

  if (hasElement(topicAgentFilters)) {
    topicAgentFilters.querySelectorAll("button").forEach((button) => {
      button.disabled = isLoading;
    });
  }

  if (isLoading && !append && !libraryState.topics.length) {
    renderTopicSkeletons();
  }

  updateLoadMoreButton();
  renderTopicResultMeta();
  updateLibraryPanelState();
}

function buildTopicsUrl(offset) {
  const params = new URLSearchParams();
  const effectiveSort = getEffectiveTopicSort();

  params.set("limit", String(TOPIC_PAGE_SIZE));
  params.set("offset", String(offset));
  params.set("sort", effectiveSort);

  if (libraryState.query) {
    params.set("q", libraryState.query);
  }

  if (libraryState.agent && libraryState.agent !== "all") {
    params.set("agent", libraryState.agent);
  }

  return `/api/topics?${params.toString()}`;
}

async function fetchTopics({ append = false } = {}) {
  const requestId = libraryState.requestId + 1;
  const offset = append ? libraryState.offset : 0;

  libraryState.requestId = requestId;
  libraryState.error = "";
  if (!append) {
    libraryState.offset = 0;
    libraryState.hasMore = false;
    libraryState.topics = [];
  }

  setLibraryLoading(true, { append });

  try {
    const response = await fetch(buildTopicsUrl(offset));
    const data = await response.json();

    if (requestId !== libraryState.requestId) {
      return;
    }

    if (!response.ok) {
      throw new Error(data.error || "Could not load learned topics.");
    }

    const nextTopics = Array.isArray(data.topics) ? data.topics : [];
    libraryState.topics = append ? libraryState.topics.concat(nextTopics) : nextTopics;
    libraryState.offset = offset + nextTopics.length;
    libraryState.total = Number.isFinite(data.total) ? Number(data.total) : libraryState.topics.length;
    libraryState.hasMore = Boolean(data.hasMore);

    renderTopicCount(libraryState.total);
    renderCorpusStats(data.corpus || null);
    renderTopicFilters(data.facets && Array.isArray(data.facets.agents) ? data.facets.agents : []);
    renderLearnedTopics(nextTopics, { append });
    renderTopicResultMeta();
    updateLoadMoreButton();
  } catch (error) {
    if (requestId !== libraryState.requestId) {
      return;
    }

    libraryState.topics = [];
    libraryState.total = 0;
    libraryState.hasMore = false;
    libraryState.error = error.message || "Could not load learned topics.";
    renderTopicCount(0);
    renderCorpusStats(null);
    topicAgentFilters.innerHTML = "";
    learnedTopicsList.innerHTML = "";

    const errorState = document.createElement("p");
    errorState.className = "learn-empty";
    errorState.textContent = libraryState.error;
    learnedTopicsList.appendChild(errorState);
    renderTopicResultMeta();
    updateLoadMoreButton();
  } finally {
    if (requestId === libraryState.requestId) {
      setLibraryLoading(false, { append });
    }
  }
}

function openTopicPreviewShell() {
  topicPreviewModal.classList.remove("hidden");
  topicPreviewModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeTopicPreview() {
  topicPreviewModal.classList.add("hidden");
  topicPreviewModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

function renderTopicPreviewLoading(topicName) {
  openTopicPreviewShell();
  topicPreviewTitle.textContent = topicName || "Loading topic...";
  topicPreviewMeta.textContent = "Fetching the saved document for this topic.";
  topicPreviewSummary.textContent = "";
  topicPreviewChunkCount.textContent = "0";
  topicPreviewImageCount.textContent = "0";
  topicPreviewLinkCount.textContent = "0";
  topicPreviewFacts.innerHTML = '<p class="topic-preview-empty">Loading preview details...</p>';
  topicPreviewFollowUps.innerHTML = "";
  askTopicButton.disabled = true;
  askTopicButton.textContent = "Ask in chat";
  delete askTopicButton.dataset.prompt;
  topicSourceLink.classList.add("hidden");
}

function renderTopicPreview(document) {
  libraryState.previewCache.set(document.id, document);
  libraryState.activeTopicId = document.id;
  updateTopicSelection();
  openTopicPreviewShell();

  topicPreviewTitle.textContent = document.name || "Saved topic";
  topicPreviewMeta.textContent = [
    document.agent ? `${document.agent[0].toUpperCase()}${document.agent.slice(1)} Agent` : "Knowledge Agent",
    formatSourceHost(document.sourceUrl),
    formatSavedAt(document.learnedAt).replace(/^Saved\s+/i, "")
  ]
    .filter(Boolean)
    .join(" · ");
  topicPreviewSummary.textContent = document.summary || "No summary stored yet for this topic.";
  topicPreviewChunkCount.textContent = formatNumber(Array.isArray(document.chunks) ? document.chunks.length : 0);
  topicPreviewImageCount.textContent = formatNumber(Array.isArray(document.images) ? document.images.length : 0);
  topicPreviewLinkCount.textContent = formatNumber(Array.isArray(document.relatedUrls) ? document.relatedUrls.length : 0);

  const facts = Array.isArray(document.facts) ? document.facts.slice(0, 6) : [];
  topicPreviewFacts.innerHTML = "";
  if (!facts.length) {
    topicPreviewFacts.innerHTML = '<p class="topic-preview-empty">No key facts were stored for this topic yet.</p>';
  } else {
    const factList = document.createElement("ul");
    factList.className = "topic-fact-list";
    facts.forEach((fact) => {
      const item = document.createElement("li");
      item.textContent = fact;
      factList.appendChild(item);
    });
    topicPreviewFacts.appendChild(factList);
  }

  const followUps = Array.isArray(document.followUps) ? document.followUps.slice(0, 6) : [];
  topicPreviewFollowUps.innerHTML = "";
  if (!followUps.length) {
    topicPreviewFollowUps.innerHTML = '<p class="topic-preview-empty">No follow-up prompts were stored for this topic yet.</p>';
  } else {
    followUps.forEach((followUp) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "topic-prompt-chip";
      button.dataset.prompt = buildTopicPrompt(document.name, followUp);
      button.textContent = followUp;
      topicPreviewFollowUps.appendChild(button);
    });
  }

  askTopicButton.disabled = false;
  askTopicButton.textContent = `Ask about ${document.name}`;
  askTopicButton.dataset.prompt = `Tell me about ${document.name}.`;

  if (document.sourceUrl) {
    topicSourceLink.href = document.sourceUrl;
    topicSourceLink.classList.remove("hidden");
  } else {
    topicSourceLink.classList.add("hidden");
  }
}

async function openTopicPreview(topicId, fallbackTopicName = "") {
  if (!topicId) {
    return;
  }

  libraryState.activeTopicId = topicId;
  updateTopicSelection();

  const cached = libraryState.previewCache.get(topicId);
  if (cached) {
    renderTopicPreview(cached);
    return;
  }

  renderTopicPreviewLoading(fallbackTopicName);

  try {
    const response = await fetch(`/api/topics/${encodeURIComponent(topicId)}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load the topic preview.");
    }

    renderTopicPreview(data);
  } catch (error) {
    openTopicPreviewShell();
    topicPreviewTitle.textContent = fallbackTopicName || "Could not load topic";
    topicPreviewMeta.textContent = "Preview unavailable";
    topicPreviewSummary.textContent = error.message || "Could not load the topic preview.";
    topicPreviewChunkCount.textContent = "0";
    topicPreviewImageCount.textContent = "0";
    topicPreviewLinkCount.textContent = "0";
    topicPreviewFacts.innerHTML = '<p class="topic-preview-empty">Try again in a moment.</p>';
    topicPreviewFollowUps.innerHTML = "";
    askTopicButton.disabled = true;
    askTopicButton.textContent = "Ask in chat";
    delete askTopicButton.dataset.prompt;
    topicSourceLink.classList.add("hidden");
  }
}

function scheduleTopicRefresh() {
  clearTimeout(topicSearchDebounceId);
  topicSearchDebounceId = setTimeout(() => {
    const nextQuery = topicSearchInput.value.trim();

    if (nextQuery && libraryState.sort === "name") {
      libraryState.sort = "relevance";
      topicSortSelect.value = "relevance";
    } else if (!nextQuery && libraryState.sort === "relevance") {
      libraryState.sort = "name";
      topicSortSelect.value = "name";
    }

    libraryState.query = nextQuery;
    fetchTopics();
  }, SEARCH_DEBOUNCE_MS);
}

async function sendMessage(message) {
  isSending = true;
  updateSendButtonState();

  renderMessage({
    role: "user",
    content: message,
    agentLabel: "Question"
  });

  conversation.push({
    role: "user",
    content: message
  });

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message,
        history: conversation
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not get a reply from AIpedia.");
    }

    renderMessage({
      role: "assistant",
      content: data.reply,
      agentLabel: data.agent ? data.agent.label : "Coordinator",
      images: Array.isArray(data.images) ? data.images : [],
      modeLabel:
        data.mode === "research"
          ? "Web research"
          : data.mode === "ollama"
          ? "Ollama reply"
          : data.mode === "learn"
            ? "Learned from URL"
            : "Built-in mode"
    });

    conversation.push({
      role: "assistant",
      content: data.reply
    });

    if (data.health && data.health.corpus) {
      renderCorpusStats(data.health.corpus);
    }

    if (data.mode === "learn") {
      await fetchTopics();
    }
  } catch (error) {
    renderMessage({
      role: "assistant",
      agentLabel: "System",
      content: error.message || "Something went wrong."
    });
  } finally {
    isSending = false;
    updateSendButtonState();
    autoResizeComposer();
    messageInput.focus();
  }
}

learnForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = learnUrlInput.value.trim();

  if (!url) {
    return;
  }

  isLearning = true;
  updateLearnButtonState();
  setLearnStatus("Importing page data...", "busy");

  try {
    const response = await fetch("/api/learn", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        url,
        maxPages: Number(learnMaxPagesInput.value || 1),
        maxDepth: Number(learnMaxDepthInput.value || 0),
        includeImages: learnIncludeImagesInput.checked
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AIpedia could not learn from that URL.");
    }

    const importedTopics = Array.isArray(data.topics)
      ? data.topics.length
      : data.topic
        ? 1
        : 0;
    const failureCount = Array.isArray(data.failures) ? data.failures.length : 0;
    const summaryLine = data.message || "AIpedia imported new data.";
    const detailLine =
      importedTopics > 1
        ? `${importedTopics} topics saved${failureCount ? ` · ${failureCount} failures` : ""}.`
        : importedTopics === 1
          ? `1 topic saved${failureCount ? ` · ${failureCount} failures` : ""}.`
          : failureCount
            ? `${failureCount} failures during import.`
            : "";

    setLearnStatus(
      [summaryLine, detailLine].filter(Boolean).join(" "),
      failureCount ? "error" : "success"
    );

    learnUrlInput.value = "";
    updateLearnButtonState();

    if (data.corpus) {
      renderCorpusStats(data.corpus);
    }

    await fetchTopics();
  } catch (error) {
    setLearnStatus(error.message || "AIpedia could not learn from that URL.", "error");
  } finally {
    isLearning = false;
    updateLearnButtonState();
    learnUrlInput.focus();
  }
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();

  if (!message || isSending) {
    return;
  }

  messageInput.value = "";
  autoResizeComposer();
  updateSendButtonState();
  await sendMessage(message);
});

clearChatButton.addEventListener("click", () => {
  conversation.length = 0;
  clearChatLog();
  messageInput.value = "";
  autoResizeComposer();
  updateSendButtonState();
  messageInput.focus();
});

messageInput.addEventListener("input", () => {
  autoResizeComposer();
  updateSendButtonState();
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !isSending) {
    event.preventDefault();
    if (typeof chatForm.requestSubmit === "function") {
      chatForm.requestSubmit();
    } else {
      chatForm.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  }
});

learnUrlInput.addEventListener("input", () => {
  updateLearnButtonState();
});

topicSearchInput.addEventListener("input", () => {
  scheduleTopicRefresh();
});

topicSortSelect.addEventListener("change", () => {
  let nextSort = topicSortSelect.value || "name";

  if (!libraryState.query && nextSort === "relevance") {
    nextSort = "name";
    topicSortSelect.value = "name";
  }

  libraryState.sort = nextSort;
  fetchTopics();
});

topicAgentFilters.addEventListener("click", (event) => {
  const target = event.target.closest("button[data-agent]");
  if (!target || libraryState.loading) {
    return;
  }

  const nextAgent = target.dataset.agent || "all";
  if (nextAgent === libraryState.agent) {
    return;
  }

  libraryState.agent = nextAgent;
  fetchTopics();
});

learnedTopicsList.addEventListener("click", (event) => {
  const card = event.target.closest(".topic-card[data-topic-id]");
  if (!card) {
    return;
  }

  const topic = libraryState.topics.find((item) => item.id === card.dataset.topicId);
  openTopicPreview(card.dataset.topicId, topic ? topic.name : "");
});

loadMoreTopicsButton.addEventListener("click", async () => {
  if (libraryState.loading || !libraryState.hasMore) {
    return;
  }

  await fetchTopics({ append: true });
});

askTopicButton.addEventListener("click", async () => {
  const prompt = askTopicButton.dataset.prompt;
  if (!prompt || isSending) {
    return;
  }

  closeTopicPreview();
  await sendMessage(prompt);
});

topicPreviewFollowUps.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-prompt]");
  if (!button || isSending) {
    return;
  }

  closeTopicPreview();
  await sendMessage(button.dataset.prompt);
});

closeTopicPreviewButton.addEventListener("click", () => {
  closeTopicPreview();
});

topicPreviewModal.addEventListener("click", (event) => {
  if (event.target instanceof HTMLElement && event.target.hasAttribute("data-topic-close")) {
    closeTopicPreview();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !topicPreviewModal.classList.contains("hidden")) {
    closeTopicPreview();
  }
});

clearChatLog();
autoResizeComposer();
updateSendButtonState();
updateLearnButtonState();
topicSortSelect.value = libraryState.sort;
fetchTopics();
