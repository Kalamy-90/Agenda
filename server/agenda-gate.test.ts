import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("agenda escape-game gate", () => {
  const html = readFileSync(resolve(process.cwd(), "client/index.html"), "utf8");
  const polytrackBundle = readFileSync(
    resolve(process.cwd(), "client/public/main.bundle.js"),
    "utf8",
  );
  const polytrackApi = readFileSync(
    resolve(process.cwd(), "server/polytrack-api.ts"),
    "utf8",
  );
  const multiplayerSource = readFileSync(
    resolve(process.cwd(), "server/multiplayer.ts"),
    "utf8",
  );
  const projectConfig = readFileSync(
    resolve(process.cwd(), ".project-config.json"),
    "utf8",
  );
  const gamesPage = readFileSync(
    resolve(process.cwd(), "client/public/jeux/index.html"),
    "utf8",
  );
  const fauxPasPage = readFileSync(
    resolve(process.cwd(), "client/public/jeux/fauxpas/index.html"),
    "utf8",
  );
  const fauxPasTabletPage = readFileSync(
    resolve(process.cwd(), "client/public/jeux/fauxpas/tablette.html"),
    "utf8",
  );
  const rngPage = readFileSync(
    resolve(process.cwd(), "client/public/jeux/rng/index.html"),
    "utf8",
  );
  const rngLicense = readFileSync(
    resolve(process.cwd(), "client/public/jeux/rng/LICENSE"),
    "utf8",
  );
  const rngApp = readFileSync(
    resolve(process.cwd(), "client/public/jeux/rng/js/app.js"),
    "utf8",
  );
  const rngStyle = readFileSync(
    resolve(process.cwd(), "client/public/jeux/rng/css/style.css"),
    "utf8",
  );
  const rngShop = readFileSync(
    resolve(process.cwd(), "client/public/jeux/rng/js/shop.js"),
    "utf8",
  );
  const rngProxy = readFileSync(
    resolve(process.cwd(), "server/rng-api-proxy.ts"),
    "utf8",
  );
  const gameAliases = readFileSync(
    resolve(process.cwd(), "server/game-aliases.ts"),
    "utf8",
  );
  const storageProxy = readFileSync(
    resolve(process.cwd(), "server/_core/storageProxy.ts"),
    "utf8",
  );

  it("contains the Monday puzzle and the PolyTrack unlock condition", () => {
    expect(html).toContain("Agenda personnel");
    expect(html).not.toContain("Café avec Marie");
    expect(html).toContain('data-date="2026-12-07"');
    expect(html).toContain("id=\"editor-backdrop\"");
    expect(html).toContain("localStorage.setItem(labelFor(activeDay), value)");
    expect(html).toContain("keyword === 'polytrack'");
    expect(html).toContain("const TWITCH_URL = 'https://twitch-stream-player-776314629335.europe-west2.run.app'");
    expect(html).toContain("getDay() === 1 && keyword === 'twitch'");
    expect(html).toContain("window.open(TWITCH_URL, '_blank', 'noopener,noreferrer')");
    expect(html).toContain("const CHESS_URL = 'https://schoolschoolschool.com'");
    expect(html).toContain("getDay() === 1 && keyword === 'chess'");
    expect(html).toContain("window.open(CHESS_URL, '_blank', 'noopener,noreferrer')");
    expect(html).toContain("getDay() === 1 && keyword === 'rng'");
    expect(html).toContain("window.location.href = RNG_URL");
    expect(html).toContain("const RNG_URL = '/rng/index.html'");
    expect(html).toContain("localStorage.removeItem(labelFor(activeDay));");
    expect(html).toContain("getDay() === 1 && keyword === 'jeu'");
    expect(html).toContain("window.location.href = '/selection/index.html'");
    expect(html).toContain("agenda-empty-note-1");
    expect(html).toContain("loadScript('main.bundle.js?v=agenda-weekly-profile-fix-1')");
    expect(html).toContain("getContext('webgl2')");
    expect(html).toContain("gate.remove()");
    expect(html).toContain("sessionStorage.getItem('agenda-polytrack-active')");
    expect(html).toContain("sessionStorage.removeItem('agenda-polytrack-active')");
    expect(html).toContain("window.location.replace('/')");
    expect(html).toContain("sessionStorage.setItem('agenda-polytrack-active', '1')");
    expect(html).toContain("document.querySelector('.days').addEventListener('click'");
    expect(html).toContain("try { renderNote(day); } catch {}");
  });

  it("labels calendar cells and keeps the official PolyTrack service links", () => {
    expect(html).toContain("31 jeudi");
    expect(html).toContain("2026-12-31");
    expect(html).toContain("Décembre 2026");
    expect(html).toContain("1 mardi");
    expect(html).toContain("2 mercredi");
    expect(html).toContain("30 mercredi");
    expect(html).toContain("3 dimanche");
    expect(html).toContain("Espace personnel · vue mensuelle");
    expect(html).not.toContain("Classements · temps · map de la semaine");
    expect(polytrackBundle).toContain("location.origin+\"/\"");
    expect(polytrackBundle).toContain("multiplayer/join");
    expect(polytrackBundle).toContain("location.host");
    expect(polytrackApi).toContain('const POLYTRACK_ORIGIN = "https://vps.kodub.com"');
    expect(polytrackApi).toContain('origin: "https://www.kodub.com"');
    expect(polytrackApi).not.toContain("play.kodub.com");
  });

  it("uses Agenda as the Manus project title", () => {
    expect(projectConfig).toContain('"VITE_APP_TITLE": "agenda"');
    expect(projectConfig).not.toContain('"VITE_APP_TITLE": "Agenda PolyTrack"');
  });

  it("offers games through clean URLs", () => {
    expect(gamesPage).toContain("<title>Jeux · Agenda</title>");
    expect(gamesPage).toContain("<h1>Jeux</h1>");
    expect(gamesPage).toContain('href="/fauxpas/index.html"');
    expect(gamesPage).toContain('href="/rng/index.html"');
    expect(gamesPage).not.toContain('href="/jeux/fauxpas/index.html"');
    expect(gamesPage).not.toContain('href="/jeux/rng/index.html"');
    for (const page of [fauxPasPage, fauxPasTabletPage]) {
      expect(page).toContain("navigation?.type === 'reload'");
      expect(page).toContain("window.location.replace('/')");
    }
    expect(rngPage).toContain("navigationEntry?.type === 'reload'");
    expect(rngPage).toContain("location.replace('/')");
    expect(gameAliases).toContain('"selection", "fauxpas", "rng"');
    expect(gameAliases).toContain("res.sendFile(target)");
  });

  it("integrates the MIT-licensed RNG Infinite web game", () => {
    expect(rngPage).toContain("<title>RNG∞</title>");
    expect(rngPage).toContain('src="js/app.js');
    expect(rngLicense).toContain("MIT License");
    expect(rngApp).toContain("Choose your player name");
    expect(rngApp).toContain("Sign in with a name and password");
    expect(rngApp).toContain("passwordLogin");
    expect(rngApp).toContain("Open tables");
    expect(rngApp).not.toContain("id = 'update-bar'");
    expect(rngApp).not.toContain("action: 'version'");
    expect(rngApp).not.toContain("Updater.check(); Updater.apply();");
    expect(rngApp).toContain("Date.now() - this.at < 30000");
    expect(rngApp).toContain("const AGENDA_INTEGRATION");
    expect(rngApp).toContain("Avatars.load(true)");
    expect(rngProxy).toContain('const RNG_API_ORIGIN = "https://db.rng-infinite.com"');
    expect(rngProxy).toContain('app.use("/rng-api"');
    expect(rngProxy).not.toContain("req.query.url");
    expect(rngProxy).toContain("ALLOWED_METHODS");
    expect(rngProxy).toContain("ALLOWED_PATHS");
    expect(rngProxy).toContain("MAX_BODY_BYTES");
    expect(rngProxy).toContain("req.socket.remoteAddress");
    expect(rngProxy).toContain("Too many RNG requests");
    expect(rngProxy).toContain("upstream.arrayBuffer()");
    expect(rngProxy).not.toContain("res.send(await upstream.text())");
    expect(rngProxy).toContain("responseCache");
    expect(rngProxy).toContain("responseLoads");
    expect(rngProxy).toContain("CACHE_MAX_ENTRIES");
    expect(rngProxy).toContain("PROFILE_TTL_MS");
    expect(rngProxy).toContain("invalidateProfileCache");
    expect(rngProxy).toContain('if (req.method !== "GET") invalidateProfileCache();');
    expect(rngApp).toContain("let loading = false;");
    expect(rngApp).toContain("if (loading || document.hidden || !m.isConnected) return;");
    expect(rngApp).toContain("poll = setInterval(loop, 5000);");
  });

  it("tracks the official December 12 RNG update without dropping Agenda customizations", () => {
    expect(rngApp).toContain("date: 'Dec 7, 2026'");
    expect(rngApp).toContain("Auto-roll no longer closes your keyboard");
    expect(rngApp).toContain("A Premium key is no longer spent on a Starter Case");
    expect(rngPage).toContain("css/style.css?v=agenda-20261212-");
    expect(rngPage).toContain("js/app.js?v=agenda-20261212-");
    expect(rngPage).toContain("js/agenda-gate.js?v=agenda-20261212-gate");
    expect(rngShop).toContain("const SPEED = { factors: [1, .9, .8, .7, .6, .5, .45, .4]");
    expect(rngShop).toContain("prices: [1000, 2500, 6000, 15000, 40000, 150000, 400000]");
    expect(rngApp).toContain("slot > 1");
    expect(rngStyle).toContain(".gc-hsub .gc-modlink[hidden]");
    expect(rngPage).not.toContain("<video");
  });

  it("keeps the calendar free of the RNG news section and Express 5 routes compatible", () => {
    expect(html).not.toContain("RNG Infinite évolue");
    expect(html).not.toContain("class=\"rng-news\"");
    expect(html).toContain("const RNG_URL = '/rng/index.html'");
    expect(storageProxy).toContain("/^\\/manus-storage\\/(.+)$/");
    expect(storageProxy).not.toContain('app.get("/manus-storage/*"');
    expect(readFileSync(resolve(process.cwd(), "server/index.ts"), "utf8")).not.toContain('app.get("*"');
    expect(readFileSync(resolve(process.cwd(), "server/_core/vite.ts"), "utf8")).not.toContain('app.use("*"');
  });

  it("persists signaling so host and joiner can use different instances", () => {
    expect(multiplayerSource).toContain("createMultiplayerRoom");
    expect(multiplayerSource).toContain("enqueueMultiplayerSignal");
    expect(multiplayerSource).toContain("takeMultiplayerSignals");
    expect(multiplayerSource).toContain("processPersistentSignals");
    expect(multiplayerSource).toContain('!("type" in message) && "candidate" in message');
    expect(multiplayerSource.match(/!\("type" in message\) && "candidate" in message/g)).toHaveLength(2);
    expect(multiplayerSource).toContain('const HOST_ICE_MESSAGE_TYPE = "iceCandidate"');
    expect(multiplayerSource).toContain('protocolMessage(HOST_ICE_MESSAGE_TYPE, {\n          session,');
    expect(multiplayerSource).toContain('const JOIN_ATTEMPT_TTL_MS = 35 * 1000');
    expect(multiplayerSource).toContain("armJoinAttemptTimeout(connection)");
    expect(multiplayerSource).toContain("expireJoinAttempts();");
  });
});
