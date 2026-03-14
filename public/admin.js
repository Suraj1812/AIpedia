const adminLoginForm = document.getElementById("adminLoginForm");
const adminIdInput = document.getElementById("adminIdInput");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminLoginButton = document.getElementById("adminLoginButton");
const adminAuthMessage = document.getElementById("adminAuthMessage");
const adminControlCard = document.getElementById("adminControlCard");
const adminSessionId = document.getElementById("adminSessionId");
const adminSessionExpiry = document.getElementById("adminSessionExpiry");
const adminTopicCount = document.getElementById("adminTopicCount");
const adminChunkCount = document.getElementById("adminChunkCount");
const adminImageCount = document.getElementById("adminImageCount");
const adminLinkCount = document.getElementById("adminLinkCount");
const adminLogoutButton = document.getElementById("adminLogoutButton");
const adminLearnCard = document.getElementById("adminLearnCard");
const adminLearnForm = document.getElementById("adminLearnForm");
const adminLearnUrlInput = document.getElementById("adminLearnUrlInput");
const adminLearnButton = document.getElementById("adminLearnButton");
const adminLearnStatus = document.getElementById("adminLearnStatus");
const adminLearnMaxPagesInput = document.getElementById("adminLearnMaxPagesInput");
const adminLearnMaxDepthInput = document.getElementById("adminLearnMaxDepthInput");
const adminLearnIncludeImagesInput = document.getElementById("adminLearnIncludeImagesInput");
const adminLibraryCard = document.getElementById("adminLibraryCard");
const adminLibraryEmptyState = document.getElementById("adminLibraryEmptyState");
const adminLearnedTopicsList = document.getElementById("adminLearnedTopicsList");
const adminStageBadge = document.getElementById("adminStageBadge");
const adminStageLock = document.getElementById("adminStageLock");
const adminStageGrid = document.getElementById("adminStageGrid");
const adminPreviewFrame = document.getElementById("adminPreviewFrame");
const refreshPreviewButton = document.getElementById("refreshPreviewButton");
const adminChatLog = document.getElementById("adminChatLog");
const adminChatForm = document.getElementById("adminChatForm");
const adminMessageInput = document.getElementById("adminMessageInput");
const adminSendButton = document.getElementById("adminSendButton");
const adminClearChatButton = document.getElementById("adminClearChatButton");
const adminMessageTemplate = document.getElementById("adminMessageTemplate");
const adminTopicPreviewModal = document.getElementById("adminTopicPreviewModal");
const closeAdminTopicPreviewButton = document.getElementById("closeAdminTopicPreviewButton");
const adminTopicPreviewTitle = document.getElementById("adminTopicPreviewTitle");
const adminTopicPreviewMeta = document.getElementById("adminTopicPreviewMeta");
const adminTopicPreviewSummary = document.getElementById("adminTopicPreviewSummary");
const adminTopicPreviewChunkCount = document.getElementById("adminTopicPreviewChunkCount");
const adminTopicPreviewImageCount = document.getElementById("adminTopicPreviewImageCount");
const adminTopicPreviewLinkCount = document.getElementById("adminTopicPreviewLinkCount");
const adminTopicPreviewFacts = document.getElementById("adminTopicPreviewFacts");
const adminTopicPreviewFollowUps = document.getElementById("adminTopicPreviewFollowUps");
const adminAskTopicButton = document.getElementById("adminAskTopicButton");
const adminTopicSourceLink = document.getElementById("adminTopicSourceLink");

const adminConversation = [];
const ADMIN_MAX_TEXTAREA_HEIGHT = 220;
const ADMIN_TOPIC_PAGE_SIZE = 200;

const adminLibraryState = {
  loading: false,
  error: "",
  requestId: 0,
  topics: [],
  previewCache: new Map(),
  activeTopicId: null
};

let adminAuthenticated = false;
let adminSending = false;
let adminLoggingIn = false;
let adminLearning = false;

