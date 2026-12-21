import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  IMAGE_URL_PREFIX,
  type NormalizedCard,
  type NormalizedEdition,
  type NormalizedRarity,
  type NormalizedSet,
} from "./normalize.ts";

const IMAGE_EXTS = /\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i;

export interface DatasetToValidate {
  cards: NormalizedCard[];
  editions: NormalizedEdition[];
  sets: NormalizedSet[];
  rarities: NormalizedRarity[];
  options: Record<string, unknown>;
}

export function validateDataset(dataset: DatasetToValidate): void {
  const cardIds = new Set<string>();
  for (const c of dataset.cards) {
    if (!c.uuid || !c.name) throw new Error(`invalid card ${c.uuid}`);
    if (cardIds.has(c.uuid)) throw new Error(`duplicate card uuid ${c.uuid}`);
    cardIds.add(c.uuid);
  }

  const setIds = new Set<string>();
  for (const s of dataset.sets) {
    if (!s.id || !s.prefix) throw new Error(`invalid set ${s.id}`);
    if (setIds.has(s.id)) throw new Error(`duplicate set id ${s.id}`);
    setIds.add(s.id);
  }

  const rarityIds = new Set(dataset.rarities.map((r) => r.id));
  const editionIds = new Set<string>();

  for (const e of dataset.editions) {
    if (!e.uuid) throw new Error("edition missing uuid");
    if (editionIds.has(e.uuid))
      throw new Error(`duplicate edition uuid ${e.uuid}`);
    editionIds.add(e.uuid);
    if (!cardIds.has(e.card_uuid)) {
      throw new Error(`edition ${e.uuid} references missing card ${e.card_uuid}`);
    }
    if (!setIds.has(e.set_id)) {
      throw new Error(`edition ${e.uuid} references missing set ${e.set_id}`);
    }
    if (!rarityIds.has(e.rarity)) {
      throw new Error(`edition ${e.uuid} has unknown rarity ${e.rarity}`);
    }
    if (e.image_url !== null && !e.image_url.startsWith(IMAGE_URL_PREFIX)) {
      throw new Error(
        `edition ${e.uuid} has non-official image_url: ${e.image_url}`,
      );
    }
    for (const c of [...e.circulations, ...e.circulation_templates]) {
      for (const v of c.variants) {
        if (v.image_url !== null && !v.image_url.startsWith(IMAGE_URL_PREFIX)) {
          throw new Error(
            `variant ${v.uuid} has non-official image_url: ${v.image_url}`,
          );
        }
      }
    }
  }

  for (const e of dataset.editions) {
    for (const otherId of e.other_orientation_edition_ids) {
      if (!editionIds.has(otherId)) {
        throw new Error(
          `edition ${e.uuid} references missing orientation ${otherId}`,
        );
      }
    }
  }
}

function assertNoImageFiles(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      assertNoImageFiles(full);
    } else if (IMAGE_EXTS.test(entry.name)) {
      throw new Error(`image file forbidden in repository: ${full}`);
    }
  }
}

async function main(): Promise<void> {
  const root = fileURLToPath(new URL("../", import.meta.url));
  assertNoImageFiles(root);
  const [cards, editions, sets, rarities, options, meta] = await Promise.all([
    readFile(join(root, "json/card.json"), "utf8").then(JSON.parse),
    readFile(join(root, "json/edition.json"), "utf8").then(JSON.parse),
    readFile(join(root, "json/set.json"), "utf8").then(JSON.parse),
    readFile(join(root, "json/rarity.json"), "utf8").then(JSON.parse),
    readFile(join(root, "json/options.json"), "utf8").then(JSON.parse),
    readFile(join(root, "meta.json"), "utf8").then(JSON.parse),
  ]);
  validateDataset({ cards, editions, sets, rarities, options });
  for (const [rel, info] of Object.entries(
    meta.files as Record<string, { sha256: string; bytes: number }>,
  )) {
    const buf = await readFile(join(root, rel));
    const got = createHash("sha256").update(buf).digest("hex");
    if (got !== info.sha256 || buf.byteLength !== info.bytes) {
      throw new Error(`checksum mismatch for ${rel}`);
    }
  }
  console.log(
    `OK: ${cards.length} cards, ${editions.length} editions, ${sets.length} sets, ${rarities.length} rarities`,
  );
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1]
) {
  await main();
}
