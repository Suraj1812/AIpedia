const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatLog = document.getElementById("chatLog");
const statusBadge = document.getElementById("statusBadge");
const statusDetail = document.getElementById("statusDetail");
const clearChatButton = document.getElementById("clearChatButton");
const sendButton = document.getElementById("sendButton");
const messageTemplate = document.getElementById("messageTemplate");
const suggestionButtons = Array.from(document.querySelectorAll(".suggestion-pill"));
const learnForm = document.getElementById("learnForm");
const learnUrlInput = document.getElementById("learnUrlInput");
const learnButton = document.getElementById("learnButton");
const learnStatus = document.getElementById("learnStatus");
const learnedTopicsList = document.getElementById("learnedTopicsList");
const topicCount = document.getElementById("topicCount");
const corpusStats = document.getElementById("corpusStats");
const learnMaxPagesInput = document.getElementById("learnMaxPagesInput");
const learnMaxDepthInput = document.getElementById("learnMaxDepthInput");
const learnIncludeImagesInput = document.getElementById("learnIncludeImagesInput");

const conversation = [];

function renderMessage({ role, content, agentLabel, modeLabel, images = [] }) {
  const fragment = messageTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".message");
  const roleElement = fragment.querySelector(".message-role");
  const agentElement = fragment.querySelector(".message-agent");
  const modeElement = fragment.querySelector(".message-mode");
  const contentElement = fragment.querySelector(".message-content");
  const galleryElement = fragment.querySelector(".message-gallery");

  article.classList.add(role);
  roleElement.textContent = role === "user" ? "You" : "Wildpedia AI";
  agentElement.textContent = agentLabel || (role === "assistant" ? "Coordinator" : "Question");

  if (modeLabel) {
    modeElement.textContent = modeLabel;
    modeElement.classList.remove("hidden");
  } else {
    modeElement.textContent = "";
    modeElement.classList.add("hidden");
  }

  contentElement.textContent = content;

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

function renderWelcomeMessage() {
  chatLog.innerHTML = "";
  renderMessage({
    role: "assistant",
    agentLabel: "Coordinator",
    content:
      "Welcome to Wildpedia AI.\n\nAsk about species, habitats, ecosystems, adaptations, food webs, or conservation. You can also paste a URL directly into this chat box and Wildpedia will learn it automatically. If the status card says Model offline, you are using the built-in local summaries."
  });
}

function syncStatus(health) {
  const ollama = health && health.ollama ? health.ollama : health;
  const learnedCount = health && typeof health.learnedTopics === "number" ? health.learnedTopics : null;
  const corpus = health && health.corpus ? health.corpus : null;

  if (!ollama) {
    statusBadge.textContent = "Status unavailable";
    statusBadge.classList.add("offline");
    statusDetail.textContent = "The app could not load the local AI status.";
    return;
  }

  if (ollama.available) {
    statusBadge.textContent = `Ollama ready (${ollama.model})`;
    statusBadge.classList.remove("offline");
    const models = Array.isArray(ollama.models) && ollama.models.length
      ? `Available models: ${ollama.models.join(", ")}`
      : "Ollama is reachable and a model is configured.";
    statusDetail.textContent =
      learnedCount === null
        ? models
        : `${models} Learned topics saved: ${learnedCount}. Indexed chunks: ${corpus ? corpus.totalChunks : 0}.`;
    return;
  }

  statusBadge.textContent = "Model offline";
  statusBadge.classList.add("offline");
  statusDetail.textContent =
    ollama.error
      ? `Using built-in local summaries only. Start Ollama to get real model-generated answers. Learned topics saved: ${learnedCount === null ? 0 : learnedCount}. Indexed chunks: ${corpus ? corpus.totalChunks : 0}. (${ollama.error})`
      : `Using built-in local summaries only. Start Ollama to get real model-generated answers. Learned topics saved: ${learnedCount === null ? 0 : learnedCount}. Indexed chunks: ${corpus ? corpus.totalChunks : 0}.`;
}

async function fetchHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    syncStatus(data);
  } catch (error) {
    syncStatus(null);
  }
}

function formatSourceHost(sourceUrl) {
  try {
    return new URL(sourceUrl).hostname || sourceUrl;
  } catch (error) {
    return sourceUrl;
  }
}

