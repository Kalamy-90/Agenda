import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("weekly quests fold control", () => {
  const app = readFileSync(resolve(process.cwd(), "client/public/jeux/rng/js/app.js"), "utf8");
  const css = readFileSync(resolve(process.cwd(), "client/public/jeux/rng/css/style.css"), "utf8");

  it("explicitly hides and reveals the folded quest sections", () => {
    expect(app).toContain("const HM_QKEY = 'rng-hm-quests-open'");
    expect(app).toContain("const extra = [...card.querySelectorAll('.qstreak, .wq-head, .wq, .qchest')]");
    expect(app).toContain("card.classList.toggle('hm-qopen', open)");
    expect(app).toContain("btn.addEventListener('click', () => { open = !open;");
    expect(app).toContain("localStorage.setItem(HM_QKEY, open ? '1' : '0')");
    expect(css).toContain("[hidden] { display: none !important; }");
  });
});
