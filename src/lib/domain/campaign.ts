type Turn = {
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
}

export interface CampaignRepository {
  byId(campaignId: string): Promise<Campaign>;
}
