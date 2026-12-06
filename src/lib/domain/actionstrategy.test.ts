import { DiceRoller } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { unwrap } from "@opendungeon/result";
import { describe, expect, test } from "vitest";

describe.concurrent("ActionStrategy", () => {
  test("canAct accepts no active turn order", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);

    const campaign = new Campaign("id", "name", "gameMasterId", []);

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received.allowed).toBe(true);
  });

  test("canAct accepts active turn order with sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received.allowed).toBe(true);
  });

  test("canAct reject when turn order and not turn", () => {
    const character = createCharacter("characterId", STATS, { ...STATS, initiativeModifier: 100 });
    const otherCharacter = createCharacter("otherCharacterId", STATS, STATS);

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character, otherCharacter]);
    campaign.turnOrder.advance();

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 12,
      },
    });
    expect(received.allowed).toBe(false);
  });

  test("canAct rejects when turn order and insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    currentStats.movement = 9;
    const character = createCharacter("characterId", baseStats, currentStats);

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received.allowed).toBe(false);
  });

  test("canAct rejects when turn order and insufficient resources due to effects", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 10;
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats, [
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
    ]);

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received.allowed).toBe(false);
  });

  test("canAct accepts when turn order and sufficient resources due to inactive effect", () => {
    const baseStats = structuredClone(STATS);
    baseStats.movement = 11;
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats, [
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
    ]);

    const campaign = new Campaign("id", "name", "gameMasterId", []);
    campaign.turnOrder.addCharacters([character]);

    const received = ActionStrategy.validateAction(campaign, character, {
      type: "move",
      cost: {
        stat: "movement",
        quantity: 10,
      },
    });
    expect(received.allowed).toBe(true);
  });
});