function hasElement(node) {
  return Boolean(node);
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function formatDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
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

function autoResizeAdminComposer() {
  adminMessageInput.style.height = "auto";

  const nextHeight = Math.min(
    Math.max(adminMessageInput.scrollHeight, 88),
    ADMIN_MAX_TEXTAREA_HEIGHT
  );
  adminMessageInput.style.height = `${nextHeight}px`;
  adminMessageInput.style.overflowY =
    adminMessageInput.scrollHeight > ADMIN_MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
}

function updateAdminSendButtonState() {
  adminSendButton.disabled =
    adminSending || !adminAuthenticated || !adminMessageInput.value.trim();
  adminSendButton.textContent = adminSending ? "Sending..." : "Send";
}

function updateAdminLoginButtonState() {
  adminLoginButton.disabled =
    adminLoggingIn || !adminIdInput.value.trim() || !adminPasswordInput.value;
  adminLoginButton.textContent = adminLoggingIn ? "Unlocking..." : "Unlock admin";
}

function updateAdminLearnButtonState() {
  if (!hasElement(adminLearnButton) || !hasElement(adminLearnUrlInput)) {
    return;
  }

  adminLearnButton.disabled = adminLearning || !adminAuthenticated || !adminLearnUrlInput.value.trim();
  adminLearnButton.textContent = adminLearning ? "Learning..." : "Learn URL";
}

function setAdminAuthMessage(message, tone = "neutral") {
  adminAuthMessage.textContent = message;
  adminAuthMessage.dataset.tone = tone;
}

function setAdminLearnStatus(message, tone = "neutral") {
  if (!hasElement(adminLearnStatus)) {
    return;
  }

  adminLearnStatus.textContent = message;
  adminLearnStatus.dataset.tone = tone;
}

function setAdminStageLocked(isLocked) {
  adminStageLock.classList.toggle("hidden", !isLocked);
  adminStageGrid.classList.toggle("hidden", isLocked);
  adminStageBadge.textContent = isLocked ? "Locked" : "Unlocked";
}

function buildModeLabel(mode) {
  if (mode === "research") {
    return "Web research";
  }

  if (mode === "ollama") {
    return "Ollama reply";
  }

  if (mode === "learn") {
    return "Learned from URL";
  }

  return "Built-in mode";
}

function renderAdminMessage({ role, content, agentLabel, modeLabel }) {
  const fragment = adminMessageTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".admin-chat-message");
  const roleElement = fragment.querySelector(".admin-chat-role");
  const agentElement = fragment.querySelector(".admin-chat-agent");
  const modeElement = fragment.querySelector(".admin-chat-mode");
  const contentElement = fragment.querySelector(".admin-chat-content");

  article.classList.add(role);
  roleElement.textContent = role === "user" ? "You" : "AIpedia";
  agentElement.textContent = agentLabel || (role === "assistant" ? "Coordinator" : "Question");
  contentElement.textContent = content;

  if (modeLabel) {
    modeElement.textContent = modeLabel;
    modeElement.classList.remove("hidden");
  } else {
    modeElement.textContent = "";
    modeElement.classList.add("hidden");
  }

  adminChatLog.appendChild(fragment);
  adminChatLog.scrollTop = adminChatLog.scrollHeight;
}

function clearAdminChatLog() {
  adminConversation.length = 0;
  adminChatLog.innerHTML = "";
}

function ensureAdminWelcomeMessage() {
  if (adminChatLog.childElementCount > 0) {
    return;
  }

  renderAdminMessage({
    role: "assistant",
    content:
      "Admin chat is ready. Ask anything here and keep the live workspace open beside it.",
    agentLabel: "System"
  });
}

async function fetchAdminCorpusStats() {
  try {
    const response = await fetch("/api/corpus");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load corpus stats.");
    }

    const corpus = data.corpus || {};
    adminTopicCount.textContent = formatNumber(corpus.topicCount);
    adminChunkCount.textContent = formatNumber(corpus.totalChunks);
    adminImageCount.textContent = formatNumber(corpus.totalImages);
    adminLinkCount.textContent = formatNumber(corpus.totalRelatedUrls);
  } catch (error) {
    adminTopicCount.textContent = "-";
    adminChunkCount.textContent = "-";
    adminImageCount.textContent = "-";
    adminLinkCount.textContent = "-";
  }
}

function refreshPreviewFrame() {
  if (!adminPreviewFrame.getAttribute("src")) {
    adminPreviewFrame.setAttribute("src", "/");
    return;
  }

  try {
    adminPreviewFrame.contentWindow.location.reload();
  } catch (error) {
    adminPreviewFrame.setAttribute("src", "/");
  }
}

function renderAdminTopicSkeletons(count = 6) {
  if (!hasElement(adminLearnedTopicsList)) {
    return;
  }

  adminLearnedTopicsList.innerHTML = "";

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
    adminLearnedTopicsList.appendChild(skeleton);
  }
}

