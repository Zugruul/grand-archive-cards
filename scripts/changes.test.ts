import { describe, expect, it } from "vitest";
import {
  commitMessage,
  diffDatasets,
  findDataLoss,
  findEmptyFiles,
  renderSummary,
  type Snapshot,
} from "./changes.ts";
import type { NormalizedCard, NormalizedEdition } from "./normalize.ts";

function snapshot(size: number): Snapshot {
  const ids = Array.from({ length: size }, (_, i) => String(i).padStart(3, "0"));
  return {
    cards: ids.map(
      (n) =>
        ({
          uuid: `c${n}`,
          name: `Card ${n}`,
          effect_raw: "Draw.",
          edition_uuids: [`e${n}`],
        }) as NormalizedCard,
    ),
    editions: ids.map(
      (n) =>
        ({
          uuid: `e${n}`,
          card_uuid: `c${n}`,
          set_prefix: "DOA",
          collector_number: n,
          illustrator: "A",
        }) as NormalizedEdition,
    ),
    sets: ids.map((n) => ({
      id: `s${n}`,
      prefix: `S${n}`,
      name: `Set ${n}`,
      language: "EN",
      release_date: null,
    })),
    rarities: [{ id: 1, code: "C", name: "Common" }],
    options: { type: [] },
  };
}

describe("diffDatasets", () => {
  it("finds no change in equal data, also in another order", () => {
    const next = snapshot(3);
    next.editions.reverse();
    next.cards.reverse();
    expect(diffDatasets(snapshot(3), next).changed).toBe(false);
  });

  it("finds new, changed and removed editions", () => {
    const next = snapshot(4);
    next.editions[1].illustrator = "B";
    next.editions.splice(0, 1);
    const diff = diffDatasets(snapshot(3), next);
    expect(diff.changed).toBe(true);
    expect(diff.added.map((e) => e.uuid)).toEqual(["e003"]);
    expect(diff.modified.map((e) => e.uuid)).toEqual(["e001"]);
    expect(diff.removed.map((e) => e.uuid)).toEqual(["e000"]);
    expect(commitMessage(diff)).toBe(
      "data: update Grand Archive cards (+1 editions, 1 changed)",
    );
  });

  it("counts an edition as changed when its card text changes, not when the card gets another edition", () => {
    const next = snapshot(3);
    next.cards[0].effect_raw = "Draw two.";
    next.cards[1].edition_uuids.push("e999");
    expect(
      diffDatasets(snapshot(3), next).modified.map((e) => e.uuid),
    ).toEqual(["e000"]);
  });

  it("finds a change that is only in the sets, the rarities or the options", () => {
    for (const change of [
      (s: Snapshot) => (s.sets[0].name = "New"),
      (s: Snapshot) => (s.rarities[0].name = "New"),
      (s: Snapshot) => (s.options.type = ["NEW"]),
    ]) {
      const next = snapshot(3);
      change(next);
      expect(diffDatasets(snapshot(3), next).changed).toBe(true);
    }
  });
});

describe("safety net", () => {
  it.each(["cards", "editions", "sets"] as const)(
    "accepts a fall of 2%% in %s and refuses more",
    (key) => {
      const next = snapshot(100);
      next[key].splice(0, 2);
      expect(findDataLoss(snapshot(100), next)).toEqual([]);
      next[key].splice(0, 1);
      expect(findDataLoss(snapshot(100), next)).toEqual([
        `${key} fell from 100 to 97 (more than 2%)`,
      ]);
    },
  );

  it("finds files with no bytes, no items or only a CSV header", () => {
    expect(
      findEmptyFiles({
        "json/card.json": "[]\n",
        "json/options.json": "{}\n",
        "json/set.json": '[\n{"id":"s"}\n]\n',
        "csv/cards.csv": "uuid,name\r\n",
        "csv/sets.csv": "id\r\ns\r\n",
        "csv/editions.csv": "",
      }),
    ).toEqual([
      "json/card.json",
      "json/options.json",
      "csv/cards.csv",
      "csv/editions.csv",
    ]);
  });
});

describe("renderSummary", () => {
  it("shows the counts and the first 50 editions by name, then the number of the others", () => {
    const before = snapshot(1);
    const after = snapshot(61);
    after.editions.reverse();
    const text = renderSummary(before, after, diffDatasets(before, after));
    expect(text).toContain("| Editions | 1 | 61 |");
    expect(text).toContain("### New editions (60)");
    expect(text).toContain("- Card 001 (DOA 001)");
    expect(text).toContain("- Card 050 (DOA 050)");
    expect(text).not.toContain("Card 051");
    expect(text).toContain("- and 10 more");
    expect(text).toContain("### Removed editions (0)");
  });

  it("keeps API text from becoming Markdown, HTML or a new line", () => {
    const after = snapshot(2);
    after.cards[1].name = "<img src=x>\n# [a](b)";
    const text = renderSummary(
      snapshot(1),
      after,
      diffDatasets(snapshot(1), after),
    );
    expect(text).toContain("- \\<img src=x\\> \\# \\[a\\]\\(b\\) (DOA 001)");
  });
});
