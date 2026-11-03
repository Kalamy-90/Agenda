import type { Express } from "express";
import { ENV } from "./env";

const MAX_KEY_LENGTH = 512;
const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

function isSafeStorageKey(key: string) {
  return key.length <= MAX_KEY_LENGTH
    && SAFE_KEY.test(key)
    && !key.split("/").some(part => part === ".." || part === ".");
}

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!isSafeStorageKey(key)) {
      res.status(400).send("Invalid storage key");
      return;
    }

    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/",
      );
      forgeUrl.searchParams.set("path", key);

      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` },
      });

      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }

      const { url } = (await forgeResp.json()) as { url: string };
      if (!url || typeof url !== "string") {
        res.status(502).send("Empty signed URL from backend");
        return;
      }

      let signedUrl: URL;
      try {
        signedUrl = new URL(url);
      } catch {
        res.status(502).send("Invalid signed URL from backend");
        return;
      }
      if (signedUrl.protocol !== "https:") {
        res.status(502).send("Unsafe signed URL from backend");
        return;
      }

      res.set("Cache-Control", "no-store");
      res.redirect(307, signedUrl.toString());
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
