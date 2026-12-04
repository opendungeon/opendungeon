import { DiceRoller } from "#lib/diceroller.ts";
import { Campaign, type TurnOrder } from "#lib/domain/campaign.ts";
import { Character, type Stats } from "#lib/domain/character.ts";
import { ActionStrategy } from "./actionstrategy";
import { unwrap } from "@opendungeon/result";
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

describe.concurrent("ActionStrategy", () => {
  test("canAct accepts no active turn order", () => {
    const campaign = new Campaign("id", "name", "gameMasterId", [], []);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    const character = new Character(
      "id",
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

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(true);
  });

  test("canAct accepts active turn order with sufficient resources", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;
    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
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

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(true);
  });

  test("canAct reject when turn order and not turn", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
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

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(false);
  });

  test("canAct rejects when turn order and insufficient resources", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;
    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    currentStats.movement = 9;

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

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(false);
  });

  test("canAct rejects when turn order and insufficient resources due to effects", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;
    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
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
      [
        {
          name: "slow",
          type: {
            type: "stat",
            stat: "movement",
            quantity: unwrap(DiceRoller.parse("0 - 1")).expression,
          },
          triggers: [{ type: "immediate" }],
          wasTriggered: true,
          visibility: "public",
          duration: -1,
        },
      ],
    );

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(false);
  });

  test("canAct accepts when turn order and sufficient resources due to inactive effect", () => {
    const turnOrder = structuredClone(TURN_ORDER);
    turnOrder.activeTurn = 1;
    const campaign = new Campaign("id", "name", "gameMasterId", [], [turnOrder]);

    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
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
      [
        {
          name: "slow",
          type: {
            type: "stat",
            stat: "movement",
            quantity: unwrap(DiceRoller.parse("0 - 1")).expression,
          },
          triggers: [{ type: "immediate" }],
          wasTriggered: false,
          visibility: "public",
          duration: -1,
        },
      ],
    );

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received).toBe(true);
  });
});
