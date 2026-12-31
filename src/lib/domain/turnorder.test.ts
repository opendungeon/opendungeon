import { TurnOrder } from "#lib/domain/turnorder.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { describe, expect, test } from "vitest";

describe.concurrent("TurnOrder", () => {
  test("advance changes turn", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 100 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 50 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character1");

    turnOrder.advance(); // 0 -> 1
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character2");
  });

  test("advance loops back to start", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 100 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 50 }),
      createCharacter("character3", STATS, STATS),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);

    turnOrder.advance(); // 1, 0 -> 1, 1
    turnOrder.advance(); // 1, 1 -> 1, 2
    turnOrder.advance(); // 1, 2 -> 2, 0

    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.round).toBe(2);
    expect(turnOrder.activeTurn!.characterId).toBe("character1");
  });

  test("addCharacters sets activeTurn", () => {
    const turnOrder = new TurnOrder();
    expect(turnOrder.activeTurn).toBeNull();

    turnOrder.addCharacters([createCharacter("character1", STATS, STATS)]);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character1");
  });

  test("addCharacters merges new characters into place", () => {
    const characterGroup1 = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 500 }),
      createCharacter("character3", STATS, { ...STATS, initiativeModifier: 300 }),
      createCharacter("character5", STATS, { ...STATS, initiativeModifier: 100 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characterGroup1);
    expect(turnOrder.turns.length).toBe(3);

    const characterGroup2 = [
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 400 }),
      createCharacter("character4", STATS, { ...STATS, initiativeModifier: 200 }),
    ];
    turnOrder.addCharacters(characterGroup2);
    expect(turnOrder.turns.length).toBe(5);
    expect(turnOrder.turns.map(({ characterId }) => characterId)).toEqual([
      "character1",
      "character2",
      "character3",
      "character4",
      "character5",
    ]);
  });

  test("addCharacters maintains activeTurn position", () => {
    const characterGroup1 = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 500 }),
      createCharacter("character3", STATS, { ...STATS, initiativeModifier: 300 }),
      createCharacter("character5", STATS, { ...STATS, initiativeModifier: 100 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characterGroup1);
    turnOrder.advance();
    expect(turnOrder.turns.length).toBe(3);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character3");

    const characterGroup2 = [
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 400 }),
      createCharacter("character4", STATS, { ...STATS, initiativeModifier: 200 }),
    ];
    turnOrder.addCharacters(characterGroup2);
    expect(turnOrder.turns.length).toBe(5);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character3");
  });

  test("removeCharacters nulls activeTurn", () => {
    const turnOrder = new TurnOrder();
    turnOrder.addCharacters([createCharacter("character1", STATS, STATS)]);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character1");

    turnOrder.removeCharacters(["character1"]);
    expect(turnOrder.activeTurn).toBeNull();
  });

  test("removeCharacters removes characters and leaves others in place", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 500 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 400 }),
      createCharacter("character3", STATS, { ...STATS, initiativeModifier: 300 }),
      createCharacter("character4", STATS, { ...STATS, initiativeModifier: 200 }),
      createCharacter("character5", STATS, { ...STATS, initiativeModifier: 100 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);
    expect(turnOrder.turns.length).toBe(5);

    turnOrder.removeCharacters(["character2", "character4"]);
    expect(turnOrder.turns.length).toBe(3);
    expect(turnOrder.turns.map(({ characterId }) => characterId)).toEqual([
      "character1",
      "character3",
      "character5",
    ]);
  });

  test("removeCharacters maintains activeTurn position", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 500 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 400 }),
      createCharacter("character3", STATS, { ...STATS, initiativeModifier: 300 }),
      createCharacter("character4", STATS, { ...STATS, initiativeModifier: 200 }),
      createCharacter("character5", STATS, { ...STATS, initiativeModifier: 100 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);
    turnOrder.advance();
    turnOrder.advance();
    expect(turnOrder.turns.length).toBe(5);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character3");

    turnOrder.removeCharacters(["character2", "character4"]);
    expect(turnOrder.turns.length).toBe(3);
    expect(turnOrder.turns.map(({ characterId }) => characterId)).toEqual([
      "character1",
      "character3",
      "character5",
    ]);
    expect(turnOrder.activeTurn).not.toBeNull();
    expect(turnOrder.activeTurn!.characterId).toBe("character3");
  });

  test("checkCharacter reports a character doesn't exist", () => {
    const turnOrder = new TurnOrder();

    const { exists, isActiveTurn } = turnOrder.checkCharacter("id");
    expect(exists).toBe(false);
    expect(isActiveTurn).toBe(false);
  });

  test("checkCharacter reports a character exists but isn't their turn", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 100 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 50 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);

    const { exists, isActiveTurn } = turnOrder.checkCharacter("character2");
    expect(exists).toBe(true);
    expect(isActiveTurn).toBe(false);
  });

  test("checkCharacter reports a character exists and is their turn", () => {
    const characters = [
      createCharacter("character1", STATS, { ...STATS, initiativeModifier: 100 }),
      createCharacter("character2", STATS, { ...STATS, initiativeModifier: 50 }),
    ];

    const turnOrder = new TurnOrder();
    turnOrder.addCharacters(characters);

    const { exists, isActiveTurn } = turnOrder.checkCharacter("character1");
    expect(exists).toBe(true);
    expect(isActiveTurn).toBe(true);
  });
});
