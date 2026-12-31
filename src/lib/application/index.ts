import type { MoveAction, Target } from "#lib/domain/action.ts";
import { ActionService } from "#lib/domain/actionservice.ts";
import type { CampaignRepository } from "#lib/domain/campaign.ts";
import type { CharacterRepository } from "#lib/domain/character.ts";
import type { LevelRepository } from "#lib/domain/level.ts";

class Application {
  private _campaignRepo: CampaignRepository;
  private _characterRepo: CharacterRepository;
  private _levelRepo: LevelRepository;

  constructor(
    campaignRepo: CampaignRepository,
    characterRepo: CharacterRepository,
    levelRepo: LevelRepository,
  ) {
    this._campaignRepo = campaignRepo;
    this._characterRepo = characterRepo;
    this._levelRepo = levelRepo;
  }

  async moveCharacter(campaignId: string, characterId: string, x: number, y: number) {
    const campaign = await this._campaignRepo.byId(campaignId);
    const character = await this._characterRepo.byId(characterId);
    const level = await this._levelRepo.byId(character.currentLevelId);
    const { path, distance } = level.shortestPath(character.coord, { x, y });
    const moveAction: MoveAction = {
      type: "move",
    };
    const moveTarget: Target = {
      type: "path",
      distance,
      path,
    };
    ActionService.performAction(campaign, level, character, moveAction, moveTarget);
  }

  portCharacter() {}

  beginTurnOrder() {}

  performAction() {}
}
