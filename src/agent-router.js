const { agentProfiles } = require("./knowledge-base");
const { getAllKnowledgeEntries } = require("./learned-topic-store");

const agentKeywordMap = {
  animal: [
    "animal",
    "animals",
    "mammal",
    "mammals",
    "whale",
    "whales",
    "dolphin",
    "dolphins",
    "porpoise",
    "porpoises",
    "cetacean",
    "cetaceans",
    "dog",
    "dogs",
    "canine",
    "canines",
    "cat",
    "cats",
    "bird",
    "birds",
    "reptile",
    "reptiles",
    "monkey",
    "monkeys",
    "deer",
    "snake",
    "snakes",
    "crocodile",
    "crocodiles",
    "eagle",
    "eagles",
    "owl",
    "owls",
    "predator",
    "predators",
    "breed",
    "breeds"
  ],
  insect: [
    "insect",
    "insects",
    "bug",
    "bugs",
    "mosquito",
    "mosquitoes",
    "spider",
    "spiders",
    "pollinator",
    "pollinators",
    "metamorphosis",
    "hive",
    "colony"
  ],
  fish: [
    "fish",
    "fishes",
    "marine",
    "ocean",
    "sea",
    "river",
    "aquatic",
    "underwater",
    "turtle",
    "turtles",
    "dolphin",
    "dolphins"
  ],
  wildlife: [
    "wildlife",
    "ecosystem",
    "ecosystems",
    "habitat",
    "habitats",
    "biodiversity",
    "conservation",
    "food web",
    "food chain"
  ]
};

const entryAgentHintMap = {
  animal: [
    "mammal",
    "mammals",
    "bird",
    "birds",
    "reptile",
    "reptiles",
    "amphibian",
    "amphibians",
    "cetacean",
    "cetaceans",
    "whale",
    "whales",
    "dolphin",
    "dolphins",
    "porpoise",
    "porpoises"
  ],
  insect: ["insect", "insects", "arthropod", "arthropods", "pollinator", "pollinators"],
  fish: ["fish", "fishes", "shark", "sharks", "salmon", "trout", "tuna", "octopus", "octopi"]
};

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countKeywordHits(message, keyword) {
  const normalizedKeyword = normalizeText(keyword);

  if (!normalizedKeyword) {
    return 0;
  }

  const regex = new RegExp(`\\b${escapeForRegex(normalizedKeyword)}\\b`, "g");
  const matches = message.match(regex);
  return matches ? matches.length : 0;
}

function inferEntryAgent(entry) {
  const normalizedText = normalizeText(
    [
      entry.name || "",
      entry.summary || "",
      entry.searchText || "",
      ...(Array.isArray(entry.keywords) ? entry.keywords : [])
    ].join(" ")
  );

  for (const [agentId, keywords] of Object.entries(entryAgentHintMap)) {
    if (keywords.some((keyword) => countKeywordHits(normalizedText, keyword))) {
      return agentId;
    }
  }

  return entry.agent && agentProfiles[entry.agent] ? entry.agent : "wildlife";
}

function collectKnowledgeMatches(message) {
  const normalizedMessage = normalizeText(message);
  const messageTokens = normalizedMessage.split(" ").filter((token) => token.length > 2);
  const knowledgeEntries = getAllKnowledgeEntries();

  const matches = knowledgeEntries
    .map((entry) => {
      const keywordScore = entry.keywords.reduce((total, keyword) => {
        const hits = countKeywordHits(normalizedMessage, keyword);

        if (!hits) {
          return total;
        }

        const normalizedKeyword = normalizeText(keyword);
        const specificityBonus = entry.agent === "wildlife" ? 0 : 20;
        return total + hits * 30 + normalizedKeyword.length + specificityBonus;
      }, 0);
      const searchableText = normalizeText(
        [
          entry.summary || "",
          ...(Array.isArray(entry.facts) ? entry.facts : []),
          ...(Array.isArray(entry.followUps) ? entry.followUps : []),
          entry.searchText || ""
        ].join(" ")
      );
      const textScore = messageTokens.reduce((total, token) => {
        const hits = countKeywordHits(searchableText, token);
        return total + (hits ? hits * (token.length + 2) : 0);
      }, 0);
      const score = keywordScore + textScore;

      return {
        entry,
        score
      };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score);

  return matches;
}

function scoreAgents(message, matches) {
  const normalizedMessage = normalizeText(message);
  const scores = Object.keys(agentProfiles).reduce((accumulator, agentId) => {
    accumulator[agentId] = 0;
    return accumulator;
  }, {});

  matches.forEach(({ entry, score }) => {
    scores[inferEntryAgent(entry)] += score + 10;
  });

  Object.entries(agentKeywordMap).forEach(([agentId, keywords]) => {
    keywords.forEach((keyword) => {
      if (countKeywordHits(normalizedMessage, keyword)) {
        scores[agentId] += keyword.length + 2;
      }
    });
  });

  if (Object.values(scores).every((score) => score === 0)) {
    scores.wildlife = 1;
  }

  return scores;
}

function chooseAgent(scores) {
  return Object.entries(scores).sort((left, right) => right[1] - left[1])[0][0];
}

function dedupeMatches(matches) {
  const seen = new Set();

  return matches.filter((item) => {
    const key = normalizeText(item.entry.name || item.entry.id || "");

    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function routeMessage(message) {
  const matches = dedupeMatches(collectKnowledgeMatches(message));
  const scores = scoreAgents(message, matches);
  const agentId = chooseAgent(scores);
  const topScore = matches[0] ? matches[0].score : 0;
  const minimumRelatedScore = Math.max(14, Math.floor(topScore * 0.35));
  const topMatches = matches
    .filter((item, index) => index === 0 || item.score >= minimumRelatedScore)
    .slice(0, 3)
    .map((item) => item.entry);

  return {
    agent: agentProfiles[agentId],
    matches: topMatches,
    scores
  };
}

module.exports = {
  routeMessage
};
