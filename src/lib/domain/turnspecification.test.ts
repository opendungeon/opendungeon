import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { TurnOrder } from "./turnorder";
import { TurnSpecification } from "./turnspecification";
import { describe, expect, test } from "vitest";

describe.concurrent("TurnSpecification", () => {
  test("canSpendActionCost accepts with sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.legendaryActions = 1;
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, undefined);
    expect(result).toBe(true);

    result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(true);

    result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "bonusAction");
    expect(result).toBe(true);

    result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "reaction");
    expect(result).toBe(true);

    result = TurnSpecification.canSpendActionCost(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
    );
    expect(result).toBe(true);
  });

  test("canSpendActionCost rejects with insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.actions = 0;
    currentStats.turnResources.bonusActions = 0;
    currentStats.turnResources.reactions = 0;
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(false);

    result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "bonusAction");
    expect(result).toBe(false);

    result = TurnSpecification.canSpendActionCost(turnOrder.activeTurn!, character, "reaction");
    expect(result).toBe(false);

    result = TurnSpecification.canSpendActionCost(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
    );
    expect(result).toBe(false);
  });

  test("canUseAttackAction accepts with sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.attacks = 2;
    currentStats.turnResources.legendaryActions = 1;
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, undefined);
    expect(result).toBe(true);

    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(true);

    // second attack
    turnOrder.activeTurn!.usedResources.actions = 1;
    turnOrder.activeTurn!.usedResources.attacks = 1;
    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(true);

    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "bonusAction");
    expect(result).toBe(true);

    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "reaction");
    expect(result).toBe(true);

    result = TurnSpecification.canUseAttackAction(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
    );
    expect(result).toBe(true);
  });

  test("canUseAttackAction rejects with insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.actions = 0;
    currentStats.turnResources.bonusActions = 0;
    currentStats.turnResources.reactions = 0;
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(false);

    // cannot attack with no attacks left on the action
    turnOrder.activeTurn!.usedResources.attacks = 1;
    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "action");
    expect(result).toBe(false);

    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "bonusAction");
    expect(result).toBe(false);

    result = TurnSpecification.canUseAttackAction(turnOrder.activeTurn!, character, "reaction");
    expect(result).toBe(false);

    result = TurnSpecification.canUseAttackAction(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
    );
    expect(result).toBe(false);
  });

  test("canUseMagicAction accepts with sufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.leveledSpellCasts = 1;
    currentStats.turnResources.legendaryActions = 1;
    currentStats.spellSlots[1] = {
      currentSlots: 1,
      slotMaximum: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      undefined,
      undefined,
    );
    expect(result).toBe(true);

    // non-spell
    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "action",
      undefined,
    );
    expect(result).toBe(true);

    // cantrip
    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "action", 0);
    expect(result).toBe(true);

    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "action", 1);
    expect(result).toBe(true);

    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "bonusAction",
      1,
    );
    expect(result).toBe(true);

    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "reaction", 1);
    expect(result).toBe(true);

    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
      1,
    );
    expect(result).toBe(true);
  });

  test("canUseMagicAction rejects with insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    currentStats.turnResources.actions = 0;
    currentStats.turnResources.bonusActions = 0;
    currentStats.turnResources.reactions = 0;
    currentStats.turnResources.leveledSpellCasts = 1;
    currentStats.spellSlots[1] = {
      currentSlots: 1,
      slotMaximum: 1,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);

    let result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      undefined,
      undefined,
    );
    expect(result).toBe(true);

    // non-spell
    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "action",
      undefined,
    );
    expect(result).toBe(false);

    // cantrip
    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "action", 0);
    expect(result).toBe(false);

    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "action", 1);
    expect(result).toBe(false);

    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "bonusAction",
      1,
    );
    expect(result).toBe(false);

    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "reaction", 1);
    expect(result).toBe(false);

    result = TurnSpecification.canUseMagicAction(
      turnOrder.activeTurn!,
      character,
      "legendaryAction",
      1,
    );
    expect(result).toBe(false);

    // no leveled spell casts remaining
    character.currentStats.turnResources.leveledSpellCasts = 0;
    character.currentStats.turnResources.actions = 1;
    result = TurnSpecification.canUseMagicAction(turnOrder.activeTurn!, character, "action", 1);
    expect(result).toBe(false);
  });
});
