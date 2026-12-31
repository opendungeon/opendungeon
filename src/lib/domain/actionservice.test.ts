import { ExpressionType } from "#lib/diceroller.ts";
import { ActionService } from "#lib/domain/actionservice.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { CELLS, createCharacter, createLevel, STATS } from "#lib/testing/factories.ts";
import type { Action, DashAction, Target } from "./action";
import type { DamageType } from "./damage";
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
      type: "path",
      distance: 1,
      path: [character.coord, { x: 0, y: 1 }],
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(true);
    expect(campaign.turnOrder.turns[0].usedResources.movement).toBe(1);
  });

  test("performAction does not move or consume resources with insufficient movement remaining", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.walkingSpeed = 0;
    currentStats.turnResources.movement = 0;
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: Action = {
      type: "move",
    };

    const target: Target = {
      type: "path",
      distance: 1,
      path: [character.coord, { x: 0, y: 1 }],
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
    expect(campaign.turnOrder.turns[0].usedResources.movement).toBe(0);
  });

  test("performAction dashes and adds movement to the turn", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);
    const campaign = new Campaign("id", "name", "gameMasterId", [level.id]);
    campaign.turnOrder.addCharacters([character]);

    const action: DashAction = {
      type: "dash",
      cost: "action",
    };

    const result = ActionService.performAction(campaign, level, character, action);
    expect(result.ok).toBe(true);
    expect(character.currentStats.turnResources.movement).toBe(
      character.currentStats.walkingSpeed * 2,
    );
  });

  test("performAction attacks and uses correct amount of attacks", () => {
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
  });

  test("performAction attacks and damages the target", () => {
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
      attackModifier: 20,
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
    expect(character2.currentStats.currentHitPoints < character2.currentStats.maxHitPoints);
  });

  test("performAction does not attack with insufficient attacks", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.turnResources.attacks = 1;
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
    expect(result.ok).toBe(false);
  });

  test("performAction casts a spell, uses leveled spell cast, and consumes spell slot", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.spellSlots[1] = {
      slotMaximum: 1,
      currentSlots: 1,
    };
    currentStats.turnResources.leveledSpellCasts = 1;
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
    expect(character.currentStats.spellSlots[action.spellLevel!].currentSlots === 0);
  });

  test("performAction does not cast a spell with insufficient leveled spell casts or spell slots", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats.spellSlots[1] = {
      slotMaximum: 1,
      currentSlots: 0,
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

    // no slots
    let result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);

    // no remaining leveled spell casts
    character.currentStats.spellSlots[1].currentSlots = 1;
    campaign.turnOrder.activeTurn!.usedResources.leveledSpellCasts = 1;
    result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
  });

  test("performAttack hits a target and deals damage which is affected by damage multipliers", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const damage = 10;
    const damageType: DamageType = "bludgeoning";
    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: 20,
      damages: [{ type: damageType, quantity: { type: ExpressionType.Literal, value: damage } }],
      destination: {
        entityTypes: ["creature"],
        range: 2,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    // normal
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(
      character.currentStats.maxHitPoints - damage,
    );

    // vulnerable
    character.currentStats.currentHitPoints = character.currentStats.maxHitPoints;
    character.currentStats.damageTakenMultipliers[damageType] = 2;
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(
      character.currentStats.maxHitPoints - damage * 2,
    );

    // resistant
    character.currentStats.currentHitPoints = character.currentStats.maxHitPoints;
    character.currentStats.damageTakenMultipliers[damageType] = 0.5;
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(
      character.currentStats.maxHitPoints - damage * 0.5,
    );

    // immune
    character.currentStats.currentHitPoints = character.currentStats.maxHitPoints;
    character.currentStats.damageTakenMultipliers[damageType] = 0;
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(character.currentStats.maxHitPoints);
  });

  test("performAttack always hits on a critical hit", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const damage = 10;
    const damageType: DamageType = "bludgeoning";
    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: -20,
      guaranteedCrit: true,
      damages: [{ type: damageType, quantity: { type: ExpressionType.Literal, value: damage } }],
      destination: {
        entityTypes: ["creature"],
        range: 2,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    // guaranteed crit
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(
      character.currentStats.maxHitPoints - damage,
    );

    action.guaranteedCrit = false;
    action.criticalThreshold = 1;
    character.currentStats.currentHitPoints = character.currentStats.maxHitPoints;

    // low critical threshold
    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(
      character.currentStats.maxHitPoints - damage,
    );
  });

  test("performAttack misses and doesn't deal any damage", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const damage = 10;
    const damageType: DamageType = "bludgeoning";
    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: -20,
      damages: [{ type: damageType, quantity: { type: ExpressionType.Literal, value: damage } }],
      destination: {
        entityTypes: ["creature"],
        range: 2,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    ActionService.performAttack(action, character);
    expect(character.currentStats.currentHitPoints).toBe(character.currentStats.maxHitPoints);
  });
});
