# AIpedia

**AIpedia - Ask Anything About Wildlife**

AIpedia is a complete local starter project for a local-first knowledge chatbot with strong wildlife coverage. It includes a browser chat interface, an agent router that specializes by topic, a built-in knowledge base, and optional **Ollama** integration for richer AI-generated answers.

This version works end to end in two modes:

- **Fallback knowledge mode**: Works immediately with the built-in local notes and curated seed topics.
- **Ollama mode**: Automatically uses your local model when Ollama is installed and running.

## What is included

- **General Agent** for broad questions outside the wildlife-specific domain
- **Animal Agent** for land animals, behavior, and adaptations
- **Insect Agent** for insects, pollination, and metamorphosis
- **Fish Agent** for fish, marine life, and aquatic biology
- **Wildlife Agent** for ecosystems, habitats, and biodiversity
- A clean chat UI built with plain HTML, CSS, and JavaScript
- A Node.js server built with only core modules
- Local routing logic that sends questions to the best-fit agent
- A small built-in knowledge base and curated seed corpus for immediate answers
- A learn-from-URL pipeline that saves new topics locally
- Full-page storage with chunked retrieval and base64 image assets

## Project structure

- `server.js` - HTTP server and API routes
- `src/agent-router.js` - agent selection logic
- `src/knowledge-base.js` - wildlife facts and agent profiles
- `src/ollama-client.js` - local Ollama integration
- `src/url-learning.js` - URL extraction and topic learning
- `src/learned-topic-store.js` - persistent learned-topic storage
- `src/fallback-response.js` - built-in answer generator
- `src/wildpedia-service.js` - chat orchestration
- `data/learned-topics.json` - saved learned topics
- `data/topic-documents/` - full imported page documents
- `data/topic-image-assets/` - stored base64 image assets
- `public/` - browser UI

## Requirements

You need:

- **Node.js 18 or later**

Optional but recommended:

- **Ollama**
- A local model such as `llama3.2` or `mistral`

## How to run

1. Start the app:

```bash
npm start
```

2. Open:

```text
http://127.0.0.1:3000
```

## Learn from URLs

AIpedia can teach itself new topics from article pages.

1. Open the app in your browser
2. Paste an article URL into the **Teach from a URL** panel and choose:
   - how many pages to import
   - how deep to follow related links
   - whether to store page images in base64 assets
3. Click **Learn URL**
4. Or just paste the URL directly into the main chat box to import a single page
5. Ask the chatbot about the newly learned topic

What it saves automatically:

- topic name
- summary
- key facts
- agent type
- source URL
- follow-up prompts
- full extracted sections
- chunked searchable document text
- related internal links
- optional base64 image assets

Learned topics are stored in:

```text
data/learned-topics.json
```

Full imported page content is stored in:

```text
data/topic-documents/
```

Base64 image assets are stored in:

```text
data/topic-image-assets/
```

## How to enable Ollama

If you want full local LLM responses instead of only the built-in knowledge mode:

1. Install Ollama from [ollama.com](https://ollama.com)
2. Pull a model:

```bash
ollama pull llama3.2
```

3. Start Ollama:

```bash
ollama serve
```

4. Start AIpedia:

```bash
npm start
```

The app will detect Ollama automatically at `http://127.0.0.1:11434`.

## Environment variables

You can customize the server or model:

```bash
PORT=3000
HOST=127.0.0.1
SITE_URL=https://your-domain.com
OLLAMA_HOST=http://127.0.0.1:11434
OLLAMA_MODEL=llama3.2
AIPEDIA_LEARNED_TOPICS_FILE=/data/learned-topics.json
AIPEDIA_ADMIN_ID=your-admin@example.com
AIPEDIA_ADMIN_PASSWORD=use-a-long-random-password
```

For production SEO, set `SITE_URL` to your live domain so AIpedia renders:

- canonical URLs
- Open Graph and Twitter image URLs
- `robots.txt`
- `sitemap.xml`
- the web manifest

## Example questions

- `Why are bees important to ecosystems?`
- `How do salmon find their way back to rivers?`
- `How do tigers survive in the wild?`
- `What do wetlands do for wildlife?`
- `Explain camouflage with examples.`

## Important things to remember

- The app already works without Ollama, but answers are limited to the built-in knowledge base.
- Learned URL topics also work without Ollama because they are saved into the local fallback knowledge layer.
- The repo ships with a curated seed corpus only; unrelated or low-quality scraped topics are intentionally excluded from the production bundle.
- Installing Ollama makes responses much more flexible and conversational.
- Set `SITE_URL` in production so search engines and social previews use the correct domain.
- The app is designed to scale better than a single JSON summary file, but “unlimited” still depends on your machine’s disk, memory, and the size of the pages you import.
- For smoother large imports, increase `Pages` and `Depth` gradually instead of trying to crawl huge sites in one jump.
- If you want a bigger project later, the next step is adding a database and a real wildlife dataset pipeline.

## Deploy On Railway

Railway is the easiest production host for this project because AIpedia writes learned topics and image data to local files.

1. Push this repo to GitHub
2. Create a new Railway project from the GitHub repo
3. Add a persistent volume and mount it at:

```text
/data
```

4. Set these Railway environment variables:

```bash
HOST=0.0.0.0
PORT=3000
SITE_URL=https://your-domain.com
AIPEDIA_LEARNED_TOPICS_FILE=/data/learned-topics.json
AIPEDIA_ADMIN_ID=your-admin@example.com
AIPEDIA_ADMIN_PASSWORD=use-a-long-random-password
```

5. Deploy
6. Open the generated Railway domain
7. Add your custom domain in Railway and update `SITE_URL`

This repo includes a `railway.toml` file with:

- `npm start` as the start command
- `/api/health` as the health check path
- restart-on-failure behavior

Important:

- Without the `/data` volume, new learned topics will not persist reliably across redeploys.
- If you plan to run Ollama too, use a VPS instead of Railway.

## Admin route

AIpedia now includes a protected admin route at:

```text
/admin
```

Notes:

- There is no public button linking to it from the main app.
- Set `AIPEDIA_ADMIN_ID` and `AIPEDIA_ADMIN_PASSWORD` on the server.
- If you do not set them, admin login stays disabled and the UI will show a setup error.
- Example:

```text
ID: your-admin@example.com
Password: use-a-long-random-password
```

- After login, the admin page shows a live preview of the public app and a direct chat panel side by side.

## Next upgrade ideas

- Store chat history in a database
- Add more wildlife datasets
- Add citations and source cards
- Add voice input and speech output
- Add Airbyte-based data ingestion for external biodiversity sources
