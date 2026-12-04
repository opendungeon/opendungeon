import { ActionService } from "./actionservice";
import { ActionStrategy } from "./actionstrategy";
import { Campaign, type TurnOrder } from "./campaign";
import { Character, type Stats } from "./character";
import { Level } from "./level";
import { describe, expect, test } from "vitest";

const STATS: Stats = {
  movement: 12,
  hitDieCount: 5,
  maxHitPoints: 30,
  currentHitPoints: 30,
  temporaryHitPoints: 0,
  initiativeModifier: 10,
  armorClass: 10,
  charisma: 10,
  constitution: 10,
  dexterity: 10,
  intelligence: 10,
  strength: 10,
  wisdom: 10,
  actions: 1,
  bonusActions: 1,
  spellSlot1: 1,
  spellSlot2: 1,
  spellSlot3: 1,
  spellSlot4: 1,
  spellSlot5: 1,
  spellSlot6: 1,
  spellSlot7: 1,
  spellSlot8: 1,
  spellSlot9: 1,
};

const TURN_ORDER: TurnOrder = {
  activeTurn: 0,
  turns: [
    {
      characterId: "other",
      initiative: 20,
      usedResources: {
        movement: 8,
        actions: 1,
        bonusActions: 1,
        reactions: 0,
        legendaryActions: 0,
      },
    },
    {
      characterId: "characterId",
      initiative: 10,
      usedResources: {
        movement: 0,
        actions: 0,
        bonusActions: 0,
        reactions: 0,
        legendaryActions: 0,
      },
    },
  ],
};

describe.concurrent("ActionService", () => {
  test("move cannot act", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;
    turnOrder.turns[1].usedResources.movement = 12;

    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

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
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;

    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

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
        [{ traversable: "no", obstacles: [], pattern: -1 }],
      ],
    );

    const result = ActionService.move(campaign, character, level, 0, 1);
    expect(result.ok).toBe(false);
  });

  test("move can act and valid path and moves and consumes movement", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;

    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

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
    expect(result.ok).toBe(true);

    expect(turnOrder.turns[1].usedResources.movement).toBe(1)
  });
});
