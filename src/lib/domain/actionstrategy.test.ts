import { ExpressionType } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { CELLS, createCharacter, createLevel, STATS } from "#lib/testing/factories.ts";
import type { Action, Target } from "./character";
import { describe, expect, test } from "vitest";

describe.concurrent("ActionStrategy", () => {
  test("validateAction accepts no active turn order", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);

    const action: Action = {
      type: "attack",
      attackModifier: 0,
      damages: [{ type: "bludgeoning", quantity: { type: ExpressionType.Literal, value: 1 } }],
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targetIds: [character2.id],
    };

    const result = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(result.allowed).toBe(true);
  });

  test("validateAction rejects no turn order and insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.spellSlots[1] = {
      currentSlots: 0,
      slotMaximum: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);

    const action: Action = {
      type: "magic",
      spellLevel: 1,
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targetIds: [character2.id],
    };

    const received = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(received.allowed).toBe(false);
  });

  test("validateAction accepts active turn order with sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.spellSlots[1] = {
      currentSlots: 1,
      slotMaximum: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "magic",
      spellLevel: 1,
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targetIds: [character2.id],
    };

    const received = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(received.allowed).toBe(true);
  });

  test("validateAction reject when turn order and not turn", () => {
    const character = createCharacter(
      "characterId",
      structuredClone(STATS),
      structuredClone(STATS),
    );
    character.currentStats["initiativeModifier"] = 50;
    const character2 = createCharacter(
      "characterId2",
      structuredClone(STATS),
      structuredClone(STATS),
    );
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character, character2]);
    campaign.turnOrder.advance();

    const action: Action = {
      type: "magic",
      spellLevel: 1,
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targetIds: [character2.id],
    };

    const received = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(received.allowed).toBe(false);
  });
});
