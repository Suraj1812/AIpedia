const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  getCorpusStats,
  getImageDataUriForTopic,
  hydrateImageDataUriForTopic,
  getLearnedTopicDocument
} = require("./src/learned-topic-store");
const { applyTemplate, buildSecurityHeaders, buildTemplateData } = require("./src/site-seo");
const {
  importCorpusFromUrl,
  queryLearnedTopics,
  routeWildpediaMessage,
  getHealthSnapshot,
  learnTopicFromUrl,
  listLearnedTopics
} = require("./src/wildpedia-service");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"];
const ADMIN_ID = String(process.env.AIPEDIA_ADMIN_ID || process.env.ADMIN_ID || "").trim();
const ADMIN_PASSWORD = String(
  process.env.AIPEDIA_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || ""
);
const ADMIN_AUTH_CONFIGURED = Boolean(ADMIN_ID && ADMIN_PASSWORD);
const ADMIN_SESSION_COOKIE = "aipedia_admin";
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map();

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

function decodeDataUri(dataUri) {
  const match = String(dataUri || "").match(/^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.+)$/);

  if (!match) {
    return null;
  }

  try {
    return {
      mimeType: match[1] || "application/octet-stream",
      buffer: Buffer.from(match[2], "base64")
    };
  } catch (error) {
    return null;
  }
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...buildSecurityHeaders()
  });
  response.end(JSON.stringify(payload));
}

function getLearnOptions(body) {
  return {
    maxPages: body.maxPages,
    maxDepth: body.maxDepth,
    sameHostOnly: body.sameHostOnly,
    includeImages: body.includeImages,
    maxImagesPerPage: body.maxImagesPerPage,
    maxImageBytes: body.maxImageBytes,
    maxRelatedUrlsPerPage: body.maxRelatedUrlsPerPage
  };
}

function parseCookies(request) {
  const cookieHeader = request.headers.cookie;

  if (!cookieHeader) {
    return {};
  }

  return cookieHeader.split(";").reduce((cookies, pair) => {
    const separatorIndex = pair.indexOf("=");
    const rawName = separatorIndex >= 0 ? pair.slice(0, separatorIndex) : pair;
    const rawValue = separatorIndex >= 0 ? pair.slice(separatorIndex + 1) : "";
    const name = rawName.trim();

    if (!name) {
      return cookies;
    }

    try {
      cookies[name] = decodeURIComponent(rawValue.trim());
    } catch (error) {
      cookies[name] = rawValue.trim();
    }

    return cookies;
  }, {});
}

function isSecureRequest(request) {
  const forwardedProto = request.headers["x-forwarded-proto"];

  if (typeof forwardedProto === "string" && forwardedProto.trim()) {
    return forwardedProto.split(",")[0].trim() === "https";
  }

  return Boolean(request.socket && request.socket.encrypted);
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(String(value || ""))}`];

  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(Number(options.maxAge) || 0))}`);
  }

  if (options.path) {
    parts.push(`Path=${options.path}`);
  }

  if (options.httpOnly) {
    parts.push("HttpOnly");
  }

  if (options.sameSite) {
    parts.push(`SameSite=${options.sameSite}`);
  }

  if (options.secure) {
    parts.push("Secure");
  }

  return parts.join("; ");
}

function appendSetCookie(response, cookieValue) {
  const existing = response.getHeader("Set-Cookie");

  if (!existing) {
    response.setHeader("Set-Cookie", cookieValue);
    return;
  }

  if (Array.isArray(existing)) {
    response.setHeader("Set-Cookie", [...existing, cookieValue]);
    return;
  }

  response.setHeader("Set-Cookie", [existing, cookieValue]);
}

function cleanupExpiredAdminSessions() {
  const now = Date.now();

  adminSessions.forEach((session, token) => {
    if (!session || session.expiresAt <= now) {
      adminSessions.delete(token);
    }
  });
}

function getAdminSession(request) {
  cleanupExpiredAdminSessions();

  const cookies = parseCookies(request);
  const token = cookies[ADMIN_SESSION_COOKIE];

  if (!token) {
    return null;
  }

  const session = adminSessions.get(token);
  if (!session) {
    return null;
  }

  if (session.expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return null;
  }

  return {
    token,
    ...session
  };
}

function setAdminSessionCookie(request, response, token, maxAgeSeconds) {
  appendSetCookie(
    response,
    serializeCookie(ADMIN_SESSION_COOKIE, token, {
      maxAge: maxAgeSeconds,
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure: isSecureRequest(request)
    })
  );
}

