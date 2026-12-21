export const API_ORIGIN = "https://api.gatcg.com";
export const IMAGE_URL_PREFIX = "https://api.gatcg.com/cards/images/";

export interface NormalizedVariant {
  uuid: string;
  name: string;
  kind: string | null;
  image_url: string | null;
}

export interface NormalizedCirculation {
  uuid: string;
  kind: string;
  foil: boolean;
  name: string | null;
  population: number | null;
  population_operator: string | null;
  printing: boolean;
  variants: NormalizedVariant[];
}

export interface NormalizedCard {
  uuid: string;
  slug: string;
  name: string;
  default_edition: string | null;
  cost_type: string | null;
  cost_value: string | null;
  cost_memory: number | null;
  cost_reserve: number | null;
  level: number | null;
  power: number | null;
  life: number | null;
  durability: number | null;
  speed: boolean | null;
  elements: string[];
  classes: string[];
  types: string[];
  subtypes: string[];
  effect_raw: string | null;
  flavor: string | null;
  edition_uuids: string[];
}

export interface NormalizedEdition {
  uuid: string;
  card_uuid: string;
  slug: string;
  collector_number: string;
  set_id: string;
  set_prefix: string;
  set_name: string;
  language: string;
  release_date: string | null;
  rarity: number;
  rarity_code: string;
  configuration: string;
  orientation: string | null;
  other_orientation_edition_ids: string[];
  image_url: string | null;
  illustrator: string | null;
  effect_raw: string | null;
  flavor: string | null;
  circulations: NormalizedCirculation[];
  circulation_templates: NormalizedCirculation[];
}

export interface NormalizedSet {
  id: string;
  prefix: string;
  name: string;
  language: string;
  release_date: string | null;
}

export interface NormalizedRarity {
  id: number;
  code: string;
  name: string;
}

export interface NormalizedDataset {
  cards: NormalizedCard[];
  editions: NormalizedEdition[];
  sets: NormalizedSet[];
  rarities: NormalizedRarity[];
  options: Record<string, unknown>;
  meta: {
    source: string;
    api_commit_hash: string | null;
    api_db: string | null;
    fetched_at: string;
    counts: {
      cards: number;
      editions: number;
      sets: number;
      rarities: number;
    };
  };
}