function updateAdminTopicSelection() {
  if (!hasElement(adminLearnedTopicsList)) {
    return;
  }

  const cards = adminLearnedTopicsList.querySelectorAll(".topic-card[data-topic-id]");
  cards.forEach((card) => {
    card.classList.toggle("active", card.dataset.topicId === adminLibraryState.activeTopicId);
  });
}

function updateAdminLibraryPanelState() {
  const hasSavedTopics = adminLibraryState.topics.length > 0;
  const showEmptyState = !adminLibraryState.loading && !adminLibraryState.error && !hasSavedTopics;

  adminLibraryEmptyState.classList.toggle("hidden", !showEmptyState);
  adminLearnedTopicsList.classList.toggle("hidden", showEmptyState);
  adminLibraryCard.classList.toggle("library-card-empty", showEmptyState);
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

function buildAdminTopicCard(topic) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = `topic-card${topic.id === adminLibraryState.activeTopicId ? " active" : ""}`;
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

function renderAdminLearnedTopics(topics) {
  if (!hasElement(adminLearnedTopicsList)) {
    return;
  }

  adminLearnedTopicsList.innerHTML = "";

  if (!adminLibraryState.loading && !adminLibraryState.topics.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "learn-empty";
    emptyState.textContent = "No learned topics yet. Add a URL in admin to teach AIpedia something new.";
    adminLearnedTopicsList.appendChild(emptyState);
    updateAdminLibraryPanelState();
    return;
  }

  const fragment = document.createDocumentFragment();
  (Array.isArray(topics) ? topics : []).forEach((topic) => {
    fragment.appendChild(buildAdminTopicCard(topic));
  });
  adminLearnedTopicsList.appendChild(fragment);
  updateAdminTopicSelection();
  updateAdminLibraryPanelState();
}

function setAdminLibraryLoading(isLoading) {
  adminLibraryState.loading = isLoading;

  if (isLoading && !adminLibraryState.topics.length) {
    renderAdminTopicSkeletons();
  }

  updateAdminLibraryPanelState();
}

function buildAdminTopicsUrl() {
  const params = new URLSearchParams();
  params.set("limit", String(ADMIN_TOPIC_PAGE_SIZE));
  params.set("offset", "0");
  params.set("sort", "name");
  return `/api/topics?${params.toString()}`;
}

async function fetchAdminTopics() {
  const requestId = adminLibraryState.requestId + 1;
  adminLibraryState.requestId = requestId;
  adminLibraryState.error = "";
  adminLibraryState.topics = [];

  setAdminLibraryLoading(true);

  try {
    const response = await fetch(buildAdminTopicsUrl());
    const data = await response.json();

    if (requestId !== adminLibraryState.requestId) {
      return;
    }

    if (!response.ok) {
      throw new Error(data.error || "Could not load learned topics.");
    }

    adminLibraryState.topics = Array.isArray(data.topics) ? data.topics : [];
    renderAdminLearnedTopics(adminLibraryState.topics);
  } catch (error) {
    if (requestId !== adminLibraryState.requestId) {
      return;
    }

    adminLibraryState.topics = [];
    adminLibraryState.error = error.message || "Could not load learned topics.";
    adminLearnedTopicsList.innerHTML = "";

    const errorState = document.createElement("p");
    errorState.className = "learn-empty";
    errorState.textContent = adminLibraryState.error;
    adminLearnedTopicsList.appendChild(errorState);
  } finally {
    if (requestId === adminLibraryState.requestId) {
      setAdminLibraryLoading(false);
    }
  }
}

function openAdminTopicPreviewShell() {
  adminTopicPreviewModal.classList.remove("hidden");
  adminTopicPreviewModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeAdminTopicPreview() {
  adminTopicPreviewModal.classList.add("hidden");
  adminTopicPreviewModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

function renderAdminTopicPreviewLoading(topicName) {
  openAdminTopicPreviewShell();
  adminTopicPreviewTitle.textContent = topicName || "Loading topic...";
  adminTopicPreviewMeta.textContent = "Fetching the saved document for this topic.";
  adminTopicPreviewSummary.textContent = "";
  adminTopicPreviewChunkCount.textContent = "0";
  adminTopicPreviewImageCount.textContent = "0";
  adminTopicPreviewLinkCount.textContent = "0";
  adminTopicPreviewFacts.innerHTML = '<p class="topic-preview-empty">Loading preview details...</p>';
  adminTopicPreviewFollowUps.innerHTML = "";
  adminAskTopicButton.disabled = true;
  adminAskTopicButton.textContent = "Ask in admin chat";
  delete adminAskTopicButton.dataset.prompt;
  adminTopicSourceLink.classList.add("hidden");
}

function renderAdminTopicPreview(document) {
  adminLibraryState.previewCache.set(document.id, document);
  adminLibraryState.activeTopicId = document.id;
  updateAdminTopicSelection();
  openAdminTopicPreviewShell();

  adminTopicPreviewTitle.textContent = document.name || "Saved topic";
  adminTopicPreviewMeta.textContent = [
    document.agent ? `${document.agent[0].toUpperCase()}${document.agent.slice(1)} Agent` : "Knowledge Agent",
    formatSourceHost(document.sourceUrl),
    formatSavedAt(document.learnedAt).replace(/^Saved\s+/i, "")
  ]
    .filter(Boolean)
    .join(" · ");
  adminTopicPreviewSummary.textContent = document.summary || "No summary stored yet for this topic.";
  adminTopicPreviewChunkCount.textContent = formatNumber(
    Array.isArray(document.chunks) ? document.chunks.length : 0
  );
  adminTopicPreviewImageCount.textContent = formatNumber(
    Array.isArray(document.images) ? document.images.length : 0
  );
  adminTopicPreviewLinkCount.textContent = formatNumber(
    Array.isArray(document.relatedUrls) ? document.relatedUrls.length : 0
  );

  const facts = Array.isArray(document.facts) ? document.facts.slice(0, 6) : [];
  adminTopicPreviewFacts.innerHTML = "";
  if (!facts.length) {
    adminTopicPreviewFacts.innerHTML =
      '<p class="topic-preview-empty">No key facts were stored for this topic yet.</p>';
  } else {
    const factList = document.createElement("ul");
    factList.className = "topic-fact-list";
    facts.forEach((fact) => {
      const item = document.createElement("li");
      item.textContent = fact;
      factList.appendChild(item);
    });
    adminTopicPreviewFacts.appendChild(factList);
  }

  const followUps = Array.isArray(document.followUps) ? document.followUps.slice(0, 6) : [];
  adminTopicPreviewFollowUps.innerHTML = "";
  if (!followUps.length) {
    adminTopicPreviewFollowUps.innerHTML =
      '<p class="topic-preview-empty">No follow-up prompts were stored for this topic yet.</p>';
  } else {
    followUps.forEach((followUp) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "topic-prompt-chip";
      button.dataset.prompt = buildTopicPrompt(document.name, followUp);
      button.textContent = followUp;
      adminTopicPreviewFollowUps.appendChild(button);
    });
  }

  adminAskTopicButton.disabled = false;
  adminAskTopicButton.textContent = `Ask about ${document.name}`;
  adminAskTopicButton.dataset.prompt = `Tell me about ${document.name}.`;

  if (document.sourceUrl) {
    adminTopicSourceLink.href = document.sourceUrl;
    adminTopicSourceLink.classList.remove("hidden");
  } else {
    adminTopicSourceLink.classList.add("hidden");
  }
}

async function openAdminTopicPreview(topicId, fallbackTopicName = "") {
  if (!topicId) {
    return;
  }

  adminLibraryState.activeTopicId = topicId;
  updateAdminTopicSelection();

  const cached = adminLibraryState.previewCache.get(topicId);
  if (cached) {
    renderAdminTopicPreview(cached);
    return;
  }

  renderAdminTopicPreviewLoading(fallbackTopicName);

  try {
    const response = await fetch(`/api/topics/${encodeURIComponent(topicId)}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load the topic preview.");
    }

    renderAdminTopicPreview(data);
  } catch (error) {
    openAdminTopicPreviewShell();
    adminTopicPreviewTitle.textContent = fallbackTopicName || "Could not load topic";
    adminTopicPreviewMeta.textContent = "Preview unavailable";
    adminTopicPreviewSummary.textContent = error.message || "Could not load the topic preview.";
    adminTopicPreviewChunkCount.textContent = "0";
    adminTopicPreviewImageCount.textContent = "0";
    adminTopicPreviewLinkCount.textContent = "0";
    adminTopicPreviewFacts.innerHTML = '<p class="topic-preview-empty">Try again in a moment.</p>';
    adminTopicPreviewFollowUps.innerHTML = "";
    adminAskTopicButton.disabled = true;
    adminAskTopicButton.textContent = "Ask in admin chat";
    delete adminAskTopicButton.dataset.prompt;
    adminTopicSourceLink.classList.add("hidden");
  }
}

function applyAdminSession(session) {
  adminAuthenticated = true;
  adminLoginForm.classList.add("hidden");
  adminControlCard.classList.remove("hidden");
  adminLearnCard.classList.remove("hidden");
  adminLibraryCard.classList.remove("hidden");
  adminSessionId.textContent = session.id || "Admin";
  adminSessionExpiry.textContent = formatDateTime(session.expiresAt);
  setAdminStageLocked(false);
  setAdminAuthMessage(`Signed in as ${session.id || "admin"}.`, "success");

  if (!adminPreviewFrame.getAttribute("src")) {
    adminPreviewFrame.setAttribute("src", "/");
  }

  ensureAdminWelcomeMessage();
  fetchAdminCorpusStats();
  fetchAdminTopics();
  updateAdminSendButtonState();
  updateAdminLearnButtonState();
}

function resetAdminSessionState() {
  adminAuthenticated = false;
  adminLoginForm.classList.remove("hidden");
  adminControlCard.classList.add("hidden");
  adminLearnCard.classList.add("hidden");
  adminLibraryCard.classList.add("hidden");
  adminSessionId.textContent = "-";
  adminSessionExpiry.textContent = "-";
  adminTopicCount.textContent = "0";
  adminChunkCount.textContent = "0";
  adminImageCount.textContent = "0";
  adminLinkCount.textContent = "0";
  adminPreviewFrame.removeAttribute("src");
  adminLearnUrlInput.value = "";
  adminLearnStatus.textContent = "";
  adminLearnStatus.dataset.tone = "neutral";
  adminLibraryState.loading = false;
  adminLibraryState.error = "";
  adminLibraryState.requestId = 0;
  adminLibraryState.topics = [];
  adminLibraryState.previewCache.clear();
  adminLibraryState.activeTopicId = null;
  adminLearnedTopicsList.innerHTML = "";
  closeAdminTopicPreview();
  setAdminStageLocked(true);
  updateAdminSendButtonState();
  updateAdminLearnButtonState();
}

async function checkAdminSession() {
  try {
    const response = await fetch("/api/admin/session");

    if (response.status === 401) {
      resetAdminSessionState();
      setAdminAuthMessage(
        "Use the server-configured admin ID and password to open the panel."
      );
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not verify the current admin session.");
    }

    applyAdminSession(data);
  } catch (error) {
    resetAdminSessionState();
    setAdminAuthMessage(error.message || "Could not verify the current admin session.", "error");
  }
}

async function loginToAdmin(id, password) {
  adminLoggingIn = true;
  updateAdminLoginButtonState();
  setAdminAuthMessage("Checking credentials...", "busy");

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        id,
        password
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Admin login failed.");
    }

    adminPasswordInput.value = "";
    applyAdminSession(data);
  } catch (error) {
    resetAdminSessionState();
    setAdminAuthMessage(error.message || "Admin login failed.", "error");
  } finally {
    adminLoggingIn = false;
    updateAdminLoginButtonState();
  }
}

async function logoutFromAdmin() {
  try {
    await fetch("/api/admin/logout", {
      method: "POST"
    });
  } finally {
    resetAdminSessionState();
    clearAdminChatLog();
    setAdminAuthMessage("Signed out. Log in again to reopen the admin workspace.", "neutral");
    adminIdInput.focus();
  }
}

async function sendAdminMessage(message) {
  adminSending = true;
  updateAdminSendButtonState();

  renderAdminMessage({
    role: "user",
    content: message,
    agentLabel: "Question"
  });

  adminConversation.push({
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
        history: adminConversation
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not get a reply from AIpedia.");
    }

    renderAdminMessage({
      role: "assistant",
      content: data.reply,
      agentLabel: data.agent ? data.agent.label : "Coordinator",
      modeLabel: buildModeLabel(data.mode)
    });

    adminConversation.push({
      role: "assistant",
      content: data.reply
    });

    if (data.mode === "learn") {
      fetchAdminCorpusStats();
      fetchAdminTopics();
      refreshPreviewFrame();
    }
  } catch (error) {
    renderAdminMessage({
      role: "assistant",
      content: error.message || "Something went wrong.",
      agentLabel: "System"
    });
  } finally {
    adminSending = false;
    updateAdminSendButtonState();
    autoResizeAdminComposer();
    adminMessageInput.focus();
  }
}

adminLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = adminIdInput.value.trim();
  const password = adminPasswordInput.value;

  if (!id || !password || adminLoggingIn) {
    return;
  }

  await loginToAdmin(id, password);
});

adminLearnForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = adminLearnUrlInput.value.trim();

  if (!adminAuthenticated || !url || adminLearning) {
    return;
  }

  adminLearning = true;
  updateAdminLearnButtonState();
  setAdminLearnStatus("Importing page data...", "busy");

  try {
    const response = await fetch("/api/learn", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        url,
        maxPages: Number(adminLearnMaxPagesInput.value || 1),
        maxDepth: Number(adminLearnMaxDepthInput.value || 0),
        includeImages: adminLearnIncludeImagesInput.checked
      })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AIpedia could not learn from that URL.");
    }

    const importedTopics = Array.isArray(data.topics) ? data.topics.length : data.topic ? 1 : 0;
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

    setAdminLearnStatus(
      [summaryLine, detailLine].filter(Boolean).join(" "),
      failureCount ? "error" : "success"
    );

    adminLearnUrlInput.value = "";
    fetchAdminCorpusStats();
    fetchAdminTopics();
    refreshPreviewFrame();
  } catch (error) {
    setAdminLearnStatus(error.message || "AIpedia could not learn from that URL.", "error");
  } finally {
    adminLearning = false;
    updateAdminLearnButtonState();
    adminLearnUrlInput.focus();
  }
});

adminIdInput.addEventListener("input", () => {
  updateAdminLoginButtonState();
});

adminPasswordInput.addEventListener("input", () => {
  updateAdminLoginButtonState();
});

adminLearnUrlInput.addEventListener("input", () => {
  updateAdminLearnButtonState();
});

adminLogoutButton.addEventListener("click", async () => {
  await logoutFromAdmin();
});

refreshPreviewButton.addEventListener("click", () => {
  if (!adminAuthenticated) {
    return;
  }

  refreshPreviewFrame();
});

adminClearChatButton.addEventListener("click", () => {
  clearAdminChatLog();
  adminMessageInput.value = "";
  autoResizeAdminComposer();
  updateAdminSendButtonState();
  ensureAdminWelcomeMessage();
  adminMessageInput.focus();
});

adminLearnedTopicsList.addEventListener("click", (event) => {
  const card = event.target.closest(".topic-card[data-topic-id]");
  if (!card) {
    return;
  }

  const topic = adminLibraryState.topics.find((item) => item.id === card.dataset.topicId);
  openAdminTopicPreview(card.dataset.topicId, topic ? topic.name : "");
});

adminAskTopicButton.addEventListener("click", async () => {
  const prompt = adminAskTopicButton.dataset.prompt;
  if (!prompt || adminSending) {
    return;
  }

  closeAdminTopicPreview();
  await sendAdminMessage(prompt);
});

adminTopicPreviewFollowUps.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-prompt]");
  if (!button || adminSending) {
    return;
  }

  closeAdminTopicPreview();
  await sendAdminMessage(button.dataset.prompt);
});

closeAdminTopicPreviewButton.addEventListener("click", () => {
  closeAdminTopicPreview();
});

adminTopicPreviewModal.addEventListener("click", (event) => {
  if (event.target instanceof HTMLElement && event.target.hasAttribute("data-admin-topic-close")) {
    closeAdminTopicPreview();
  }
});

adminChatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = adminMessageInput.value.trim();

  if (!adminAuthenticated || !message || adminSending) {
    return;
  }

  adminMessageInput.value = "";
  autoResizeAdminComposer();
  updateAdminSendButtonState();
  await sendAdminMessage(message);
});

adminMessageInput.addEventListener("input", () => {
  autoResizeAdminComposer();
  updateAdminSendButtonState();
});

adminMessageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !adminSending) {
    event.preventDefault();

    if (typeof adminChatForm.requestSubmit === "function") {
      adminChatForm.requestSubmit();
    } else {
      adminChatForm.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !adminTopicPreviewModal.classList.contains("hidden")) {
    closeAdminTopicPreview();
  }
});

autoResizeAdminComposer();
updateAdminLoginButtonState();
updateAdminLearnButtonState();
updateAdminSendButtonState();
checkAdminSession();