function createAdminSession(request, response) {
  const token = crypto.randomUUID();
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;

  adminSessions.set(token, {
    id: ADMIN_ID,
    createdAt: new Date().toISOString(),
    expiresAt
  });

  setAdminSessionCookie(request, response, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));

  return {
    token,
    expiresAt
  };
}

function clearAdminSession(request, response) {
  const session = getAdminSession(request);

  if (session) {
    adminSessions.delete(session.token);
  }

  setAdminSessionCookie(request, response, "", 0);
}

function safeCompare(value, expected) {
  const valueBuffer = Buffer.from(String(value || ""));
  const expectedBuffer = Buffer.from(String(expected || ""));

  if (valueBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(valueBuffer, expectedBuffer);
}

function getAdminSetupError() {
  return "Admin login is not configured. Set AIPEDIA_ADMIN_ID and AIPEDIA_ADMIN_PASSWORD on the server.";
}

function getCacheControl(extension) {
  if ([".html", ".css", ".js", ".webmanifest"].includes(extension)) {
    return "public, max-age=0, must-revalidate";
  }

  if ([".xml", ".txt"].includes(extension)) {
    return "public, max-age=3600, stale-while-revalidate=86400";
  }

  return "public, max-age=604800, stale-while-revalidate=86400";
}

function sendFile(response, filePath, requestPath, request) {
  const extension = path.extname(filePath);
  const shouldTemplate = [".html", ".xml", ".txt", ".webmanifest"].includes(extension);
  const encoding = shouldTemplate ? "utf8" : undefined;

  fs.readFile(filePath, encoding, (error, data) => {
    if (error) {
      sendJson(response, 404, { error: "File not found." });
      return;
    }

    const output = shouldTemplate
      ? applyTemplate(data, buildTemplateData(request, requestPath), {
          escapeHtml: extension === ".html"
        })
      : data;
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[extension] || "application/octet-stream",
      "Cache-Control": getCacheControl(extension),
      ...buildSecurityHeaders()
    });
    response.end(output);
  });
}

function getRequestBody(request) {
  return new Promise((resolve, reject) => {
    let rawBody = "";

    request.on("data", (chunk) => {
      rawBody += chunk.toString();

      if (rawBody.length > 1_000_000) {
        reject(new Error("Request body too large."));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!rawBody) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(rawBody));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    request.on("error", reject);
  });
}

function serveStaticAsset(requestPath, request, response) {
  const safePath = requestPath === "/" ? "/index.html" : requestPath;
  const normalizedPath = path.normalize(safePath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, normalizedPath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(response, 403, { error: "Forbidden." });
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendJson(response, 404, { error: "Not found." });
      return;
    }

    sendFile(response, filePath, requestPath, request);
  });
}

