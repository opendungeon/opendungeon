import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import type { Action, Target } from "./action";
import { error, ok, type Result } from "@opendungeon/result";

export class ActionService {
  static performAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target: Target,
  ): Result<void, string> {
    const { allowed, turn } = ActionStrategy.validateAction(
      campaign,
      level,
      character,
      action,
      target,
    );
    if (!allowed) {
      return error("Cannot perform action.");
    }

    switch (action.type) {
      case "move": {
        if (target.type !== "space") {
          return error("Invalid target.");
        }

        const from = character.coord;
        const to = target.origin;
        const { distance, path } = level.shortestPath(from, to);
        if (path.length < 1) {
          return error("No valid path.");
        }

        const destination = path.at(-1)!;
        character.coord = destination;

        if (turn) {
          turn.usedResources.movement += distance;
        }
      }
      case "attack": {
        if (turn) {
          switch (action.cost) {
            case "action": {
              if (turn.usedResources.attacks === 0) {
                turn.usedResources.actions += 1;
              }
              turn.usedResources.attacks += 1;
            }
            case "bonusAction": {
              turn.usedResources.bonusActions += 1;
              break;
            }
            default:
              break;
          }
        }
      }
      default: {
        break;
      }
    }

    return ok(undefined);
  }
}
