const wildlifeKnowledge = [
  {
    id: "elephant",
    name: "Elephant",
    agent: "animal",
    keywords: ["elephant", "elephants", "trunk", "tusks"],
    summary:
      "Elephants are the largest land animals alive today, known for strong family bonds, high intelligence, and their long trunks.",
    facts: [
      "African elephants and Asian elephants are the two main living groups.",
      "Their trunks help them breathe, smell, drink, lift food, and communicate.",
      "Elephants are herbivores and can spend much of the day feeding on grasses, bark, leaves, and fruit."
    ],
    followUps: ["social behavior", "habitat", "diet"]
  },
  {
    id: "tiger",
    name: "Tiger",
    agent: "animal",
    keywords: ["tiger", "tigers", "big cat", "big cats"],
    summary:
      "Tigers are powerful solitary cats that rely on camouflage, stealth, and strength to hunt in forests, grasslands, and wetlands.",
    facts: [
      "Their striped coats help break up their outline in dense vegetation.",
      "Tigers are apex predators and help keep prey populations balanced.",
      "Habitat loss and poaching are major conservation threats."
    ],
    followUps: ["adaptations", "conservation", "habitat"]
  },
  {
    id: "wolf",
    name: "Wolf",
    agent: "animal",
    keywords: ["wolf", "wolves", "pack"],
    summary:
      "Wolves are social carnivores that often live and hunt in packs, using teamwork and communication to survive.",
    facts: [
      "A wolf pack usually includes a family group with parents and offspring.",
      "Howling helps wolves signal location, defend territory, and reconnect with the pack.",
      "Wolves influence ecosystems by shaping herbivore behavior and abundance."
    ],
    followUps: ["pack behavior", "ecosystem role", "communication"]
  },
  {
    id: "animal-basics",
    name: "Animal",
    agent: "animal",
    keywords: [
      "animal",
      "animals",
      "animalia",
      "what is an animal",
      "what are animals",
      "characteristics of animals"
    ],
    summary:
      "Animals are living organisms in the kingdom Animalia. In biology, they are eukaryotic, multicellular, and obtain energy by consuming organic matter rather than making their own food.",
    facts: [
      "Animals digest food internally instead of producing it the way plants and algae do.",
      "A common animal trait is motility during at least part of the life cycle, even if some species move only in certain stages.",
      "Animal embryos pass through a blastula stage, which is an important biological feature of the group."
    ],
    followUps: ["animal characteristics", "animal classification", "how animals differ from plants"]
  },
  {
    id: "indian-pariah-dog",
    name: "Indian Pariah Dog",
    agent: "animal",
    keywords: [
      "indian dog",
      "indian dogs",
      "indian pariah dog",
      "indian pariah dogs",
      "pariah dog",
      "pariah dogs",
      "indie dog",
      "desi dog",
      "desi dogs",
      "desi kutta",
      "south asian pariah dog",
      "indog",
      "indian native dog"
    ],
    summary:
      "The Indian pariah dog is a native dog landrace of the Indian subcontinent. It is commonly associated with village dogs and some free-ranging dogs in India and nearby regions.",
    facts: [
      "Typical features include erect ears, a wedge-shaped head, a curved tail, and a short coat.",
      "It is often described as alert, social, intelligent, and easily trainable, and it has been used as a guard or police dog.",
      "Not every street dog in India is a pure Indian pariah dog because many free-ranging dogs are mixed breeds."
    ],
    followUps: ["appearance", "temperament", "history", "difference between pariah dogs and mixed-breed strays"]
  },
  {
    id: "mickey-mouse",
    name: "Mickey Mouse",
    agent: "animal",
    keywords: [
      "mickey mouse",
      "mickey",
      "disney mouse",
      "anthropomorphic mouse",
      "steamboat willie",
      "mortimer mouse",
      "sorcerer's apprentice",
      "sorcerers apprentice",
      "who created mickey mouse",
      "when was mickey mouse created",
      "is mickey mouse public domain"
    ],
    summary:
      "Mickey Mouse is an anthropomorphic cartoon mouse co-created in 1928 by Walt Disney and Ub Iwerks. He became the longtime mascot and one of the central icons of The Walt Disney Company.",
    facts: [
      "Mickey was first developed as a replacement for Oswald the Lucky Rabbit and was originally going to be named Mortimer Mouse before the name was changed to Mickey.",
      "He appeared in the 1928 shorts Plane Crazy and The Gallopin' Gaucho before his public debut in Steamboat Willie, released in New York on November 18, 1928.",
      "Mickey is usually shown wearing red shorts, large shoes, and white gloves, and is commonly depicted with characters such as Minnie Mouse, Pluto, Donald Duck, Goofy, Daisy Duck, and Pete.",
      "Wikipedia also notes that Mickey is often portrayed as a sympathetic underdog who relies on pluck and ingenuity, and that The Sorcerer's Apprentice segment in Fantasia is one of his most iconic roles.",
      "In the United States, the earliest Mickey Mouse portrayals from Plane Crazy, The Gallopin' Gaucho, and Steamboat Willie entered the public domain on January 1, 2024, while newer versions remain protected."
    ],
    followUps: ["creation history", "Steamboat Willie", "signature design", "public-domain status", "Fantasia role"]
  },
  {
    id: "honeybee",
    name: "Honeybee",
    agent: "insect",
    keywords: ["bee", "bees", "honeybee", "honey", "pollination", "pollinator"],
    summary:
      "Honeybees are social insects best known for pollination and for living in organized colonies with queens, workers, and drones.",
    facts: [
      "Pollination by bees supports wild plants and many crops.",
      "Worker bees gather nectar and pollen, care for young, and maintain the hive.",
      "Bees communicate food locations through movement patterns often called the waggle dance."
    ],
    followUps: ["pollination", "hive roles", "communication"]
  },
  {
    id: "butterfly",
    name: "Butterfly",
    agent: "insect",
    keywords: ["butterfly", "butterflies", "metamorphosis", "caterpillar"],
    summary:
      "Butterflies undergo complete metamorphosis, changing from egg to caterpillar to chrysalis and finally to winged adult.",
    facts: [
      "Many butterflies feed on nectar as adults and help pollinate flowers.",
      "Their colors can help with camouflage, warning signals, or attracting mates.",
      "Habitat quality matters because caterpillars and adults often need different food sources."
    ],
    followUps: ["life cycle", "adaptations", "habitat"]
  },
  {
    id: "ant",
    name: "Ant",
    agent: "insect",
    keywords: ["ant", "ants", "colony", "colonies"],
    summary:
      "Ants are colony-forming insects that divide labor efficiently and can move food, defend nests, and alter soil structure.",
    facts: [
      "Ant colonies may contain queens, workers, soldiers, and brood.",
      "They use chemical trails called pheromones to navigate and share information.",
      "Ant activity can help aerate soil and recycle organic matter."
    ],
    followUps: ["colony structure", "communication", "ecosystem role"]
  },
  {
    id: "salmon",
    name: "Salmon",
    agent: "fish",
    keywords: ["salmon", "salmon run", "migration", "anadromous"],
    summary:
      "Salmon are famous migratory fish that hatch in freshwater, mature in the ocean, and return upstream to spawn.",
    facts: [
      "Their life cycle links rivers, forests, and oceans.",
      "Strong smell-based navigation helps many salmon return close to their birthplace.",
      "Salmon are important food sources for bears, birds, and other wildlife."
    ],
    followUps: ["migration", "life cycle", "ecosystem role"]
  },
  {
    id: "shark",
    name: "Shark",
    agent: "fish",
    keywords: ["shark", "sharks", "cartilage", "cartilaginous"],
    summary:
      "Sharks are cartilaginous fish with strong sensory systems that help them detect movement, pressure changes, and chemical cues in water.",
    facts: [
      "Different shark species occupy very different ecological roles.",
      "Many sharks reproduce slowly, which can make populations vulnerable to overfishing.",
      "As predators, sharks often help keep marine food webs stable."
    ],
    followUps: ["adaptations", "senses", "conservation"]
  },
  {
    id: "octopus",
    name: "Octopus",
    agent: "fish",
    keywords: ["octopus", "octopi", "cephalopod", "cephalopods"],
    summary:
      "Octopuses are highly intelligent marine animals known for problem-solving, camouflage, and flexible bodies.",
    facts: [
      "They can rapidly change skin color and texture to hide or signal.",
      "Most octopuses are solitary and use dens for shelter.",
      "Their soft bodies allow them to squeeze through surprisingly narrow spaces."
    ],
    followUps: ["intelligence", "camouflage", "behavior"]
  },
  {
    id: "coral-reef",
    name: "Coral Reef",
    agent: "wildlife",
    keywords: ["coral", "reef", "coral reef", "marine ecosystem"],
    summary:
      "Coral reefs are biodiverse marine ecosystems built by coral animals and supported by complex partnerships among many species.",
    facts: [
      "Warm, clear, shallow waters often support reef growth.",
      "Coral bleaching can happen when stress disrupts coral partnerships with algae.",
      "Reefs provide habitat, shoreline protection, and feeding grounds for many organisms."
    ],
    followUps: ["bleaching", "biodiversity", "habitat"]
  },
  {
    id: "rainforest",
    name: "Rainforest",
    agent: "wildlife",
    keywords: ["rainforest", "rainforests", "jungle", "canopy"],
    summary:
      "Rainforests are layered ecosystems with high biodiversity, warm temperatures, and heavy rainfall that support countless plant and animal species.",
    facts: [
      "The canopy receives much of the sunlight and hosts many birds, insects, and arboreal mammals.",
      "Rainforests store large amounts of carbon and help regulate climate.",
      "Deforestation reduces habitat, biodiversity, and ecosystem stability."
    ],
    followUps: ["layers", "biodiversity", "conservation"]
  },
  {
    id: "wetlands",
    name: "Wetlands",
    agent: "wildlife",
    keywords: ["wetland", "wetlands", "marsh", "swamp", "mangrove"],
    summary:
      "Wetlands are water-linked ecosystems that support rich biodiversity and help filter water, buffer floods, and store carbon.",
    facts: [
      "Examples include marshes, swamps, bogs, and mangroves.",
      "Wetlands often serve as breeding or nursery habitats for fish, birds, amphibians, and insects.",
      "Protecting wetlands can improve both wildlife health and human resilience to flooding."
    ],
    followUps: ["ecosystem services", "species", "conservation"]
  },
  {
    id: "food-chain",
    name: "Food Chain",
    agent: "wildlife",
    keywords: ["food chain", "food web", "predator", "prey", "ecosystem"],
    summary:
      "A food chain describes how energy moves through living systems, while a food web shows many feeding relationships linked together.",
    facts: [
      "Producers such as plants and algae capture energy that supports higher trophic levels.",
      "Herbivores eat producers, and carnivores or omnivores feed at higher levels.",
      "When one species changes, effects can ripple through the wider food web."
    ],
    followUps: ["energy flow", "trophic levels", "examples"]
  },
  {
    id: "camouflage",
    name: "Camouflage",
    agent: "wildlife",
    keywords: ["camouflage", "mimicry", "adaptation", "adaptations"],
    summary:
      "Camouflage is an adaptation that helps animals avoid predators, approach prey, or blend into their environment.",
    facts: [
      "Some animals rely on color patterns, while others also mimic textures or shapes.",
      "Camouflage can change with seasons, growth stages, or immediate surroundings.",
      "Related strategies include mimicry, warning coloration, and disruptive patterning."
    ],
    followUps: ["examples", "adaptations", "survival"]
  }
];