const server = http.createServer(async (request, response) => {
  if (!request.url) {
    sendJson(response, 400, { error: "Missing URL." });
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host || `${HOST}:${PORT}`}`);

  if (request.method === "GET" && (url.pathname === "/admin" || url.pathname === "/admin/")) {
    sendFile(response, path.join(PUBLIC_DIR, "admin.html"), "/admin", request);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/admin/session") {
    if (!ADMIN_AUTH_CONFIGURED) {
      sendJson(response, 503, {
        authenticated: false,
        error: getAdminSetupError()
      });
      return;
    }

    const session = getAdminSession(request);

    if (!session) {
      sendJson(response, 401, {
        authenticated: false
      });
      return;
    }

    sendJson(response, 200, {
      authenticated: true,
      id: session.id,
      expiresAt: new Date(session.expiresAt).toISOString()
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/admin/login") {
    try {
      if (!ADMIN_AUTH_CONFIGURED) {
        sendJson(response, 503, {
          error: getAdminSetupError()
        });
        return;
      }

      const body = await getRequestBody(request);
      const adminId = typeof body.id === "string" ? body.id.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";

      if (!adminId || !password) {
        sendJson(response, 400, {
          error: "Admin ID and password are required."
        });
        return;
      }

      if (!safeCompare(adminId, ADMIN_ID) || !safeCompare(password, ADMIN_PASSWORD)) {
        sendJson(response, 401, {
          error: "Invalid admin credentials."
        });
        return;
      }

      const session = createAdminSession(request, response);
      sendJson(response, 200, {
        ok: true,
        id: ADMIN_ID,
        expiresAt: new Date(session.expiresAt).toISOString()
      });
    } catch (error) {
      sendJson(response, 500, {
        error: error.message || "Admin login failed."
      });
    }
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/admin/logout") {
    clearAdminSession(request, response);
    sendJson(response, 200, {
      ok: true
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/health") {
    const snapshot = await getHealthSnapshot();
    sendJson(response, 200, snapshot);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/topics") {
    const result = queryLearnedTopics({
      query: url.searchParams.get("q") || "",
      agent: url.searchParams.get("agent") || "all",
      sort: url.searchParams.get("sort") || "",
      direction: url.searchParams.get("direction") || "",
      limit: url.searchParams.get("limit") || 18,
      offset: url.searchParams.get("offset") || 0
    });
    sendJson(response, 200, {
      ...result,
      corpus: getCorpusStats()
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/corpus") {
    sendJson(response, 200, {
      corpus: getCorpusStats(),
      topics: listLearnedTopics()
    });
    return;
  }

  const topicDocumentMatch = url.pathname.match(/^\/api\/topics\/([^/]+)$/);
  if (request.method === "GET" && topicDocumentMatch) {
    const topicId = decodeURIComponent(topicDocumentMatch[1]);
    const document = getLearnedTopicDocument(topicId);

    if (!document) {
      sendJson(response, 404, { error: "Topic not found." });
      return;
    }

    sendJson(response, 200, document);
    return;
  }

  const topicImageMatch = url.pathname.match(/^\/api\/topics\/([^/]+)\/images\/([^/]+)$/);
  if (request.method === "GET" && topicImageMatch) {
    const topicId = decodeURIComponent(topicImageMatch[1]);
    const imageId = decodeURIComponent(topicImageMatch[2]);
    let dataUri = getImageDataUriForTopic(topicId, imageId);

    if (!dataUri) {
      dataUri = await hydrateImageDataUriForTopic(topicId, imageId);
    }

    if (!dataUri) {
      const document = getLearnedTopicDocument(topicId);
      const sourceImage =
        document && Array.isArray(document.images)
          ? document.images.find((image) => image.id === imageId)
          : null;

      if (sourceImage && sourceImage.sourceUrl) {
        response.writeHead(302, {
          Location: sourceImage.sourceUrl,
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          ...buildSecurityHeaders()
        });
        response.end();
        return;
      }

      sendJson(response, 404, { error: "Image not found." });
      return;
    }

    if (url.searchParams.get("format") === "json") {
      sendJson(response, 200, {
        topicId,
        imageId,
        dataUri
      });
      return;
    }

    const decoded = decodeDataUri(dataUri);
    if (!decoded) {
      sendJson(response, 500, { error: "Stored image data is invalid." });
      return;
    }

    response.writeHead(200, {
      "Content-Type": decoded.mimeType,
      "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
      ...buildSecurityHeaders()
    });
    response.end(decoded.buffer);
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await getRequestBody(request);
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const history = Array.isArray(body.history) ? body.history : [];

      if (!message) {
        sendJson(response, 400, { error: "Message is required." });
        return;
      }

      const result = await routeWildpediaMessage({ message, history });
      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 500, {
        error: error.message || "Something went wrong while processing the chat request."
      });
    }
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/learn") {
    try {
      const body = await getRequestBody(request);
      const learnUrl = typeof body.url === "string" ? body.url.trim() : "";

      if (!learnUrl) {
        sendJson(response, 400, { error: "URL is required." });
        return;
      }

      const learnOptions = getLearnOptions(body);
      const shouldImportMultiple =
        Number(body.maxPages || 1) > 1 || Number(body.maxDepth || 0) > 0;
      const result = shouldImportMultiple
        ? await importCorpusFromUrl(learnUrl, learnOptions)
        : await learnTopicFromUrl(learnUrl, learnOptions);
      const topics = listLearnedTopics();
      sendJson(response, 200, {
        ...result,
        count: topics.length,
        corpus: getCorpusStats()
      });
    } catch (error) {
      sendJson(response, 500, {
        error: error.message || "AIpedia could not learn from that URL."
      });
    }
    return;
  }

  if (request.method === "GET") {
    serveStaticAsset(url.pathname, request, response);
    return;
  }

  sendJson(response, 405, { error: "Method not allowed." });
});

server.listen(PORT, HOST, () => {
  console.log(`AIpedia is running at http://${HOST}:${PORT}`);

  if (!ADMIN_AUTH_CONFIGURED) {
    console.warn(
      "Admin login is disabled until AIPEDIA_ADMIN_ID and AIPEDIA_ADMIN_PASSWORD are configured."
    );
  }
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log(`Received ${signal}. Shutting down AIpedia...`);
  server.close((error) => {
    if (error) {
      console.error("Shutdown error:", error);
      process.exit(1);
      return;
    }

    process.exit(0);
  });

  setTimeout(() => {
    process.exit(1);
  }, 10_000).unref();
}

SHUTDOWN_SIGNALS.forEach((signal) => {
  process.on(signal, () => shutdown(signal));
});
