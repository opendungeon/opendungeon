import type { Campaign } from "#lib/domain/campaign.ts";
import { Character, type Action } from "#lib/domain/character.ts";
import { StatService } from "#lib/domain/statservice.ts";

export class ActionStrategy {
  static canAct(campaign: Campaign, character: Character, action: Action): boolean {
    const activeTurnOrder = campaign.turnOrders.find((turnOrder) =>
      turnOrder.turns.some(({ characterId }) => characterId === character.id),
    );
    if (!activeTurnOrder) {
      return true; // TODO: enforce resource limits (i.e. spell slots)
    }

    const { activeTurn, turns } = activeTurnOrder;
    const isCharactersTurn = turns[activeTurn].characterId === character.id;
    if (!isCharactersTurn) {
      return false;
    }

    const stat = StatService.getStat(character, action.consume);
    const hasSufficientResources = stat >= action.quantity;
    return hasSufficientResources;
  }
}
