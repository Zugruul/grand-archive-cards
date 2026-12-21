import { describe, expect, it } from "vitest";
import { normalizeDataset, toCsv } from "./normalize.ts";

const SAMPLE_OPTIONS = {
  rarity: [
    { text: "Common", value: "1", display: "C" },
    { text: "Uncommon", value: "2", display: "U" },
    { text: "Ultra Rare", value: "5", display: "UR" },
    { text: "Collector Super Rare", value: "7", display: "CSR" },
  ],
  set: [{ text: "Dawn of Ashes First Edition", value: "DOA 1st" }],
  language: [{ text: "English", value: "EN" }],
  circulation: [
    { foil: true, text: "Foil", value: "FOIL" },
    { foil: false, text: "Non-foil", value: "NONFOIL" },
  ],
  configuration: [
    { text: "Default", value: "default", orientations: [] },
    { text: "Flip", value: "flip", orientations: ["front", "back"] },
  ],
  type: [{ text: "Action", value: "ACTION" }],
  element: [{ text: "Fire", value: "FIRE" }],
  class: [{ text: "Cleric", value: "CLERIC" }],
  subtype: [{ text: "Skill", value: "SKILL" }],
};

describe("normalizeDataset", () => {
  it("normalizes cards, editions, flip faces, stamp variants, sets, rarities, and RFC 4180 CSV", () => {
    const rawCards = [
      {
        uuid: "card-b",
        slug: "abiding-figures",
        name: 'Abiding "Quoted" Figures',
        default_edition: "ed-1",
        cost: { type: "reserve", value: "2" },
        cost_memory: null,
        cost_reserve: 2,
        level: null,
        power: null,
        life: null,
        durability: null,
        speed: false,
        elements: ["FIRE"],
        classes: ["CLERIC"],
        types: ["ACTION"],
        subtypes: ["SKILL"],
        effect_raw: "Deal 2 damage, then glimpse 6.",
        flavor: null,
        editions: [
          {
            uuid: "ed-1",
            card_id: "card-b",
            slug: "abiding-figures-doa1e",
            collector_number: "005",
            rarity: 1,
            configuration: "default",
            orientation: null,
            other_orientations: [],
            image: "/cards/images/ed-1.jpg",
            illustrator: "Pekoe",
            effect_raw: null,
            flavor: "Flavor line",
            set: {
              id: "set-doa1",
              prefix: "DOA 1st",
              name: "Dawn of Ashes First Edition",
              language: "EN",
              release_date: "2023-04-28T00:00:00",
            },
            circulations: [
              {
                uuid: "circ-1",
                kind: "NONFOIL",
                foil: false,
                name: "DOA 1st C",
                population: 10000,
                population_operator: "≈",
                printing: true,
                variants: [
                  {
                    uuid: "var-1",
                    name: "Ascent Stamp",
                    kind: "STAMP",
                    image: "/cards/images/var-1.jpg",
                  },
                ],
              },
            ],
            circulationTemplates: [
              {
                uuid: "tmpl-1",
                kind: "FOIL",
                foil: true,
                name: "DOA 1st C FOIL",
                population: 500,
                population_operator: "≈",
                printing: true,
                variants: [],
              },
            ],
          },
        ],
      },
      {
        uuid: "card-a",
        slug: "fabled-stone",
        name: "Fabled Stone",
        default_edition: "ed-front",
        cost: { type: "memory", value: "10" },
        cost_memory: 10,
        cost_reserve: null,
        level: null,
        power: null,
        life: null,
        durability: null,
        speed: null,
        elements: ["ARCANE"],
        classes: ["TAMER"],
        types: ["REGALIA"],
        subtypes: ["FATESTONE"],
        effect_raw: "Transform.",
        flavor: null,
        editions: [
          {
            uuid: "ed-front",
            card_id: "card-a",
            slug: "fabled-stone-hvn1e",
            collector_number: "011",
            rarity: 5,
            configuration: "flip",
            orientation: "front",
            image: "/cards/images/ed-front.jpg",
            illustrator: "Studio",
            effect_raw: null,
            flavor: null,
            set: {
              id: "set-hvn1",
              prefix: "HVN 1st",
              name: "Abyssal Heaven First Edition",
              language: "EN",
              release_date: "2025-03-07T00:00:00",
            },
            circulations: [],
            circulationTemplates: [
              {
                uuid: "tmpl-f",
                kind: "NONFOIL",
                foil: false,
                name: "HVN Regalia",
                population: 1000,
                population_operator: "≈",
                printing: true,
                variants: [],
              },
            ],
            other_orientations: [
              {
                uuid: "card-back",
                slug: "azure-dragon",
                name: "Azure Dragon",
                types: ["ALLY"],
                subtypes: ["DRAGON"],
                classes: ["TAMER"],
                elements: ["ARCANE"],
                power: 5,
                life: 5,
                effect_raw: "Taunt.",
                edition_id: "ed-back",
                edition: {
                  uuid: "ed-back",
                  card_id: "card-back",
                  slug: "azure-dragon-hvn1e",
                  collector_number: "011",
                  rarity: 5,
                  configuration: "flip",
                  orientation: "back",
                  image: "/cards/images/ed-back.jpg",
                  illustrator: "Studio",
                  effect_raw: null,
                  flavor: null,
                  set: {
                    id: "set-hvn1",
                    prefix: "HVN 1st",
                    name: "Abyssal Heaven First Edition",
                    language: "EN",
                    release_date: "2025-03-07T00:00:00",
                  },
                },
              },
            ],
          },
        ],
      },
    ];

    const dataset = normalizeDataset({
      root: { commit_hash: "0ce13794", db: "production-live" },
      options: SAMPLE_OPTIONS,
      rawCards,
      fetchedAt: "2026-12-21T00:00:00Z",
    });

    expect(dataset.cards.map((c) => c.uuid)).toEqual([
      "card-a",
      "card-b",
      "card-back",
    ]);
    expect(dataset.editions.map((e) => e.uuid)).toEqual([
      "ed-1",
      "ed-back",
      "ed-front",
    ]);

    const ed1 = dataset.editions.find((e) => e.uuid === "ed-1")!;
    expect(ed1.image_url).toBe("https://api.gatcg.com/cards/images/ed-1.jpg");
    expect(ed1.circulations[0].variants[0].image_url).toBe(
      "https://api.gatcg.com/cards/images/var-1.jpg",
    );

    const front = dataset.editions.find((e) => e.uuid === "ed-front")!;
    const back = dataset.editions.find((e) => e.uuid === "ed-back")!;
    expect(front.other_orientation_edition_ids).toEqual(["ed-back"]);
    expect(back.other_orientation_edition_ids).toEqual(["ed-front"]);
    expect(back.circulations).toEqual([]);
    expect(back.circulation_templates).toHaveLength(1);

    const csv = toCsv(
      ["name", "text"],
      [['Abiding "Quoted" Figures', "Deal 2 damage, then glimpse 6."]],
    );
    expect(csv).toBe(
      'name,text\r\n"Abiding ""Quoted"" Figures","Deal 2 damage, then glimpse 6."\r\n',
    );
  });
});
