import { ExpressionType } from "#lib/diceroller.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { unwrap } from "@opendungeon/result";
import { describe, expect, test } from "vitest";

describe.concurrent("Character", () => {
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

  test("getStat applies active stat effect", () => {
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

  test("getStat does not apply inactive stat effects", () => {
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

  test("getStat does not find nonexistant or incomplete stats", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    let result = character.getStat(["abilityScores", "luck"]);
    expect(result.ok).toBe(false);
    result = character.getStat(["spellSlots", 10]);
    expect(result.ok).toBe(false);
    result = character.getStat(["damageTakenMultipliers", "soul"]);
    expect(result.ok).toBe(false);
  });
});
