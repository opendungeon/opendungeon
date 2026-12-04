import { DiceRoller } from "#lib/diceroller.ts";
import type { Character } from "./character";
import { StatService } from "./statservice";

export type Turn = {
  characterId: string;
  initiative: number;
  usedResources: {
    movement: number;
    actions: number;
    bonusActions: number;
    reactions: number;
    legendaryActions: number;
  };
};

export type TurnOrder = {
  activeTurn: number;
  turns: Turn[];
};

export class Campaign {
  readonly id: string;
  readonly name: string;
  readonly gameMasterId: string; // player id
  readonly levelIds: string[];
  private _turnOrders: TurnOrder[];

  constructor(
    id: string,
    name: string,
    gameMasterId: string,
    levelIds: string[],
    turnOrders: TurnOrder[],
  ) {
    this.id = id;
    this.name = name;
    this.gameMasterId = gameMasterId;
    this.levelIds = levelIds;
    this._turnOrders = turnOrders;
  }

  get turnOrders(): TurnOrder[] {
    return this._turnOrders;
  }

  createTurnOrder(characters: Character[]) {
    const turns = characters
      .map((character) => {
        const modifier = StatService.getStat(character, "initiativeModifier");
        const result = Math.ceil(Math.random() * 20) + modifier;
        return {
          characterId: character.id,
          initiative: result,
          usedResources: {
            movement: 0,
            actions: 0,
            bonusActions: 0,
            reactions: 0,
            legendaryActions: 0,
          },
        };
      })
      .sort((a, b) => b.initiative - a.initiative);
    const turnOrder: TurnOrder = {
      activeTurn: 0,
      turns,
    };
    this._turnOrders.push(turnOrder);
  }
}

export interface CampaignRepository {
  byId(campaignId: string): Promise<Campaign>;
}
