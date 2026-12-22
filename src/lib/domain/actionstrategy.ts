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

        return {
          allowed: hasSufficientResources,
          turn: activeTurn,
        };
      }
      case "magic": {
        if (action.spellLevel !== undefined && action.spellLevel > 0) {
          const result = character.getStat(["spellSlots", action.spellLevel, "currentSlots"]);
          const hasAvailableSpellSlot = result.ok && result.value > 0;
          switch (action.cost) {
            case "action": {
              hasSufficientResources = activeTurn.usedResources.actions === 0;
              break;
            }
            case "bonusAction": {
              hasSufficientResources = activeTurn.usedResources.bonusActions === 1;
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
            hasSufficientResources =
              activeTurn.usedResources.actions === 0 ||
              (activeTurn.usedResources.actions === 1 &&
                activeTurn.usedResources.attacks > 0 &&
                activeTurn.usedResources.attacks < unwrap(character.getStat(["maxAttacks"])));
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
