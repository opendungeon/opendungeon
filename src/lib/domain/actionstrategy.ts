import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Action, PathTarget, Target } from "./action";
import { ActionSpecification } from "./actionspecification";
import type { Level } from "./level";
import { TurnSpecification } from "./turnspecification";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target?: Target,
  ): { allowed: boolean; turn?: Turn } {
    const characterInTurnOrder = campaign.turnOrder.checkCharacter(character.id).exists;
    if (!characterInTurnOrder) {
      const isLevelledSpell = action.type === "magic" && action.spellLevel !== undefined;
      if (isLevelledSpell) {
        return {
          allowed: character.hasAvailableSpellSlot(action.spellLevel!),
        };
      }
      return {
        allowed: true,
      };
    }

    const isCharactersTurn = campaign.turnOrder.checkCharacter(character.id).isActiveTurn;
    const actionCanBeUsedOutOfTurn =
      action.cost === "reaction" || action.cost === "legendaryAction";
    if (!isCharactersTurn && !actionCanBeUsedOutOfTurn) {
      return {
        allowed: false,
      };
    }

    const activeTurn = campaign.turnOrder.activeTurn!;

    let hasSufficientResources: boolean;
    let hasValidTarget: boolean;
    switch (action.type) {
      case "move": {
        hasValidTarget =
          target !== undefined &&
          ActionSpecification.moveActionHasValidTarget(action, target, level);

        const movementSpent = activeTurn.usedResources.movement + (target as PathTarget).distance;
        hasSufficientResources = movementSpent <= character.currentStats.turnResources.movement;

        break;
      }
      case "magic": {
        hasValidTarget =
          target !== undefined && ActionSpecification.magicActionHasValidTarget(action, target);

        hasSufficientResources = TurnSpecification.canUseMagicAction(
          activeTurn,
          character,
          action.cost,
          action.spellLevel,
        );

        if (action.spellLevel) {
          hasSufficientResources =
            hasSufficientResources &&
            character.currentStats.spellSlots[action.spellLevel].currentSlots > 0;
        }

        break;
      }
      case "attack": {
        hasValidTarget =
          target !== undefined && ActionSpecification.attackActionHasValidTarget(action, target);

        switch (action.cost) {
          case "action": {
            hasSufficientResources = TurnSpecification.canUseAttackAction(activeTurn, character);
            break;
          }
          case "bonusAction": {
            hasSufficientResources = TurnSpecification.hasResourceAvailable(
              activeTurn,
              character,
              "bonusActions",
            );
            break;
          }
          case "reaction": {
            hasSufficientResources = TurnSpecification.hasResourceAvailable(
              activeTurn,
              character,
              "reactions",
            );
            break;
          }
          case "legendaryAction": {
            hasSufficientResources = TurnSpecification.hasResourceAvailable(
              activeTurn,
              character,
              "legendaryActions",
            );
            break;
          }
          default:
            hasSufficientResources = true;
            break;
        }

        break;
      }
      case "dash": {
        hasValidTarget = target === undefined;
        hasSufficientResources = true;
        break;
      }
      default: {
        hasSufficientResources = true;
        hasValidTarget = true;
      }
    }

    return {
      allowed: hasSufficientResources && hasValidTarget,
      turn: activeTurn,
    };
  }
}