export function resolveImageUrl(path: unknown): string | null {
  if (typeof path !== "string" || !path.trim()) return null;
  const trimmed = path.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${API_ORIGIN}${normalized}`;
}

function normalizeCirculations(raw: unknown): NormalizedCirculation[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((c: Record<string, unknown>) => ({
    uuid: String(c.uuid ?? ""),
    kind: String(c.kind ?? ""),
    foil: Boolean(c.foil),
    name: typeof c.name === "string" ? c.name : null,
    population: typeof c.population === "number" ? c.population : null,
    population_operator:
      typeof c.population_operator === "string" ? c.population_operator : null,
    printing: Boolean(c.printing),
    variants: Array.isArray(c.variants)
      ? c.variants.map((v: Record<string, unknown>) => ({
          uuid: String(v.uuid ?? ""),
          name: String(v.name ?? ""),
          kind: typeof v.kind === "string" ? v.kind : null,
          image_url: resolveImageUrl(v.image),
        }))
      : [],
  }));
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x)) : [];
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function buildRarityMap(
  options: Record<string, unknown>,
): { list: NormalizedRarity[]; codeById: Map<number, string> } {
  const raw = Array.isArray(options.rarity) ? options.rarity : [];
  const list: NormalizedRarity[] = raw
    .map((r: Record<string, unknown>) => ({
      id: Number(r.value),
      code: String(r.display ?? r.value),
      name: String(r.text ?? r.display ?? r.value),
    }))
    .sort((a, b) => a.id - b.id);
  const codeById = new Map<number, string>();
  for (const r of list) codeById.set(r.id, r.code);
  return { list, codeById };
}

export function normalizeDataset(input: {
  root: Record<string, unknown>;
  options: Record<string, unknown>;
  rawCards: Record<string, unknown>[];
  fetchedAt?: string;
}): NormalizedDataset {
  const { list: rarities, codeById } = buildRarityMap(input.options);
  const cardMap = new Map<string, NormalizedCard>();
  const editionMap = new Map<string, NormalizedEdition>();
  const setMap = new Map<string, NormalizedSet>();

  const upsertSet = (rawSet: Record<string, unknown>) => {
    const id = String(rawSet.id ?? "");
    if (!id) return;
    if (!setMap.has(id)) {
      setMap.set(id, {
        id,
        prefix: String(rawSet.prefix ?? ""),
        name: String(rawSet.name ?? ""),
        language: String(rawSet.language ?? "EN"),
        release_date: strOrNull(rawSet.release_date),
      });
    }
  };

  const upsertCard = (raw: Record<string, unknown>, editionUuid?: string) => {
    const uuid = String(raw.uuid ?? "");
    if (!uuid) return;
    const existing = cardMap.get(uuid);
    if (existing) {
      if (editionUuid && !existing.edition_uuids.includes(editionUuid)) {
        existing.edition_uuids.push(editionUuid);
      }
      return;
    }
    const costObj =
      raw.cost && typeof raw.cost === "object"
        ? (raw.cost as Record<string, unknown>)
        : null;
    const elements = strArray(raw.elements);
    if (elements.length === 0 && typeof raw.element === "string" && raw.element) {
      elements.push(raw.element);
    }
    cardMap.set(uuid, {
      uuid,
      slug: String(raw.slug ?? uuid),
      name: String(raw.name ?? ""),
      default_edition: strOrNull(raw.default_edition) ?? editionUuid ?? null,
      cost_type: strOrNull(costObj?.type),
      cost_value: costObj?.value != null ? String(costObj.value) : null,
      cost_memory: numOrNull(raw.cost_memory),
      cost_reserve: numOrNull(raw.cost_reserve),
      level: numOrNull(raw.level),
      power: numOrNull(raw.power),
      life: numOrNull(raw.life),
      durability: numOrNull(raw.durability),
      speed: typeof raw.speed === "boolean" ? raw.speed : null,
      elements,
      classes: strArray(raw.classes),
      types: strArray(raw.types),
      subtypes: strArray(raw.subtypes),
      effect_raw: strOrNull(raw.effect_raw),
      flavor: strOrNull(raw.flavor),
      edition_uuids: editionUuid ? [editionUuid] : [],
    });
  };

  for (const rawCard of input.rawCards) {
    upsertCard(rawCard);
    const cardUuid = String(rawCard.uuid);
    const editions = Array.isArray(rawCard.editions)
      ? (rawCard.editions as Record<string, unknown>[])
      : [];

    for (const rawEd of editions) {
      const edUuid = String(rawEd.uuid ?? "");
      if (!edUuid) continue;
      upsertCard(rawCard, edUuid);

      const rawSet = (rawEd.set ?? {}) as Record<string, unknown>;
      upsertSet(rawSet);

      const rarity = Number(rawEd.rarity ?? 0);
      const circulations = normalizeCirculations(rawEd.circulations);
      const circulationTemplates = normalizeCirculations(
        rawEd.circulationTemplates,
      );
      const otherRaw = Array.isArray(rawEd.other_orientations)
        ? (rawEd.other_orientations as Record<string, unknown>[])
        : [];
      const otherIds: string[] = [];

      for (const other of otherRaw) {
        const otherEd = (other.edition ?? {}) as Record<string, unknown>;
        const otherEdUuid = String(otherEd.uuid ?? other.edition_id ?? "");
        if (!otherEdUuid) continue;
        if (!otherIds.includes(otherEdUuid)) otherIds.push(otherEdUuid);

        const otherCardUuid = String(
          other.uuid ?? otherEd.card_id ?? otherEdUuid,
        );
        upsertCard({ ...other, uuid: otherCardUuid }, otherEdUuid);

        const otherSet = (otherEd.set ?? rawSet) as Record<string, unknown>;
        upsertSet(otherSet);

        const otherRarity = Number(otherEd.rarity ?? rarity);
        const existingOther = editionMap.get(otherEdUuid);
        if (!existingOther) {
          editionMap.set(otherEdUuid, {
            uuid: otherEdUuid,
            card_uuid: otherCardUuid,
            slug: String(otherEd.slug ?? other.slug ?? otherEdUuid),
            collector_number: String(
              otherEd.collector_number ?? rawEd.collector_number ?? "",
            ),
            set_id: String(otherSet.id ?? rawSet.id ?? ""),
            set_prefix: String(otherSet.prefix ?? rawSet.prefix ?? ""),
            set_name: String(otherSet.name ?? rawSet.name ?? ""),
            language: String(otherSet.language ?? rawSet.language ?? "EN"),
            release_date:
              strOrNull(otherSet.release_date) ??
              strOrNull(rawSet.release_date),
            rarity: otherRarity,
            rarity_code: codeById.get(otherRarity) ?? String(otherRarity),
            configuration: String(
              otherEd.configuration ?? rawEd.configuration ?? "flip",
            ),
            orientation: strOrNull(otherEd.orientation) ?? "back",
            other_orientation_edition_ids: [edUuid],
            image_url: resolveImageUrl(otherEd.image),
            illustrator: strOrNull(otherEd.illustrator),
            effect_raw: strOrNull(otherEd.effect_raw),
            flavor: strOrNull(otherEd.flavor),
            circulations:
              normalizeCirculations(otherEd.circulations).length > 0
                ? normalizeCirculations(otherEd.circulations)
                : circulations,
            circulation_templates:
              normalizeCirculations(otherEd.circulationTemplates).length > 0
                ? normalizeCirculations(otherEd.circulationTemplates)
                : circulationTemplates,
          });
        } else if (!existingOther.other_orientation_edition_ids.includes(edUuid)) {
          existingOther.other_orientation_edition_ids.push(edUuid);
        }
      }

      const existingEd = editionMap.get(edUuid);
      const mergedOtherIds = existingEd
        ? Array.from(
            new Set([
              ...existingEd.other_orientation_edition_ids,
              ...otherIds,
            ]),
          ).sort()
        : [...otherIds].sort();

      editionMap.set(edUuid, {
        uuid: edUuid,
        card_uuid: cardUuid,
        slug: String(rawEd.slug ?? edUuid),
        collector_number: String(rawEd.collector_number ?? ""),
        set_id: String(rawSet.id ?? ""),
        set_prefix: String(rawSet.prefix ?? ""),
        set_name: String(rawSet.name ?? ""),
        language: String(rawSet.language ?? "EN"),
        release_date: strOrNull(rawSet.release_date),
        rarity,
        rarity_code: codeById.get(rarity) ?? String(rarity),
        configuration: String(rawEd.configuration ?? "default"),
        orientation: strOrNull(rawEd.orientation),
        other_orientation_edition_ids: mergedOtherIds,
        image_url: resolveImageUrl(rawEd.image),
        illustrator: strOrNull(rawEd.illustrator),
        effect_raw: strOrNull(rawEd.effect_raw),
        flavor: strOrNull(rawEd.flavor),
        circulations,
        circulation_templates: circulationTemplates,
      });
    }
  }

  for (const card of cardMap.values()) {
    card.edition_uuids.sort();
  }
  for (const ed of editionMap.values()) {
    ed.other_orientation_edition_ids.sort();
  }

  const cards = [...cardMap.values()].sort((a, b) =>
    a.uuid.localeCompare(b.uuid),
  );
  const editions = [...editionMap.values()].sort(
    (a, b) =>
      a.set_prefix.localeCompare(b.set_prefix) ||
      a.collector_number.localeCompare(b.collector_number) ||
      a.uuid.localeCompare(b.uuid),
  );
  const sets = [...setMap.values()].sort(
    (a, b) => a.prefix.localeCompare(b.prefix) || a.id.localeCompare(b.id),
  );

  return {
    cards,
    editions,
    sets,
    rarities,
    options: input.options,
    meta: {
      source: API_ORIGIN,
      api_commit_hash: strOrNull(input.root.commit_hash),
      api_db: strOrNull(input.root.db),
      fetched_at: input.fetchedAt ?? new Date().toISOString(),
      counts: {
        cards: cards.length,
        editions: editions.length,
        sets: sets.length,
        rarities: rarities.length,
      },
    },
  };
}

function escapeCsvCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

export function cardsToCsv(cards: NormalizedCard[]): string {
  return toCsv(
    [
      "uuid",
      "slug",
      "name",
      "types",
      "subtypes",
      "classes",
      "elements",
      "cost_type",
      "cost_value",
      "level",
      "power",
      "life",
      "durability",
      "speed",
      "effect_raw",
    ],
    cards.map((c) => [
      c.uuid,
      c.slug,
      c.name,
      c.types.join(";"),
      c.subtypes.join(";"),
      c.classes.join(";"),
      c.elements.join(";"),
      c.cost_type,
      c.cost_value,
      c.level,
      c.power,
      c.life,
      c.durability,
      c.speed,
      c.effect_raw,
    ]),
  );
}

export function editionsToCsv(editions: NormalizedEdition[]): string {
  return toCsv(
    [
      "uuid",
      "card_uuid",
      "slug",
      "set_prefix",
      "set_name",
      "language",
      "collector_number",
      "rarity",
      "rarity_code",
      "configuration",
      "orientation",
      "illustrator",
      "image_url",
    ],
    editions.map((e) => [
      e.uuid,
      e.card_uuid,
      e.slug,
      e.set_prefix,
      e.set_name,
      e.language,
      e.collector_number,
      e.rarity,
      e.rarity_code,
      e.configuration,
      e.orientation,
      e.illustrator,
      e.image_url,
    ]),
  );
}

export function setsToCsv(sets: NormalizedSet[]): string {
  return toCsv(
    ["id", "prefix", "name", "language", "release_date"],
    sets.map((s) => [s.id, s.prefix, s.name, s.language, s.release_date]),
  );
}
