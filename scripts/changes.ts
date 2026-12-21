// Compares the fetched card data with the last commit, for .github/workflows/update-cards.yml.
// Card names go only to the summary file, never to the log or to a step output.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { NormalizedEdition } from "./normalize.ts";
import type { DatasetToValidate } from "./validate.ts";

export type Snapshot = DatasetToValidate;

export interface DatasetDiff {
  /** True when any card data differs. The fetch time and API commit do not count. */
  changed: boolean;
  added: NormalizedEdition[];
  modified: NormalizedEdition[];
  removed: NormalizedEdition[];
}

const MAX_FALL_PERCENT = 2;
const MAX_LISTED = 50;
const COUNTED = ["cards", "editions", "sets"] as const;
const JSON_FILES = {
  cards: "json/card.json",
  editions: "json/edition.json",
  sets: "json/set.json",
  rarities: "json/rarity.json",
  options: "json/options.json",
} as const;
const CSV_FILES = ["csv/cards.csv", "csv/editions.csv", "csv/sets.csv"];

/** The data as text that does not depend on the order of the records. */
function contentKey(data: Snapshot): string {
  const sorted = (items: unknown[]) =>
    items.map((item) => JSON.stringify(item)).sort();
  return JSON.stringify([
    sorted(data.cards),
    sorted(data.editions),
    sorted(data.sets),
    sorted(data.rarities),
    data.options,
  ]);
}

/** Each edition with its card, without the card's list of editions. */
function editionKeys(data: Snapshot): Map<string, string> {
  const cards = new Map(
    data.cards.map((card) => [
      card.uuid,
      JSON.stringify({ ...card, edition_uuids: undefined }),
    ]),
  );
  return new Map(
    data.editions.map((e) => [
      e.uuid,
      `${JSON.stringify(e)}\n${cards.get(e.card_uuid)}`,
    ]),
  );
}

export function diffDatasets(before: Snapshot, after: Snapshot): DatasetDiff {
  const old = editionKeys(before);
  const now = editionKeys(after);
  return {
    changed: contentKey(before) !== contentKey(after),
    added: after.editions.filter((e) => !old.has(e.uuid)),
    modified: after.editions.filter(
      (e) => old.has(e.uuid) && old.get(e.uuid) !== now.get(e.uuid),
    ),
    removed: before.editions.filter((e) => !now.has(e.uuid)),
  };
}

export function commitMessage(diff: DatasetDiff): string {
  return `data: update Grand Archive cards (+${diff.added.length} editions, ${diff.modified.length} changed)`;
}

export function findDataLoss(before: Snapshot, after: Snapshot): string[] {
  return COUNTED.filter((key) => {
    const old = before[key].length;
    return (old - after[key].length) * 100 > old * MAX_FALL_PERCENT;
  }).map(
    (key) =>
      `${key} fell from ${before[key].length} to ${after[key].length} (more than ${MAX_FALL_PERCENT}%)`,
  );
}

export function findEmptyFiles(files: Record<string, string>): string[] {
  return Object.entries(files)
    .filter(([name, text]) => {
      if (!text.trim()) return true;
      return name.endsWith(".json")
        ? Object.keys(JSON.parse(text)).length === 0
        : text.trim().split("\n").length < 2;
    })
    .map(([name]) => name);
}

function escapeMarkdown(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[\\`*_[\]()<>#|~&@!]/g, "\\$&");
}

function editionList(
  title: string,
  editions: NormalizedEdition[],
  data: Snapshot,
): string[] {
  const names = new Map(data.cards.map((c) => [c.uuid, c.name]));
  const labels = editions
    .map((e) => ({
      name: names.get(e.card_uuid) ?? e.slug,
      printing: `${e.set_prefix} ${e.collector_number}`,
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "en") ||
        a.printing.localeCompare(b.printing, "en"),
    );
  const lines = labels
    .slice(0, MAX_LISTED)
    .map(
      (l) => `- ${escapeMarkdown(l.name)} (${escapeMarkdown(l.printing)})`,
    );
  if (labels.length > MAX_LISTED) {
    lines.push(`- and ${labels.length - MAX_LISTED} more`);
  }
  return ["", `### ${title} (${labels.length})`, "", ...lines];
}

export function renderSummary(
  before: Snapshot,
  after: Snapshot,
  diff: DatasetDiff,
): string {
  const row = (label: string, key: (typeof COUNTED)[number] | "rarities") =>
    `| ${label} | ${before[key].length} | ${after[key].length} |`;
  return [
    "| Data | Before | After |",
    "| --- | ---: | ---: |",
    row("Cards", "cards"),
    row("Editions", "editions"),
    row("Sets", "sets"),
    row("Rarities", "rarities"),
    ...editionList("New editions", diff.added, after),
    ...editionList("Changed editions", diff.modified, after),
    ...editionList("Removed editions", diff.removed, before),
    "",
    "An edition counts as changed when its own data or the data of its card changed.",
    "",
  ].join("\n");
}

function readSnapshot(read: (path: string) => string): Snapshot {
  return Object.fromEntries(
    Object.entries(JSON_FILES).map(([key, path]) => [
      key,
      JSON.parse(read(path)),
    ]),
  ) as unknown as Snapshot;
}

function main(): void {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const allowShrink = process.env.ALLOW_SHRINK === "true";
  const writeSummary = (text: string) => {
    const file = process.env.GITHUB_STEP_SUMMARY;
    if (file) appendFileSync(file, `${text}\n`);
  };
  const stop = (reasons: string[], hint = "") => {
    const text = `Update stopped, nothing is committed: ${reasons.join("; ")}.${hint}`;
    writeSummary(`**${text}**\n`);
    console.error(`::error::${text}`);
    process.exitCode = 1;
  };

  const readNew = (path: string) => readFileSync(join(root, path), "utf8");
  const paths = [...Object.values(JSON_FILES), ...CSV_FILES];
  const empty = findEmptyFiles(
    Object.fromEntries(paths.map((path) => [path, readNew(path)])),
  );
  if (empty.length > 0) {
    stop(empty.map((path) => `${path} is empty`));
    return;
  }

  const before = readSnapshot((path) =>
    execFileSync("git", ["show", `HEAD:${path}`], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 1024 ** 3,
    }),
  );
  const after = readSnapshot(readNew);
  const diff = diffDatasets(before, after);

  const loss = findDataLoss(before, after);
  if (loss.length > 0 && !allowShrink) {
    stop(loss, " Start the workflow with allow_shrink to accept this.");
    writeSummary(renderSummary(before, after, diff));
    return;
  }

  const message = diff.changed ? commitMessage(diff) : "No new card data";
  console.log(message);
  writeSummary(`**${message}**\n`);
  writeSummary(renderSummary(before, after, diff));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `changed=${diff.changed}\nmessage=${message}\n`,
    );
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
