import { ExpressionType } from "#lib/diceroller.ts";
import { TurnOrder } from "#lib/domain/turnorder.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { unwrap } from "@opendungeon/result";
import { describe, expect, test } from "vitest";

describe.concurrent("TurnOrder", () => {
  test("getStat retrieves current stat", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats["abilityScores"]["dexterity"] = {
      value: 15,
      modifier: 2,
    };
    const character = createCharacter("characterId", baseStats, currentStats);
    const stat = unwrap(character.getStat(["abilityScores", "dexterity", "value"]));
    expect(stat).toBe(15);
  });

  test("getStat applies triggered stat effects", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats["abilityScores"]["dexterity"] = {
      value: 15,
      modifier: 2,
    };
    const character = createCharacter("characterId", baseStats, currentStats, [
      {
        name: "dexReduction",
        type: "stat",
        stat: ["abilityScores", "dexterity", "value"],
        quantity: { type: ExpressionType.Literal, value: 2 },
        operation: "subtract",
        triggers: [],
        isActive: true,
      },
    ]);
    const stat = unwrap(character.getStat(["abilityScores", "dexterity", "value"]));
    expect(stat).toBe(13);
  });

  test("getStat does not apply untriggered stat effects", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    currentStats["abilityScores"]["dexterity"] = {
      value: 15,
      modifier: 2,
    };
    const character = createCharacter("characterId", baseStats, currentStats, [
      {
        name: "dexReduction",
        type: "stat",
        stat: ["abilityScores", "dexterity", "value"],
        quantity: { type: ExpressionType.Literal, value: 2 },
        operation: "subtract",
        triggers: [],
        isActive: false,
      },
    ]);
    const stat = unwrap(character.getStat(["abilityScores", "dexterity", "value"]));
    expect(stat).toBe(15);
  });

  test("getStat subtracts turn resources", () => {
    const character = createCharacter(
      "characterId",
      { ...STATS, movement: 10 },
      { ...STATS, movement: 10 },
    );

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([character]);
    turnOrder.activeTurn!.usedResources.movement = 5;

    const stat = character.getStat("movement", turnOrder.activeTurn!);
    expect(stat).toBe(5);
  });
});
