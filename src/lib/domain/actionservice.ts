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
      consume: "movement",
      quantity: distance,
    };
    if (!ActionStrategy.canAct(campaign, character, action)) {
      return error("Cannot move.");
    }

    character.coord = destination;
    // TODO: update turn order stats

    return ok(undefined);
  }
}
