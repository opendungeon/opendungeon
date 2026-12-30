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
      const isLevelledSpell =
        action.type === "magic" && action.spellLevel !== undefined && action.spellLevel > 0;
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

        if (action.spellLevel !== undefined) {
          hasSufficientResources = TurnSpecification.canUseMagicAction(
            activeTurn,
            character,
            action.cost,
            action.spellLevel,
          );

          break;
        }

        const movementSpent = activeTurn.usedResources.movement + (target as PathTarget).distance;
        hasSufficientResources = movementSpent <= character.currentStats.turnResources.movement;

        break;
      }
      case "magic": {
        hasValidTarget =
          target !== undefined &&
          ActionSpecification.magicActionHasValidTarget(action, target, character, level);

        hasSufficientResources = TurnSpecification.canUseMagicAction(
          activeTurn,
          character,
          action.cost,
          action.spellLevel,
        );

        break;
      }
      case "attack": {
        hasValidTarget =
          target !== undefined &&
          ActionSpecification.attackActionHasValidTarget(action, target, character);

        if (action.spellLevel !== undefined) {
          hasSufficientResources = TurnSpecification.canUseMagicAction(
            activeTurn,
            character,
            action.cost,
            action.spellLevel,
          );

          break;
        }

        hasSufficientResources = TurnSpecification.canUseAttackAction(
          activeTurn,
          character,
          action.cost,
        );
        break;
      }
      case "dash": {
        hasValidTarget = target === undefined;
        hasSufficientResources = TurnSpecification.canSpendActionCost(
          activeTurn,
          character,
          action.cost,
        );
        break;
      }
    }

    return {
      allowed: hasSufficientResources && hasValidTarget,
      turn: activeTurn,
    };
  }
}