function renderLearnedTopics(topics) {
  topicCount.textContent = `${topics.length} topic${topics.length === 1 ? "" : "s"}`;
  learnedTopicsList.innerHTML = "";

  if (!topics.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "learn-empty";
    emptyState.textContent = "No learned topics yet. Add a URL to teach Wildpedia something new.";
    learnedTopicsList.appendChild(emptyState);
    return;
  }

  topics.forEach((topic) => {
    const card = document.createElement("article");
    card.className = "learned-topic-card";

    const name = document.createElement("h3");
    name.className = "learned-topic-name";
    name.textContent = topic.name;

    const meta = document.createElement("p");
    meta.className = "learned-topic-meta";
    meta.textContent = `${topic.agent} agent · ${formatSourceHost(topic.sourceUrl)}`;

    const stats = document.createElement("p");
    stats.className = "learned-topic-meta";
    stats.textContent = `${topic.chunkCount || 0} chunks · ${topic.imageCount || 0} images · ${topic.relatedUrlCount || 0} related links`;

    const learnedAt = document.createElement("p");
    learnedAt.className = "learned-topic-date";
    learnedAt.textContent = topic.learnedAt
      ? `Saved ${new Date(topic.learnedAt).toLocaleString()}`
      : "Saved recently";

    card.appendChild(name);
    card.appendChild(meta);
    card.appendChild(stats);
    card.appendChild(learnedAt);
    learnedTopicsList.appendChild(card);
  });
}

function renderCorpusStats(corpus) {
  if (!corpus) {
    corpusStats.textContent = "0 chunks indexed · 0 images stored";
    return;
  }

  corpusStats.textContent = `${corpus.totalChunks || 0} chunks indexed · ${corpus.totalImages || 0} images stored · ${corpus.totalRelatedUrls || 0} related links`;
}

async function fetchTopics() {
  try {
    const response = await fetch("/api/topics");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load learned topics.");
    }

    renderLearnedTopics(Array.isArray(data.topics) ? data.topics : []);
    renderCorpusStats(data.corpus || null);
  } catch (error) {
    learnedTopicsList.innerHTML = "";
    const errorState = document.createElement("p");
    errorState.className = "learn-empty";
    errorState.textContent = error.message || "Could not load learned topics.";
    learnedTopicsList.appendChild(errorState);
    renderCorpusStats(null);
  }
}

async function sendMessage(message) {
  renderMessage({
    role: "user",
    content: message,
    agentLabel: "Question"
  });

  conversation.push({
    role: "user",
    content: message
  });

  sendButton.disabled = true;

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
      throw new Error(data.error || "Could not get a reply from Wildpedia AI.");
    }

    renderMessage({
      role: "assistant",
      content: data.reply,
      agentLabel: data.agent ? data.agent.label : "Coordinator",
      images: Array.isArray(data.images) ? data.images : [],
      modeLabel:
        data.mode === "ollama"
          ? "Ollama reply"
          : data.mode === "learn"
            ? "Learned from URL"
            : "Built-in mode"
    });

    conversation.push({
      role: "assistant",
      content: data.reply
    });

    if (data.health) {
      syncStatus(data.health);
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
    sendButton.disabled = false;
    messageInput.focus();
  }
}

learnForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = learnUrlInput.value.trim();

  if (!url) {
    return;
  }

  learnButton.disabled = true;
  learnStatus.textContent = "Importing page data...";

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
      throw new Error(data.error || "Wildpedia could not learn from that URL.");
    }

    const importedTopics = Array.isArray(data.topics)
      ? data.topics.length
      : data.topic
        ? 1
        : 0;
    const failureCount = Array.isArray(data.failures) ? data.failures.length : 0;
    const summaryLine = data.message || "Wildpedia imported new data.";
    const detailLine =
      importedTopics > 1
        ? `${importedTopics} topics saved${failureCount ? ` · ${failureCount} failures` : ""}.`
        : importedTopics === 1
          ? `1 topic saved${failureCount ? ` · ${failureCount} failures` : ""}.`
          : failureCount
            ? `${failureCount} failures during import.`
            : "";
    learnStatus.textContent = [summaryLine, detailLine].filter(Boolean).join(" ");
    learnUrlInput.value = "";
    await Promise.all([fetchTopics(), fetchHealth()]);
  } catch (error) {
    learnStatus.textContent = error.message || "Wildpedia could not learn from that URL.";
  } finally {
    learnButton.disabled = false;
    learnUrlInput.focus();
  }
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();

  if (!message) {
    return;
  }

  messageInput.value = "";
  await sendMessage(message);
});

clearChatButton.addEventListener("click", () => {
  conversation.length = 0;
  renderWelcomeMessage();
  messageInput.focus();
});

suggestionButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const prompt = button.dataset.prompt;
    if (!prompt) {
      return;
    }

    messageInput.value = prompt;
    await sendMessage(prompt);
    messageInput.value = "";
  });
});

renderWelcomeMessage();
fetchHealth();
fetchTopics();