const agentProfiles = {
  general: {
    id: "general",
    label: "General Agent",
    description: "Handles broad questions outside the wildlife-specific domain.",
    promptHint:
      "Answer general questions clearly and directly. Use any supplied local notes first, and if there are no matching notes, answer conservatively without pretending the topic is about wildlife.",
    genericGuidance:
      "I can handle broad general questions too. Wildlife is my strongest local domain, but I can still help with general topics, definitions, history, people, ideas, and explanations."
  },
  animal: {
    id: "animal",
    label: "Animal Agent",
    description: "Focuses on mammals, birds, reptiles, and general animal biology.",
    promptHint:
      "Explain animal behavior, diet, habitat, adaptations, classification, and conservation in a friendly educational tone.",
    genericGuidance:
      "I can help with mammals, birds, reptiles, and animal biology, including habitat, diet, behavior, and conservation."
  },
  insect: {
    id: "insect",
    label: "Insect Agent",
    description: "Focuses on insects, metamorphosis, colonies, pollinators, and small organisms.",
    promptHint:
      "Explain insect life cycles, pollination, colony behavior, and ecosystem roles clearly and accurately.",
    genericGuidance:
      "I can help with insects, pollinators, metamorphosis, and how small organisms support ecosystems."
  },
  fish: {
    id: "fish",
    label: "Fish Agent",
    description: "Focuses on fish, aquatic species, and marine life.",
    promptHint:
      "Explain aquatic life, marine habitats, migration, adaptations, and food webs in a simple way.",
    genericGuidance:
      "I can help with fish, marine life, aquatic habitats, and underwater adaptations."
  },
  wildlife: {
    id: "wildlife",
    label: "Wildlife Agent",
    description: "Focuses on ecosystems, habitats, biodiversity, and environmental relationships.",
    promptHint:
      "Explain ecosystems, biodiversity, environmental change, and habitat relationships with clear examples.",
    genericGuidance:
      "I can help with ecosystems, habitats, biodiversity, food webs, and conservation topics."
  }
};

