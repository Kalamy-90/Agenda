import type { Express, Request, Response } from "express";

const RNG_API_ORIGIN = "https://db.rng-infinite.com";
const ALLOWED_METHODS = new Set(["GET", "POST", "OPTIONS"]);
const ALLOWED_PATHS = new Set([
  "/api/auth",
  "/api/roll",
  "/api/history",
  "/api/profile",
  "/api/leaderboard",
  "/api/shop",
  "/api/quests",
  "/api/name",
  "/api/title",
  "/api/friends",
  "/api/room",
  "/api/site",
  "/api/discord",
]);
const MAX_BODY_BYTES = 64 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 300;
const hits = new Map<string, { started: number; count: number }>();

function clientKey(req: Request) {
  // Do not trust a user-supplied X-Forwarded-For value. The public Agenda
  // relay is rate-limited per socket address; the upstream RNG has its own
  // authentication and limits.
  return req.socket.remoteAddress || "unknown";
}

function limited(req: Request) {
  const now = Date.now();
  if (hits.size > 10_000) {
    hits.forEach((value, key) => {
      if (now - value.started > RATE_WINDOW_MS) hits.delete(key);
    });
  }
  const key = clientKey(req);
  const current = hits.get(key);
  if (!current || now - current.started > RATE_WINDOW_MS) {
    hits.set(key, { started: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > RATE_MAX;
}

/**
 * Relays only RNG's public /api/* endpoints through Agenda's own origin.
 * The upstream origin is fixed; this is not an open proxy and never accepts a URL from the client.
 */
export function registerRngApiProxy(app: Express) {
  app.use("/rng-api", async (req: Request, res: Response) => {
    const upstreamPath = req.originalUrl.replace(/^\/rng-api/, "");
    const pathname = new URL(upstreamPath, "http://agenda.invalid").pathname;
    if (!ALLOWED_METHODS.has(req.method) || !ALLOWED_PATHS.has(pathname)) {
      res.status(404).json({ error: "Unknown RNG API path" });
      return;
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    const contentLength = Number(req.headers["content-length"] || 0);
    if (contentLength > MAX_BODY_BYTES) {
      res.status(413).json({ error: "RNG request body is too large" });
      return;
    }
    if (limited(req)) {
      res.status(429).json({ error: "Too many RNG requests, slow down" });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const hasBody = req.method !== "GET";
      const upstream = await fetch(`${RNG_API_ORIGIN}${upstreamPath}`, {
        method: req.method,
        headers: hasBody
          ? { "content-type": "application/json", accept: "application/json" }
          : { accept: "application/json" },
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
        signal: controller.signal,
      });
      const contentType = upstream.headers.get("content-type") || "application/json";
      const cacheControl = upstream.headers.get("cache-control");
      const contentLength = upstream.headers.get("content-length");
      res.status(upstream.status).setHeader("content-type", contentType);
      if (cacheControl) res.setHeader("cache-control", cacheControl);
      if (contentLength) res.setHeader("content-length", contentLength);
      // Les avatars sont des JPEG : ne jamais utiliser text() ici, qui corrompt les octets
      // avant qu'Express ne les renvoie au navigateur.
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      const message = error instanceof Error && error.name === "AbortError"
        ? "RNG server timeout"
        : "RNG server unavailable";
      res.status(502).json({ error: message });
    } finally {
      clearTimeout(timeout);
    }
  });
}
