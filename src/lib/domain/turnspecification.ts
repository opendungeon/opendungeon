import type { ActionCost } from "./action";
import type { Character, SpellLevel } from "./character";
import type { Turn, TurnResources } from "./turnorder";

export class TurnSpecification {
  // todo: don't pass the character in, look it up by the id the turn already knows
  static canUseAttackAction(turn: Turn, character: Character): boolean {
    const hasActionsAvailable = this.hasResourceAvailable(turn, character, "actions");
    const hasAttacksAvailable = this.hasResourceAvailable(turn, character, "attacks");

    return hasActionsAvailable && hasAttacksAvailable;
  }

  static canUseMagicAction(
    turn: Turn,
    character: Character,
    cost?: ActionCost,
    spellLevel?: SpellLevel,
  ): boolean {
    const canSpendActionCost = this.canSpendActionCost(turn, character, cost);

    if (spellLevel) {
      const hasLeveledSpellCastAvailable = this.hasResourceAvailable(
        turn,
        character,
        "leveledSpellCasts",
      );

      return canSpendActionCost && hasLeveledSpellCastAvailable;
    }

    return canSpendActionCost;
  }

  static hasResourceAvailable(
    turn: Turn,
    character: Character,
    resource: keyof TurnResources,
  ): boolean {
    return turn.usedResources[resource] < character.currentStats.turnResources[resource];
  }

  static canSpendActionCost(turn: Turn, character: Character, cost?: ActionCost): boolean {
    switch (cost) {
      case "action":
        return this.hasResourceAvailable(turn, character, "actions");
      case "bonusAction":
        return this.hasResourceAvailable(turn, character, "bonusActions");
      case "reaction":
        return this.hasResourceAvailable(turn, character, "reactions");
      case "legendaryAction":
        return this.hasResourceAvailable(turn, character, "legendaryActions");
      default:
        return true;
    }
  }
}
