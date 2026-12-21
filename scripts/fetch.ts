import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "./http.ts";
import {
  API_ORIGIN,
  cardsToCsv,
  editionsToCsv,
  normalizeDataset,
  setsToCsv,
} from "./normalize.ts";
import { updateReadme } from "./readme.ts";
import { validateDataset } from "./validate.ts";

interface SearchResponse {
  data: Record<string, unknown>[];
  page: number;
  page_size: number;
  total_cards: number;
  total_pages: number;
  has_more: boolean;
}

function serializeArray(items: unknown[]): string {
  if (items.length === 0) return "[]\n";
  const lines = items.map(
    (item, idx) => JSON.stringify(item) + (idx < items.length - 1 ? "," : ""),
  );
  return `[\n${lines.join("\n")}\n]\n`;
}

async function main(argv: string[]): Promise<void> {
  const refresh = argv.includes("--refresh");
  const rootDir = fileURLToPath(new URL("../", import.meta.url));
  const client = createClient({ refresh, minDelayMs: 300 });

  console.log("Fetching API metadata and options...");
  const apiRoot = await client.getJson<Record<string, unknown>>(
    `${API_ORIGIN}/`,
  );
  const options = await client.getJson<Record<string, unknown>>(
    `${API_ORIGIN}/option/search`,
  );

  const rawCards: Record<string, unknown>[] = [];
  const pageSize = 50;
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const url = `${API_ORIGIN}/cards/search?page=${page}&page_size=${pageSize}&sort=name&order=ASC`;
    const res = await client.getJson<SearchResponse>(url);
    totalPages = res.total_pages;
    rawCards.push(...res.data);
    if (page === 1 || page % 10 === 0 || page === totalPages) {
      console.log(
        `Fetched page ${page}/${totalPages} (${rawCards.length}/${res.total_cards} cards)`,
      );
    }
    if (!res.has_more) break;
    page++;
  }

  const dataset = normalizeDataset({
    root: apiRoot,
    options,
    rawCards,
  });
  validateDataset(dataset);
  const readmePath = join(rootDir, "README.md");
  const readme = updateReadme(await readFile(readmePath, "utf8"), dataset.meta);

  await mkdir(join(rootDir, "json"), { recursive: true });
  await mkdir(join(rootDir, "csv"), { recursive: true });

  const outputs: Record<string, string> = {
    "json/card.json": serializeArray(dataset.cards),
    "json/edition.json": serializeArray(dataset.editions),
    "json/set.json": serializeArray(dataset.sets),
    "json/rarity.json": `${JSON.stringify(dataset.rarities, null, 2)}\n`,
    "json/options.json": `${JSON.stringify(dataset.options, null, 2)}\n`,
    "csv/cards.csv": cardsToCsv(dataset.cards),
    "csv/editions.csv": editionsToCsv(dataset.editions),
    "csv/sets.csv": setsToCsv(dataset.sets),
  };

  const fileMeta: Record<string, { sha256: string; bytes: number }> = {};
  for (const [rel, content] of Object.entries(outputs)) {
    const buf = Buffer.from(content, "utf8");
    await writeFile(join(rootDir, rel), buf);
    fileMeta[rel] = {
      sha256: createHash("sha256").update(buf).digest("hex"),
      bytes: buf.byteLength,
    };
  }

  const meta = {
    ...dataset.meta,
    files: fileMeta,
  };
  await writeFile(
    join(rootDir, "meta.json"),
    `${JSON.stringify(meta, null, 2)}\n`,
    "utf8",
  );
  await writeFile(readmePath, readme, "utf8");

  console.log(
    `Wrote ${dataset.cards.length} cards, ${dataset.editions.length} editions, ${dataset.sets.length} sets.`,
  );
}

await main(process.argv.slice(2));
