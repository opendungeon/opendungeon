import { ExpressionType } from "#lib/diceroller.ts";
import { TurnOrder } from "#lib/domain/turnorder.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { describe, expect, test } from "vitest";

describe.concurrent("TurnOrder", () => {
  test("getStat retrieves current stat", () => {
    const character = createCharacter(
      "characterId",
      { ...STATS, dexterity: 10 },
      { ...STATS, dexterity: 15 },
    );
    const stat = character.getStat("dexterity");
    expect(stat).toBe(15);
  });

  test("getStat applies triggered stat effects", () => {
    const character = createCharacter(
      "characterId",
      { ...STATS, dexterity: 10 },
      { ...STATS, dexterity: 15 },
      [
        {
          name: "dexReduction",
          type: {
            type: "stat",
            stat: "dexterity",
            quantity: { type: ExpressionType.Literal, value: -2 },
          },
          triggers: [],
          wasTriggered: true,
          visibility: "public",
          duration: -1,
        },
      ],
    );
    const stat = character.getStat("dexterity");
    expect(stat).toBe(13);
  });

  test("getStat does not apply untriggered stat effects", () => {
    const character = createCharacter(
      "characterId",
      { ...STATS, dexterity: 10 },
      { ...STATS, dexterity: 15 },
      [
        {
          name: "dexReduction",
          type: {
            type: "stat",
            stat: "dexterity",
            quantity: { type: ExpressionType.Literal, value: -2 },
          },
          triggers: [],
          wasTriggered: false,
          visibility: "public",
          duration: -1,
        },
      ],
    );
    const stat = character.getStat("dexterity");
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
