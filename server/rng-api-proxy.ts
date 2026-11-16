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
const CACHE_MAX_BYTES = 512 * 1024;
const CACHE_MAX_ENTRIES = 300;
const AVATAR_MAP_TTL_MS = 25_000;
const AVATAR_IMAGE_TTL_MS = 5 * 60_000;
const PROFILE_TTL_MS = 15_000;
type CachedResponse = { status: number; contentType: string; cacheControl?: string; body: Buffer; expires: number };
const responseCache = new Map<string, CachedResponse>();
const responseLoads = new Map<string, Promise<CachedResponse>>();

function getCached(pathname: string) {
  const item = responseCache.get(pathname);
  if (!item) return null;
  if (item.expires <= Date.now()) {
    responseCache.delete(pathname);
    return null;
  }
  return item;
}

function setCached(pathname: string, item: CachedResponse) {
  if (item.status < 200 || item.status >= 300 || item.body.length > CACHE_MAX_BYTES) return;
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(pathname, item);
}

function invalidateProfileCache() {
  for (const key of Array.from(responseCache.keys())) {
    const pathname = new URL(key, "http://agenda.invalid").pathname;
    if (pathname === "/api/profile") responseCache.delete(key);
  }
  for (const key of Array.from(responseLoads.keys())) {
    const pathname = new URL(key, "http://agenda.invalid").pathname;
    if (pathname === "/api/profile") responseLoads.delete(key);
  }
}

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

    // A profile/showcase write (for example choosing slot #3) must be visible
    // immediately on the next profile read; never serve a pre-write snapshot.
    if (req.method !== "GET") invalidateProfileCache();

    // Les lectures publiques d’avatars sont identiques pour tous les visiteurs.
    // Un cache court évite de solliciter l’amont à chaque ouverture de page ; les
    // écritures et toutes les autres routes continuent de passer directement.
    const query = new URL(upstreamPath, "http://agenda.invalid").searchParams;
    const cacheable = req.method === "GET" && pathname === "/api/profile" &&
      (query.has("avatars") || query.has("avatar") ||
        (query.has("name") && !query.has("lite")));
    const cacheKey = cacheable ? upstreamPath : "";
    const cached = cacheKey ? getCached(cacheKey) : null;
    if (cached) {
      res.status(cached.status).setHeader("content-type", cached.contentType);
      if (cached.cacheControl) res.setHeader("cache-control", cached.cacheControl);
      res.send(cached.body);
      return;
    }

    const load = async (): Promise<CachedResponse> => {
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
        return {
          status: upstream.status,
          contentType,
          cacheControl: upstream.headers.get("cache-control") || undefined,
          body: Buffer.from(await upstream.arrayBuffer()),
          expires: Date.now() + (query.has("avatar") ? AVATAR_IMAGE_TTL_MS : query.has("avatars") ? AVATAR_MAP_TTL_MS : PROFILE_TTL_MS),
        };
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      const pending = cacheKey && responseLoads.get(cacheKey);
      const result = pending || load();
      if (cacheKey && !pending) responseLoads.set(cacheKey, result);
      const response = await result;
      if (cacheKey && !pending) {
        responseLoads.delete(cacheKey);
        setCached(cacheKey, response);
      }
      res.status(response.status).setHeader("content-type", response.contentType);
      if (response.cacheControl) res.setHeader("cache-control", response.cacheControl);
      res.send(response.body);
    } catch (error) {
      if (cacheKey) responseLoads.delete(cacheKey);
      const message = error instanceof Error && error.name === "AbortError"
        ? "RNG server timeout"
        : "RNG server unavailable";
      res.status(502).json({ error: message });
    }
  });
}
