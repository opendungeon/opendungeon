import { ExpressionType } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { CELLS, createCharacter, createLevel, STATS } from "#lib/testing/factories.ts";
import type { Action, Target } from "./action";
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
      cost: "action",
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
      targets: [character2],
    };

    const result = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(result.allowed).toBe(true);
  });

  test("validateAction accepts magic action with turn order and sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.spellSlots[1] = {
      currentSlots: 1,
      slotMaximum: 1,
    };
    currentStats.turnResources.leveledSpellCasts = 1;
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const magicAction: Action = {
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

    const result = ActionStrategy.validateAction(campaign, level, character, magicAction, target);
    expect(result.allowed).toBe(true);
  });

  test("validateAction accepts attack action with turn order and sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.attacks = 2;
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const attackAction: Action = {
      type: "attack",
      cost: "action",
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
      targets: [character2],
    };

    // attempt the first attack on a turn
    let result = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(result.allowed).toBe(true);

    // attempt the second attack on a turn
    campaign.turnOrder.activeTurn!.usedResources.actions = 1;
    campaign.turnOrder.activeTurn!.usedResources.attacks = 1;
    result = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(result.allowed).toBe(true);

    // attempt spell attack
    attackAction.spellLevel = 1;
    character.currentStats.spellSlots[1].currentSlots = 1;
    character.currentStats.turnResources.leveledSpellCasts = 1;
    campaign.turnOrder.activeTurn!.usedResources.actions = 0;
    result = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(result.allowed).toBe(true);
  });

  test("validateAction accepts move action with turn order and sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const moveAction: Action = {
      type: "move",
    };

    const moveTarget: Target = {
      type: "path",
      path: [character.coord, { x: 0, y: 1 }],
      distance: 1,
    };

    let result = ActionStrategy.validateAction(campaign, level, character, moveAction, moveTarget);
    expect(result.allowed).toBe(true);

    moveAction.spellLevel = 1;
    character.currentStats.spellSlots[1].currentSlots = 1;
    character.currentStats.turnResources.leveledSpellCasts = 1;
    result = ActionStrategy.validateAction(campaign, level, character, moveAction, moveTarget);
    expect(result.allowed).toBe(true);
  });

  test("validateAction rejects magic action with no turn order and insufficient resources", () => {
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
      targets: [character2],
    };

    const result = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(result.allowed).toBe(false);
  });

  test("validateAction rejects magic action with turn order and insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    currentStats.spellSlots[1] = {
      currentSlots: 0,
      slotMaximum: 1,
    };
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const magicAction: Action = {
      type: "magic",
      cost: "action",
      spellLevel: 1,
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

    const received = ActionStrategy.validateAction(campaign, level, character, magicAction, target);
    expect(received.allowed).toBe(false);
  });

  test("validateAction rejects magic action on invalid target", () => {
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

    const result = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(result.allowed).toBe(false);
  });

  test("validateAction rejects attack action with turn order and insuffucient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const attackAction: Action = {
      type: "attack",
      cost: "action",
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
      targets: [character2],
    };

    // attempt an attack with no remaining actions
    campaign.turnOrder.activeTurn!.usedResources.actions = 1;
    let received = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(received.allowed).toBe(false);

    // attempt an attack with no remaining attacks
    campaign.turnOrder.activeTurn!.usedResources.attacks = 1;
    received = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(received.allowed).toBe(false);

    // attempt an attack with no bonus action
    campaign.turnOrder.activeTurn!.usedResources.bonusActions = 1;
    received = ActionStrategy.validateAction(campaign, level, character, attackAction, target);
    expect(received.allowed).toBe(false);
  });

  test("validateAction rejects attack action on invalid target", () => {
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
    let result = ActionStrategy.validateAction(campaign, level, character, action, spaceTarget);
    expect(result.allowed).toBe(false);

    // attack too many
    result = ActionStrategy.validateAction(campaign, level, character, action, multiTarget);
    expect(result.allowed).toBe(false);
  });

  test("validateAction rejects move action with turn order and insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);
    campaign.turnOrder.activeTurn!.usedResources.movement = 30;

    const moveAction: Action = {
      type: "move",
    };

    const moveTarget: Target = {
      type: "space",
      origin: { x: 0, y: 1 },
    };

    const received = ActionStrategy.validateAction(
      campaign,
      level,
      character,
      moveAction,
      moveTarget,
    );
    expect(received.allowed).toBe(false);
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
      targets: [character2],
    };

    const received = ActionStrategy.validateAction(campaign, level, character, action, target);
    expect(received.allowed).toBe(false);
  });
});
