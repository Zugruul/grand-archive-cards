import type { NormalizedDataset } from "./normalize.ts";

/** Writes the time, API commit and counts of `meta` into the "Snapshot" section. */
export function updateReadme(
  readme: string,
  meta: NormalizedDataset["meta"],
): string {
  const n = (value: number) => `\`${value.toLocaleString("en-US")}\``;
  const { cards, editions, sets, rarities } = meta.counts;
  const values = {
    "Fetched at": `\`${meta.fetched_at}\``,
    "API commit": `\`${meta.api_commit_hash ?? "unknown"}\` (\`${meta.api_db ?? "unknown"}\`)`,
    Counts: `${n(cards)} cards (including flip back faces), ${n(editions)} editions, ${n(sets)} sets, ${n(rarities)} rarities`,
  };

  let next = readme;
  for (const [label, value] of Object.entries(values)) {
    const line = new RegExp(`^- \\*\\*${label}:\\*\\* .*$`, "m");
    if (!line.test(next)) {
      throw new Error(`README.md has no "- **${label}:**" line to update`);
    }
    next = next.replace(line, () => `- **${label}:** ${value}`);
  }
  return next;
}
