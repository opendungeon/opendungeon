import { DiceRoller, ExpressionType, type Expression } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import type {
  Action,
  AttackAction,
  CreatureTarget,
  EntityType,
  PathTarget,
  Target,
} from "./action";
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
        // only consume movement when a path must be traversed
        if (turn && target.type === "path") {
          turn.usedResources.movement += target.distance;
        }

        break;
      }
      case "attack": {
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

          // attack the target and apply damage (WIP)
          // todo: encapsulate this code for simplicity and testing
          const modifier = action.attackModifier;
          const attackResult = unwrap(
            unwrap(
              DiceRoller.parse(
                `${action.advantage ? "adv(1d20)" : "1d20"} ${modifier >= 0 ? "+" : "-"} ${modifier}`,
              ),
            ).evaluate(),
          );
          const armorClass = (target as CreatureTarget).targets[0].currentStats.armorClass;
          if (attackResult.total >= armorClass) {
            (action as AttackAction).damages.forEach(({ type, quantity }) => {
              // calculate damage
              const isCriticalHit =
                quantity.type === ExpressionType.Dice &&
                (action.guaranteedCrit ||
                  (action.advantage
                    ? attackResult.rolls.slice(0, 2).includes(20)
                    : attackResult.rolls[0] === 20));
              const damageRoll = isCriticalHit
                ? {
                    ...quantity,
                    count: quantity.count * 2,
                  }
                : quantity;
              const damage = unwrap(DiceRoller.fromExpression(damageRoll).evaluate());

              // get damage taken multiplier
              const damageMultiplier = (target as CreatureTarget).targets[0].currentStats
                .damageTakenMultipliers[type];

              // apply damage to hit points
              const resultingHitpoints = Math.max(
                0,
                (target as CreatureTarget).targets[0].currentStats["currentHitPoints"] -
                  Math.floor(damage.total * damageMultiplier),
              );
              (target as CreatureTarget).targets[0].currentStats["currentHitPoints"] =
                resultingHitpoints;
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
          if (action.spellLevel !== undefined) {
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
