import type { Campaign, Turn } from "#lib/domain/campaign.ts";
import { Character, type Action } from "#lib/domain/character.ts";
import { StatService } from "#lib/domain/statservice.ts";

export class ActionStrategy {
  static validateAction(
    campaign: Campaign,
    character: Character,
    action: Action,
  ): { allowed: boolean; turn?: Turn } {
    const activeTurnOrder = campaign.turnOrders.find((turnOrder) =>
      turnOrder.turns.some(({ characterId }) => characterId === character.id),
    );
    if (!activeTurnOrder) {
      return {
        allowed: false,
      }; // TODO: enforce resource limits (i.e. spell slots)
    }

    const { activeTurn, turns } = activeTurnOrder;
    const isCharactersTurn = turns[activeTurn].characterId === character.id;
    if (!isCharactersTurn) {
      return {
        allowed: false,
      };
    }

    const stat = StatService.getStat(character, action.cost.stat, turns[activeTurn]);
    const hasSufficientResources = stat >= action.cost.quantity;
    return {
      allowed: hasSufficientResources,
      turn: turns[activeTurn],
    };
  }
}
