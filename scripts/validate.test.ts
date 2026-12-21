import { describe, expect, it } from "vitest";
import { validateDataset } from "./validate.ts";

describe("validateDataset", () => {
  const validDataset = {
    cards: [
      {
        uuid: "c1",
        slug: "test-card",
        name: "Test Card",
        default_edition: "e1",
        cost_type: "reserve",
        cost_value: "1",
        cost_memory: null,
        cost_reserve: 1,
        level: null,
        power: null,
        life: null,
        durability: null,
        speed: true,
        elements: ["FIRE"],
        classes: ["WARRIOR"],
        types: ["ACTION"],
        subtypes: [],
        effect_raw: "Draw a card.",
        flavor: null,
        edition_uuids: ["e1"],
      },
    ],
    editions: [
      {
        uuid: "e1",
        card_uuid: "c1",
        slug: "test-card-doa1e",
        collector_number: "001",
        set_id: "s1",
        set_prefix: "DOA 1st",
        set_name: "Dawn of Ashes First Edition",
        language: "EN",
        release_date: "2023-04-28T00:00:00",
        rarity: 1,
        rarity_code: "C",
        configuration: "default",
        orientation: null,
        other_orientation_edition_ids: [],
        image_url: "https://api.gatcg.com/cards/images/e1.jpg",
        illustrator: "Artist",
        effect_raw: null,
        flavor: null,
        circulations: [],
        circulation_templates: [],
      },
    ],
    sets: [
      {
        id: "s1",
        prefix: "DOA 1st",
        name: "Dawn of Ashes First Edition",
        language: "EN",
        release_date: "2023-04-28T00:00:00",
      },
    ],
    rarities: [{ id: 1, code: "C", name: "Common" }],
    options: {
      rarity: [],
      set: [],
      language: [],
      circulation: [],
      configuration: [],
      type: [],
      element: [],
      class: [],
      subtype: [],
    },
  };

  it("passes a valid dataset with official api.gatcg.com image URLs", () => {
    expect(() => validateDataset(validDataset)).not.toThrow();
  });

  it("rejects non-official image hosts", () => {
    const bad = structuredClone(validDataset);
    bad.editions[0].image_url = "https://example.com/e1.jpg";
    expect(() => validateDataset(bad)).toThrow(/image_url/);
  });

  it("rejects editions referencing an unknown card or set", () => {
    const bad = structuredClone(validDataset);
    bad.editions[0].card_uuid = "missing";
    expect(() => validateDataset(bad)).toThrow(/missing/);
  });
});
