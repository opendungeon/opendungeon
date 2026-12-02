import { ActionService } from "#lib/domain/actionservice.ts";
import type { CampaignRepository } from "#lib/domain/campaign.ts";
import type { CharacterRepository } from "#lib/domain/character.ts";
import type { LevelRepository } from "#lib/domain/level.ts";

class Application {
  private campaignRepo: CampaignRepository;
  private characterRepo: CharacterRepository;
  private levelRepo: LevelRepository;

  async moveCharacter(campaignId: string, characterId: string, x: number, y: number) {
    const campaign = await this.campaignRepo.byId(campaignId);
    const character = await this.characterRepo.byId(characterId);
    const level = await this.levelRepo.byId(character.currentLevelId);
    ActionService.move(campaign, character, level, x, y);
  }

  portCharacter() {}

  beginTurnOrder() {}

  performAction() {}
}
