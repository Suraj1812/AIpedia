const DEFAULT_OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";
const { getRelevantChunksForTopic } = require("./learned-topic-store");

let lastHealthSnapshot = {
  available: false,
  host: DEFAULT_OLLAMA_HOST,
  model: DEFAULT_OLLAMA_MODEL,
  models: [],
  checkedAt: null,
  error: "Ollama has not been checked yet."
};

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

async function fetchJson(url, options = {}, timeoutMs = 5000) {
  const { signal, cleanup } = createTimeoutSignal(timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal });
    const json = await response.json();

    if (!response.ok) {
      throw new Error(json.error || `Request failed with status ${response.status}.`);
    }

    return json;
  } finally {
    cleanup();
  }
}

async function checkOllamaHealth() {
  try {
    const data = await fetchJson(`${DEFAULT_OLLAMA_HOST}/api/tags`);
    const models = Array.isArray(data.models) ? data.models.map((item) => item.name) : [];

    lastHealthSnapshot = {
      available: models.length > 0,
      host: DEFAULT_OLLAMA_HOST,
      model: DEFAULT_OLLAMA_MODEL,
      models,
      checkedAt: new Date().toISOString(),
      error: models.length > 0 ? null : "Ollama is reachable, but no local models were found."
    };
  } catch (error) {
    lastHealthSnapshot = {
      available: false,
      host: DEFAULT_OLLAMA_HOST,
      model: DEFAULT_OLLAMA_MODEL,
      models: [],
      checkedAt: new Date().toISOString(),
      error: error.message
    };
  }

  return lastHealthSnapshot;
}

function buildKnowledgeContext(matches) {
  if (!matches.length) {
    return "No exact local note matched the user question. Answer conservatively and say clearly when you are going beyond the saved local notes.";
  }

  return matches
    .map((entry) => {
      const facts = entry.facts.map((fact) => `- ${fact}`).join("\n");
      const chunks =
        entry.documentPath && entry.id
          ? getRelevantChunksForTopic(entry.id, `${entry.name} ${entry.summary}`, 3)
              .map((chunk) => `- ${chunk.heading ? `${chunk.heading}: ` : ""}${chunk.text}`)
              .join("\n")
          : "";
      return [
        `${entry.name}`,
        `Summary: ${entry.summary}`,
        `Facts:\n${facts}`,
        chunks ? `Relevant document chunks:\n${chunks}` : ""
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

function normalizeHistory(history) {
  return history
    .filter((message) => message && typeof message.content === "string")
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-6)
    .map((message) => ({
      role: message.role,
      content: message.content.trim()
    }));
}

async function generateWithOllama({ message, history, agent, matches }) {
  const systemIdentity =
    agent && agent.id === "general"
      ? "You are AIpedia, a helpful general assistant with especially strong local knowledge about wildlife."
      : "You are AIpedia, a friendly wildlife tutor.";
  const notesInstruction =
    agent && agent.id === "general"
      ? "Use the supplied local notes first. If no notes match, you may still answer general questions carefully without forcing the topic back to wildlife."
      : "Use the supplied wildlife notes first.";
  const payload = {
    model: DEFAULT_OLLAMA_MODEL,
    stream: false,
    messages: [
      {
        role: "system",
        content: [
          systemIdentity,
          `You are currently acting as the ${agent.label}.`,
          agent.promptHint,
          notesInstruction,
          "Be educational, accurate, and concise.",
          "If the notes are incomplete, say that you are inferring beyond the local notes."
        ].join(" ")
      },
      {
        role: "system",
        content: `Wildlife notes:\n${buildKnowledgeContext(matches)}`
      },
      ...normalizeHistory(history),
      {
        role: "user",
        content: message
      }
    ]
  };

  const data = await fetchJson(
    `${DEFAULT_OLLAMA_HOST}/api/chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    },
    15000
  );

  const answer = data && data.message && typeof data.message.content === "string"
    ? data.message.content.trim()
    : "";

  if (!answer) {
    throw new Error("Ollama returned an empty response.");
  }

  return answer;
}

function getCachedHealthSnapshot() {
  return { ...lastHealthSnapshot };
}

module.exports = {
  DEFAULT_OLLAMA_HOST,
  DEFAULT_OLLAMA_MODEL,
  checkOllamaHealth,
  getCachedHealthSnapshot,
  generateWithOllama
};
