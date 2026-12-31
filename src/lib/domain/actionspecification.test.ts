import { ExpressionType } from "#lib/diceroller.ts";
import { CELLS, createCharacter, createLevel, STATS } from "#lib/testing/factories.ts";
import type { Action, Target } from "./action";
import { ActionSpecification } from "./actionspecification";
import { describe, expect, test } from "vitest";

describe.concurrent("TurnSpecification", () => {
  test("attackActionHasValidTarget accepts valid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);

    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: 0,
      damages: [{ type: "bludgeoning", quantity: { type: ExpressionType.Literal, value: 1 } }],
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

    const result = ActionSpecification.attackActionHasValidTarget(action, target, character);
    expect(result).toBe(true);
  });

  test("attackActionHasValidTarget rejects invalid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);

    const action: Action = {
      type: "attack",
      cost: "action",
      attackModifier: 0,
      damages: [{ type: "bludgeoning", quantity: { type: ExpressionType.Literal, value: 1 } }],
      destination: {
        entityTypes: ["creature"],
        range: 2,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const spaceTarget: Target = {
      type: "space",
      origin: { x: 0, y: 0 },
    };

    const selfTarget: Target = {
      type: "creature",
      targets: [character],
    };

    const multiTarget: Target = {
      type: "creature",
      targets: [character2, character2],
    };

    const validTarget: Target = {
      type: "creature",
      targets: [character2],
    };

    let result = ActionSpecification.attackActionHasValidTarget(action, spaceTarget, character);
    expect(result).toBe(false);

    result = ActionSpecification.attackActionHasValidTarget(action, selfTarget, character);
    expect(result).toBe(false);

    result = ActionSpecification.attackActionHasValidTarget(action, multiTarget, character);
    expect(result).toBe(false);

    action.destination.range = 0;
    character2.coord.y = 1;
    result = ActionSpecification.attackActionHasValidTarget(action, validTarget, character);
    expect(result).toBe(false);
  });

  test("magicActionHasValidTarget accepts valid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);

    const action: Action = {
      type: "magic",
      cost: "action",
      destination: {
        entityTypes: ["self", "creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 2 },
      },
    };

    const creatureTarget: Target = {
      type: "creature",
      targets: [character, character2],
    };

    const spaceTarget: Target = {
      type: "space",
      origin: { x: 0, y: 0 },
    };

    let result = ActionSpecification.magicActionHasValidTarget(
      action,
      creatureTarget,
      character,
      level,
    );
    expect(result).toBe(true);

    result = ActionSpecification.magicActionHasValidTarget(action, spaceTarget, character, level);
    expect(result).toBe(true);
  });

  test("magicActionHasValidTarget rejects invalid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const character2 = createCharacter("characterId2", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);

    const action: Action = {
      type: "magic",
      cost: "action",
      destination: {
        entityTypes: ["creature"],
        range: 48,
        quantity: { type: ExpressionType.Literal, value: 1 },
      },
    };

    const selfTarget: Target = {
      type: "creature",
      targets: [character],
    };

    const multiTarget: Target = {
      type: "creature",
      targets: [character, character2],
    };

    const spaceTarget: Target = {
      type: "space",
      origin: { x: 5, y: 5 },
    };

    const pathTarget: Target = {
      type: "path",
      path: [],
      distance: 0,
    };

    let result = ActionSpecification.magicActionHasValidTarget(
      action,
      selfTarget,
      character,
      level,
    );
    expect(result).toBe(false);

    action.destination.entityTypes = ["self"];
    result = ActionSpecification.magicActionHasValidTarget(action, multiTarget, character, level);
    expect(result).toBe(false);

    result = ActionSpecification.magicActionHasValidTarget(action, spaceTarget, character, level);
    expect(result).toBe(false);

    result = ActionSpecification.magicActionHasValidTarget(action, pathTarget, character, level);
    expect(result).toBe(false);
  });

  test("moveActionHasValidTarget accepts valid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);

    const moveAction: Action = {
      type: "move",
    };
    const instantMoveAction: Action = {
      type: "move",
      instantMovement: true,
    };

    const pathTarget: Target = {
      type: "path",
      path: [character.coord, { x: 0, y: 1 }],
      distance: 1,
    };
    const spaceTarget: Target = {
      type: "space",
      origin: { x: 0, y: 1 },
    };

    let result = ActionSpecification.moveActionHasValidTarget(moveAction, pathTarget, level);
    expect(result).toBe(true);

    result = ActionSpecification.moveActionHasValidTarget(instantMoveAction, spaceTarget, level);
    expect(result).toBe(true);
  });

  test("moveActionHasValidTarget rejects invalid target", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(baseStats);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = createLevel("id", "name", CELLS);

    const moveAction: Action = {
      type: "move",
    };
    const instantMoveAction: Action = {
      type: "move",
      instantMovement: true,
    };

    const pathTarget: Target = {
      type: "path",
      path: [character.coord, { x: 0, y: 2 }],
      distance: 1,
    };
    const spaceTarget: Target = {
      type: "space",
      origin: { x: 0, y: 2 },
    };

    let result = ActionSpecification.moveActionHasValidTarget(moveAction, pathTarget, level);
    expect(result).toBe(false);

    result = ActionSpecification.moveActionHasValidTarget(instantMoveAction, spaceTarget, level);
    expect(result).toBe(false);

    // non-instant movement should require a path
    spaceTarget.origin = { x: 0, y: 1 };
    result = ActionSpecification.moveActionHasValidTarget(moveAction, spaceTarget, level);
    expect(result).toBe(false);

    // instant movement should not require a path
    pathTarget.path = [character.coord, { x: 0, y: 1 }];
    result = ActionSpecification.moveActionHasValidTarget(instantMoveAction, pathTarget, level);
    expect(result).toBe(false);
  });
});
