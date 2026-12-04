import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character, type Action } from "#lib/domain/character.ts";
import type { Level } from "#lib/domain/level.ts";
import { error, ok, type Result } from "@opendungeon/result";

export class ActionService {
  static move(
    campaign: Campaign,
    character: Character,
    level: Level,
    x: number,
    y: number,
  ): Result<void, string> {
    const from = character.coord;
    const to = { x, y };
    const { distance, path } = level.shortestPath(from, to);
    if (path.length < 1) {
      return error("No valid path.");
    }

    const destination = path.at(-1)!;
    const action: Action = {
      type: "move",
      cost: {
        stat: "movement",
        quantity: distance,
      },
    };
    const { allowed, turn } = ActionStrategy.validateAction(campaign, character, action);
    if (!allowed) {
      return error("Cannot move.");
    }

    character.coord = destination;
    if (turn) {
      turn.usedResources.movement += distance;
    }

    return ok(undefined);
  }
}
