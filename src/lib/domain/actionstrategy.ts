import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Action, PathTarget, Target } from "./action";
import { ActionSpecification } from "./actionspecification";
import type { Level } from "./level";
import { TurnSpecification } from "./turnspecification";
import { error, ok, type Result } from "@opendungeon/result";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target?: Target,
  ): Result<{ turn: Turn | undefined }, string> {
    const characterInTurnOrder = campaign.turnOrder.checkCharacter(character.id).exists;
    if (!characterInTurnOrder) {
      const isLevelledSpell =
        action.type === "magic" && action.spellLevel !== undefined && action.spellLevel > 0;
      if (isLevelledSpell) {
        if (character.hasAvailableSpellSlot(action.spellLevel!)) {
          return ok({
            turn: undefined,
          });
        } else {
          return error("Insufficient resources.");
        }
      }
      return ok({
        turn: undefined,
      });
    }

    const isCharactersTurn = campaign.turnOrder.checkCharacter(character.id).isActiveTurn;
    const actionCanBeUsedOutOfTurn =
      action.cost === "reaction" || action.cost === "legendaryAction";
    if (!isCharactersTurn && !actionCanBeUsedOutOfTurn) {
      return error("Action cannot be performed out of turn.");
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

    if (!hasSufficientResources) {
      return error("Insufficient resources.");
    }

    if (!hasValidTarget) {
      return error("Invalid target.");
    }

    return ok({ turn: activeTurn });
  }
}
