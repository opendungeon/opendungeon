import { ActionService } from "#lib/domain/actionservice.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import { STATS } from "#lib/testing/factories.ts";
import { describe, expect, test } from "vitest";

const CHARACTER: Character = new Character(
  "characterId",
  "name",
  "playerId",
  5,
  "d8",
  "levelId",
  { x: 0, y: 0 },
  STATS,
  STATS,
  [],
);

describe.concurrent("ActionService", () => {
  test("move cannot act", () => {
    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([CHARACTER]);
    campaign.turnOrder.turns[0].usedResources.movement = 12;

    const baseStats = structuredClone(STATS);
    baseStats.movement = 12;

    const currentStats = structuredClone(baseStats);

    const character = new Character(
      "characterId",
      "name",
      "playerId",
      5,
      "d8",
      "currentLevelId",
      { x: 0, y: 0 },
      baseStats,
      currentStats,
      [],
    );

    const level = new Level(
      "id",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
      ],
    );

    const result = ActionService.move(campaign, character, level, 0, 1);
    expect(result.ok).toBe(false);
  });

  test("move can act but no valid path", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 12;
    const currentStats = structuredClone(baseStats);
    const character = new Character(
      "characterId",
      "name",
      "playerId",
      5,
      "d8",
      "levelId",
      { x: 0, y: 0 },
      baseStats,
      currentStats,
      [],
    );

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const level = new Level(
      "levelId",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "no", obstacles: [], pattern: -1 }],
      ],
    );

    const result = ActionService.move(campaign, character, level, 0, 1);
    expect(result.ok).toBe(false);
  });

  test("move can act and valid path and moves and consumes movement", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 12;
    const currentStats = structuredClone(baseStats);
    const character = new Character(
      "characterId",
      "name",
      "playerId",
      5,
      "d8",
      "currentLevelId",
      { x: 0, y: 0 },
      baseStats,
      currentStats,
      [],
    );

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const level = new Level(
      "id",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
      ],
    );

    const result = ActionService.move(campaign, character, level, 0, 1);
    expect(result.ok).toBe(true);

    expect(campaign.turnOrder.turns[0].usedResources.movement).toBe(1);
  });
});
