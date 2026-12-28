import { ExpressionType } from "#lib/diceroller.ts";
import { ActionService } from "#lib/domain/actionservice.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { CELLS, createCharacter, createLevel, STATS } from "#lib/testing/factories.ts";
import type { Action, Target } from "./action";
import { describe, expect, test } from "vitest";

describe.concurrent("ActionService", () => {
  test("performAction cannot perform invalid action", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);
    campaign.turnOrder.activeTurn!.usedResources.movement = 30;

    const action: Action = {
      type: "move",
    };

    const target: Target = {
      type: "space",
      origin: { x: 0, y: 1 },
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
  });

  test("performAction moves and consumes movement", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "move",
    };

    const target: Target = {
      type: "space",
      origin: { x: 0, y: 1 },
    };

    const path = level.shortestPath(character.coord, target.origin);

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);

    expect(campaign.turnOrder.turns[0].usedResources.movement).toBe(path.distance);
  });

  test("performAction attacks and consumes relevant resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.turnResources.attacks = 2;
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: 3,
      guaranteedCrit: true,
      damages: [
        { type: "bludgeoning", quantity: { type: ExpressionType.Dice, count: 1, sides: 8 } },
      ],
      destination: {
        entityTypes: ["creature"],
        range: 2,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targets: [character2],
    };

    // first attack
    let result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);
    expect(campaign.turnOrder.activeTurn?.usedResources.actions).toBe(1);
    expect(campaign.turnOrder.activeTurn?.usedResources.attacks).toBe(1);

    // second attack
    result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);
    expect(campaign.turnOrder.activeTurn?.usedResources.attacks).toBe(2);

    // bonus action attack
    action.cost = "bonusAction";
    result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);
    expect(campaign.turnOrder.activeTurn?.usedResources.bonusActions).toBe(1);
  });

  test("performAction rejects attack action on invalid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: 0,
      damages: [{ type: "bludgeoning", quantity: { type: ExpressionType.Literal, value: 1 } }],
      destination: {
        entityTypes: ["creature"],
        range: 2,
      },
    };

    const spaceTarget: Target = {
      type: "space",
      origin: { x: 0, y: 0 },
    };

    const multiTarget: Target = {
      type: "creature",
      targets: [character, character2],
    };

    // attack wrong type
    let result = ActionService.performAction(campaign, level, character, action, spaceTarget);
    expect(result.ok).toBe(false);

    // attack too many
    result = ActionService.performAction(campaign, level, character, action, multiTarget);
    expect(result.ok).toBe(false);
  });

  test("performAction performs a magic action and consumes relevant resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.spellSlots[1] = {
      slotMaximum: 1,
      currentSlots: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "magic",
      spellLevel: 1,
      cost: "action",
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targets: [character2],
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);
    expect(campaign.turnOrder.activeTurn!.usedResources.actions).toBe(1);
    expect(campaign.turnOrder.activeTurn!.usedResources.leveledSpellCasts).toBe(1);
  });

  test("performAction rejects magic action on invalid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.spellSlots[1] = {
      slotMaximum: 1,
      currentSlots: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "magic",
      spellLevel: 1,
      cost: "action",
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const target: Target = {
      type: "creature",
      targets: [character, character2],
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
  });
});
