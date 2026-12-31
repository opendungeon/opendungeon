import { TurnOrder } from "#lib/domain/turnorder.ts";

export class Campaign {
  readonly id: string;
  readonly name: string;
  readonly gameMasterId: string; // player id
  readonly levelIds: string[];
  private _turnOrder: TurnOrder;

  constructor(id: string, name: string, gameMasterId: string, levelIds: string[]) {
    this.id = id;
    this.name = name;
    this.gameMasterId = gameMasterId;
    this.levelIds = levelIds;
    this._turnOrder = new TurnOrder();
  }

  get turnOrder(): TurnOrder {
    return this._turnOrder;
  }
}

export interface CampaignRepository {
  byId(campaignId: string): Promise<Campaign>;
}