const offlineProfiles = [
  {
    id: "dog",
    name: "Dog",
    agent: "animal",
    keywords: [
      "dog",
      "dogs",
      "canine",
      "canines",
      "indian dog",
      "indian dogs",
      "pariah dog",
      "pariah dogs",
      "street dog",
      "street dogs"
    ],
    overview:
      "Dogs are domesticated canids known for strong social intelligence, trainability, and close relationships with humans.",
    traits:
      "They usually have excellent smell and hearing, flexible social behavior, and body shapes that vary widely across breeds and landraces.",
    habitat:
      "Dogs can live as pets, working animals, village dogs, or free-ranging community dogs depending on the local environment.",
    diet:
      "Dogs are omnivorous scavengers with a meat-leaning diet, and healthy diets usually balance protein, fat, and safe carbohydrate sources.",
    behavior:
      "They read social cues well, form strong bonds, defend territory, and can adapt quickly to human-dominated landscapes.",
    importance:
      "Dogs support people through companionship, guarding, herding, rescue work, and detection tasks.",
    regionalNotes: [
      {
        keywords: ["india", "indian"],
        text:
          "In India, this often refers to native Indian dogs, especially Indian pariah dogs or Indie dogs. They are an old regional landrace, but not every Indian street dog is a pure Indian pariah dog because many free-ranging dogs are mixed."
      }
    ],
    followUps: ["diet", "behavior", "native Indian breeds", "street dogs versus pet dogs"]
  },
  {
    id: "cat",
    name: "Cat",
    agent: "animal",
    keywords: ["cat", "cats", "feline", "felines", "kitten", "kittens"],
    overview:
      "Cats are agile carnivorous mammals with strong hunting instincts, flexible bodies, and sharp night-oriented senses.",
    traits:
      "They combine stealth, jumping ability, retractable claws, and sensitive whiskers to explore and hunt efficiently.",
    habitat:
      "Domestic cats live closely with humans, while wild cats occupy habitats ranging from forests and grasslands to deserts.",
    diet:
      "Cats are obligate carnivores, which means animal-based nutrients are central to their biology.",
    behavior:
      "They are often territorial, curious, and independent, but many also form strong social bonds.",
    importance:
      "Cats help control small prey populations and are one of the most widespread companion animals."
  },
  {
    id: "lion",
    name: "Lion",
    agent: "animal",
    keywords: ["lion", "lions", "big cat", "big cats", "mane"],
    overview:
      "Lions are powerful social cats best known for living in prides and hunting cooperatively in open habitats.",
    traits:
      "They rely on strength, teamwork, strong jaws, and excellent low-light vision when hunting.",
    habitat:
      "Most lions live in savannas, grasslands, and open woodlands where they can find large prey.",
    diet:
      "Lions are carnivores that feed mainly on medium to large herbivores.",
    behavior:
      "Females often cooperate in hunting and cub care, while males commonly defend pride territory.",
    conservation:
      "Habitat loss, prey decline, and conflict with humans are major pressures on lion populations."
  },
  {
    id: "leopard",
    name: "Leopard",
    agent: "animal",
    keywords: ["leopard", "leopards", "rosette", "rosettes"],
    overview:
      "Leopards are adaptable solitary big cats famous for stealth, climbing skill, and wide habitat tolerance.",
    traits:
      "Their spotted coat provides camouflage, and their strength allows them to drag prey into trees.",
    habitat:
      "Leopards can live in forests, grasslands, mountains, and even some human-edge landscapes.",
    diet:
      "They are carnivores with a flexible diet that includes small and medium vertebrates.",
    behavior:
      "Leopards usually hunt alone, most often by stalking and ambushing prey."
  },
  {
    id: "deer",
    name: "Deer",
    agent: "animal",
    keywords: ["deer", "stag", "doe", "antelers", "antlers"],
    overview:
      "Deer are hoofed herbivores that depend on alert senses, speed, and habitat awareness to avoid predators.",
    traits:
      "Many species have strong hearing and smell, and males of some species grow antlers used in competition.",
    habitat:
      "Deer live in forests, grasslands, shrublands, and mountain habitats depending on the species.",
    diet:
      "They mainly eat leaves, shoots, grasses, fruits, and other plant material.",
    behavior:
      "Many deer are cautious and crepuscular, meaning they are most active around dawn and dusk."
  },
  {
    id: "monkey",
    name: "Monkey",
    agent: "animal",
    keywords: ["monkey", "monkeys", "primate", "primates", "macaque", "langur"],
    overview:
      "Monkeys are intelligent social primates with flexible hands, strong learning ability, and complex group behavior.",
    traits:
      "They often rely on vision, climbing skill, social signals, and memory to find food and avoid danger.",
    habitat:
      "Many monkeys live in forests, but some species adapt to rocky areas, grasslands, or urban edges.",
    diet:
      "Monkey diets vary by species and may include fruit, leaves, seeds, insects, and small animals.",
    behavior:
      "They often live in troops with social hierarchies, grooming behavior, and vocal communication."
  },
  {
    id: "snake",
    name: "Snake",
    agent: "animal",
    keywords: ["snake", "snakes", "serpent", "serpents", "venomous", "python", "cobra"],
    overview:
      "Snakes are limbless reptiles that use flexible bodies, strong sensing, and specialized jaws to survive in many habitats.",
    traits:
      "Different snakes rely on constriction, venom, camouflage, or rapid striking depending on the species.",
    habitat:
      "They occur in forests, grasslands, wetlands, deserts, farms, and rocky habitats.",
    diet:
      "Snakes usually eat whole prey such as rodents, frogs, birds, fish, eggs, or other reptiles.",
    behavior:
      "Most snakes avoid conflict with humans and prefer hiding or escaping unless threatened."
  },
  {
    id: "crocodile",
    name: "Crocodile",
    agent: "animal",
    keywords: ["crocodile", "crocodiles", "gharial", "alligator", "reptile"],
    overview:
      "Crocodilians are large semiaquatic reptiles built for ambush hunting, powerful swimming, and strong bite force.",
    traits:
      "They have armored bodies, eyes and nostrils positioned high on the head, and muscular tails for propulsion.",
    habitat:
      "They live in rivers, wetlands, estuaries, mangroves, and other warm freshwater or brackish habitats.",
    diet:
      "They feed on fish, birds, reptiles, and mammals depending on body size and local prey.",
    behavior:
      "They often wait motionless before short explosive attacks and may bask to regulate body temperature."
  },
  {
    id: "eagle",
    name: "Eagle",
    agent: "animal",
    keywords: ["eagle", "eagles", "raptor", "raptors"],
    overview:
      "Eagles are powerful birds of prey with sharp vision, hooked beaks, and strong talons adapted for hunting.",
    traits:
      "Their eyesight can detect prey from long distances, and broad wings support soaring flight.",
    habitat:
      "Eagles live in mountains, forests, open country, wetlands, and coastal regions depending on the species.",
    diet:
      "They usually feed on fish, birds, mammals, or carrion.",
    behavior:
      "Many eagles defend nesting territories and use height and thermals to travel efficiently."
  },
  {
    id: "owl",
    name: "Owl",
    agent: "animal",
    keywords: ["owl", "owls", "nocturnal bird", "nocturnal birds"],
    overview:
      "Owls are mostly nocturnal birds of prey known for silent flight, strong hearing, and forward-facing eyes.",
    traits:
      "Facial discs help funnel sound, while soft feather structures reduce flight noise.",
    habitat:
      "Owls can live in forests, farmland, deserts, wetlands, and urban edges if prey and nesting sites are available.",
    diet:
      "Most owls feed on rodents, insects, small birds, reptiles, or amphibians.",
    behavior:
      "They often hunt at night from perches or low silent flight."
  },
  {
    id: "frog",
    name: "Frog",
    agent: "animal",
    keywords: ["frog", "frogs", "toad", "toads", "amphibian", "amphibians"],
    overview:
      "Frogs are amphibians that connect aquatic and terrestrial ecosystems through their life cycle and feeding behavior.",
    traits:
      "They rely on moist skin, strong hind legs, camouflage, and sound-based communication.",
    habitat:
      "Frogs commonly live near ponds, wetlands, streams, forests, and rainy habitats.",
    diet:
      "Most adult frogs eat insects and other small invertebrates, while tadpoles often have different diets.",
    behavior:
      "Their calls are especially important during breeding seasons and vary widely between species.",
    conservation:
      "Frogs are sensitive to pollution and habitat loss, so they can be useful indicators of ecosystem health."
  },
  {
    id: "dolphin",
    name: "Dolphin",
    agent: "fish",
    keywords: ["dolphin", "dolphins", "marine mammal", "marine mammals"],
    overview:
      "Dolphins are intelligent aquatic mammals known for social behavior, communication, and coordinated hunting.",
    traits:
      "They use streamlined bodies, echolocation, and strong social learning to navigate and find prey.",
    habitat:
      "Different species live in oceans, coastal waters, estuaries, and in some cases rivers.",
    diet:
      "They mainly eat fish, squid, and other small marine animals.",
    behavior:
      "Many dolphins live in pods and cooperate while feeding or caring for young."
  },
  {
    id: "turtle",
    name: "Turtle",
    agent: "fish",
    keywords: ["turtle", "turtles", "sea turtle", "sea turtles", "terrapin"],
    overview:
      "Turtles are shelled reptiles adapted for life on land, in freshwater, or in the sea depending on the species.",
    traits:
      "Their shells protect the body, and limb shape changes greatly between terrestrial, freshwater, and marine turtles.",
    habitat:
      "They occur in oceans, rivers, wetlands, forests, and sandy nesting areas.",
    diet:
      "Turtle diets vary and may include plants, jellyfish, algae, insects, mollusks, or small animals.",
    behavior:
      "Many species migrate, bask to regulate body temperature, and return to specific nesting zones."
  }
];

module.exports = {
  wildlifeKnowledge,
  agentProfiles,
  offlineProfiles
};
