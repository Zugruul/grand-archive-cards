import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { updateReadme } from "./readme.ts";

const meta = {
  source: "https://api.gatcg.com",
  api_commit_hash: "abc123",
  api_db: "production-live",
  fetched_at: "2099-01-02T03:04:05.000Z",
  counts: { cards: 93000, editions: 96001, sets: 980, rarities: 910 },
};

describe("updateReadme", () => {
  it("writes the time, API commit and counts of the real README, and nothing else", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const next = updateReadme(readme, meta);
    expect(next).toContain("- **Fetched at:** `2099-01-02T03:04:05.000Z`\n");
    expect(next).toContain("- **API commit:** `abc123` (`production-live`)\n");
    expect(next).toContain(
      "- **Counts:** `93,000` cards (including flip back faces), `96,001` editions, `980` sets, `910` rarities\n",
    );
    const before = readme.split("\n");
    expect(
      next.split("\n").filter((line, i) => line !== before[i]),
    ).toHaveLength(3);
  });

  it("fails when a line is missing, so that no old number stays", () => {
    expect(() => updateReadme("# no snapshot\n", meta)).toThrow(/Fetched at/);
  });
});
