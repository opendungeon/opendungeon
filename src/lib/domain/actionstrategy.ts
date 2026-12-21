import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Action, Target } from "./action";
import type { Level } from "./level";
import { unwrap } from "@opendungeon/result";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target: Target,
  ): { allowed: boolean; turn?: Turn } {
    const isInTurnOrder = campaign.turnOrder.turns.some(
      ({ characterId }) => characterId === character.id,
    );
    if (!isInTurnOrder) {
      if (action.type === "magic" && action.spellLevel !== undefined && action.spellLevel > 0) {
        const result = character.getStat(["spellSlots", action.spellLevel, "currentSlots"]);
        const hasAvailableSpellSlot = result.ok && result.value > 0;
        return {
          allowed: hasAvailableSpellSlot,
        };
      }
      return {
        allowed: true,
      };
    }

    const activeTurn = campaign.turnOrder.activeTurn;
    const isCharactersTurn = activeTurn?.characterId === character.id;
    if (!isCharactersTurn) {
      return {
        allowed: false,
      };
    }

    let hasSufficientResources = false;
    switch (action.type) {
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
          unwrap(character.getStat(["movementSpeed"]));

        break;
      }
      case "attack": {
        switch (action.cost) {
          case "action": {
            hasSufficientResources =
              activeTurn.usedResources.actions === 0 &&
              activeTurn.usedResources.attacks < unwrap(character.getStat(["maxAttacks"]));
            break;
          }
          case "bonusAction": {
            hasSufficientResources = activeTurn.usedResources.bonusActions === 1;
            break;
          }
          default:
            break;
        }
        break;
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
