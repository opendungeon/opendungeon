import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Action, Target } from "./action";
import type { Level } from "./level";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target: Target,
  ): { allowed: boolean; turn?: Turn } {
    const activeTurn = campaign.turnOrder.activeTurn;
    if (!activeTurn) {
      return {
        allowed: false,
      };
    }

    const characterInTurnOrder = campaign.turnOrder.checkCharacter(character.id).exists;
    if (!characterInTurnOrder) {
      // todo: add methods to the ActionSpecification for these checks
      // specification.isCastingLeveledSpell(action)
      if (action.type === "magic" && action.spellLevel !== undefined) {
        // add specification.hasAvailableSpellSlot(spellLevel)
        const hasAvailableSpellSlot =
          character.currentStats.spellSlots[action.spellLevel].currentSlots > 0;
        return {
          allowed: hasAvailableSpellSlot,
        };
      }
      return {
        allowed: true,
      };
    }

    const isCharactersTurn = campaign.turnOrder.checkCharacter(character.id).isActiveTurn;
    if (!isCharactersTurn) {
      // todo: Reaction validation
      return {
        allowed: false,
      };
    }

    let hasSufficientResources = false;
    switch (action.type) {
      // todo: add methods to the ActionSpecification for some of these checks
      // specification.validateTarget(action)
      case "move": {
        if (target.type !== "space") {
          return {
            allowed: false,
          };
        }
        const from = character.coord;
        const to = target.origin;
        const { distance, path } = level.shortestPath(from, to);
        if (path.length < 1) {
          return {
            allowed: false,
          };
        }

        const destination = path.at(-1)!;
        character.coord = destination;

        hasSufficientResources =
          activeTurn.usedResources.movement + distance <=
          character.currentStats.turnResources.movement;

        return {
          allowed: hasSufficientResources,
          turn: activeTurn,
        };
      }
      case "magic": {
        if (action.spellLevel) {
          const hasAvailableSpellSlot =
            character.currentStats.spellSlots[action.spellLevel].currentSlots > 0;
          switch (action.cost) {
            case "action": {
              hasSufficientResources =
                activeTurn.usedResources.actions < character.currentStats.turnResources.actions;
              break;
            }
            case "bonusAction": {
              hasSufficientResources =
                activeTurn.usedResources.bonusActions <
                character.currentStats.turnResources.bonusActions;
              break;
            }
            default:
              hasSufficientResources = true;
          }

          return {
            allowed: hasSufficientResources && hasAvailableSpellSlot,
            turn: activeTurn,
          };
        }
      }
      case "attack": {
        switch (action.cost) {
          case "action": {
            // todo: turn order specification method
            // specification.canUseAttackAction
            // true if hasn't used an action yet or has used an action to attack already, but not more than the maximum.
            hasSufficientResources =
              activeTurn.usedResources.actions === 0 ||
              (activeTurn.usedResources.actions === 1 &&
                activeTurn.usedResources.attacks > 0 &&
                activeTurn.usedResources.attacks < character.currentStats.turnResources.attacks);
            break;
          }
          case "bonusAction": {
            hasSufficientResources = activeTurn.usedResources.bonusActions === 0;
            break;
          }
          default:
            hasSufficientResources = true;
            break;
        }

        return {
          allowed: hasSufficientResources,
          turn: activeTurn,
        };
      }
      default:
        hasSufficientResources = true;
    }

    return {
      allowed: hasSufficientResources,
      turn: activeTurn,
    };
  }
}
