import type { Campaign } from "#lib/domain/campaign.ts";
import { Character, type Action } from "#lib/domain/character.ts";
import type { Turn } from "#lib/domain/turnorder.ts";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    character: Character,
    action: Action,
  ): { allowed: boolean; turn?: Turn } {
    const isInTurnOrder = campaign.turnOrder.turns.some(
      ({ characterId }) => characterId === character.id,
    );
    if (!isInTurnOrder) {
      return {
        allowed: true,
      }; // TODO: enforce resource limits (i.e. spell slots)
    }

    const activeTurn = campaign.turnOrder.activeTurn;
    const isCharactersTurn = activeTurn?.characterId === character.id;
    if (!isCharactersTurn) {
      return {
        allowed: false,
      };
    }

    const stat = character.getStat(action.cost.stat, activeTurn);
    const hasSufficientResources = stat >= action.cost.quantity;
    return {
      allowed: hasSufficientResources,
      turn: activeTurn,
    };
  }
}
