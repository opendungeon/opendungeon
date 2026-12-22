import { DiceRoller } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import type { Action, AttackAction, EntityType, Target } from "./action";
import { error, ok, unwrap, type Result } from "@opendungeon/result";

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

        break;
      }
      case "attack": {
        // only one creature can be attacked at a time
        const targetQuantity = action.destination.quantity
          ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
          : undefined;
        if (
          target.type !== "creature" ||
          target.targets.length !== 1 ||
          targetQuantity?.total !== target.targets.length
        ) {
          return error("Invalid target.");
        }

        if (turn) {
          switch (action.cost) {
            case "action": {
              if (turn.usedResources.attacks === 0) {
                turn.usedResources.actions += 1;
              }
              turn.usedResources.attacks += 1;
              break;
            }
            case "bonusAction": {
              turn.usedResources.bonusActions += 1;
              break;
            }
            default:
              break;
          }

          // attack the target (WIP)
          const modifier = (action as AttackAction).attackModifier;
          const attackResult = unwrap(
            unwrap(DiceRoller.parse(`1d20 ${modifier >= 0 ? "+" : "-"} ${modifier}`)).evaluate(),
          ).total;
          const armorClass = unwrap(target.targets[0].getStat(["armorClass"]));
          if (attackResult >= armorClass) {
            (action as AttackAction).damages.forEach(({ type, quantity }) => {
              const result = unwrap(DiceRoller.fromExpression(quantity).evaluate());
              const damageMultiplierResult = target.targets[0].getStat(["damageMultipliers", type]);
              const damageMultiplier = damageMultiplierResult.ok ? damageMultiplierResult.value : 1;
              const resultingHitpoints = Math.max(
                0,
                target.targets[0].currentStats["currentHitPoints"] -
                  result.total * damageMultiplier,
              );
              target.targets[0].currentStats["currentHitPoints"] = resultingHitpoints;
              // todo: trigger effects, apply effects, etc
            });
          }
        }

        break;
      }
      case "magic": {
        const targetQuantity = action.destination.quantity
          ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
          : undefined;
        // todo: determine if target space is valid
        if (target.type === "creature" && targetQuantity?.total !== target.targets.length) {
          return error("Invalid target.");
        }

        if (turn) {
          if (action.spellLevel !== undefined && action.spellLevel > 0) {
            turn.usedResources.leveledSpellCasts += 1;
          }

          switch (action.cost) {
            case "action": {
              turn.usedResources.actions += 1;
              break;
            }
            case "bonusAction": {
              turn.usedResources.bonusActions += 1;
              break;
            }
            default:
              break;
          }
        }

        break;
      }
      default: {
        break;
      }
    }

    return ok(undefined);
  }
}
