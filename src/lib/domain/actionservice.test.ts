import { ActionService } from "#lib/domain/actionservice.ts";
import { Campaign } from "#lib/domain/campaign.ts";
import { type Action, type Target } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import { createCharacter, STATS } from "#lib/testing/factories.ts";
import { describe, expect, test } from "vitest";

describe.concurrent("ActionService", () => {
  test("performAction cannot move due to insufficient resources", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = new Level(
      "id",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
      ],
    );
    const campaign = new Campaign("id", "name", "gameMasterId", ["id"]);
    campaign.turnOrder.addCharacters([character]);
    campaign.turnOrder.turns[0].usedResources.movement = 30;

    const action: Action = {
      type: "move",
    };

    const target: Target = {
      type: "space",
      origin: { x: 1, y: 1 },
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
  });

  test("performAction can move but no valid path", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = new Level(
      "id",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "no", obstacles: [], pattern: -1 }],
      ],
    );
    const campaign = new Campaign("id", "name", "gameMasterId", ["id"]);
    campaign.turnOrder.addCharacters([character]);
    campaign.turnOrder.turns[0].usedResources.movement = 30;

    const action: Action = {
      type: "move",
    };

    const target: Target = {
      type: "space",
      origin: { x: 1, y: 1 },
    };

    const result = ActionService.performAction(campaign, level, character, action, target);
    expect(result.ok).toBe(false);
  });

  test("performAction can move and valid path and moves and consumes movement", () => {
    const baseStats = structuredClone(STATS);
    const currentStats = structuredClone(STATS);
    const character = createCharacter("characterId", baseStats, currentStats);
    const level = new Level(
      "id",
      "name",
      [],
      [],
      [],
      [
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
        [{ traversable: "yes", obstacles: [], pattern: -1 }],
      ],
    );
    const campaign = new Campaign("id", "name", "gameMasterId", ["id"]);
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
});
