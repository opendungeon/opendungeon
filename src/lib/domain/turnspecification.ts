import type { ActionCost } from "./action";
import type { Character, SpellLevel } from "./character";
import type { Turn, TurnResources } from "./turnorder";

export class TurnSpecification {
  static canUseAttackAction(
    turn: Turn,
    character: Character,
    cost: ActionCost | undefined,
  ): boolean {
    // an AttackAction requires an attack resource if it costs an action
    if (cost === "action") {
      const hasActionsAvailable = this.hasResourceAvailable(turn, character, "actions");
      const hasAttacksAvailable = this.hasResourceAvailable(turn, character, "attacks");
      const hasAttackedBefore = turn.usedResources.attacks > 0;
      // if you have multiple actions, the second action will only allow 1 attack
      // todo: figure out how to allow all attacks on each action
      return (
        hasActionsAvailable || (!hasActionsAvailable && hasAttacksAvailable && hasAttackedBefore)
      );
    } else {
      return this.canSpendActionCost(turn, character, cost);
    }
  }

  static canUseMagicAction(
    turn: Turn,
    character: Character,
    cost: ActionCost | undefined,
    spellLevel: SpellLevel | undefined,
  ): boolean {
    const canSpendActionCost = this.canSpendActionCost(turn, character, cost);

    if (spellLevel !== undefined && spellLevel > 0) {
      const hasLeveledSpellCastAvailable = this.hasResourceAvailable(
        turn,
        character,
        "leveledSpellCasts",
      );
      const hasSpellSlotAvailable = character.currentStats.spellSlots[spellLevel].currentSlots > 0;

      return canSpendActionCost && hasLeveledSpellCastAvailable && hasSpellSlotAvailable;
    }

    return canSpendActionCost;
  }

  static canSpendActionCost(
    turn: Turn,
    character: Character,
    cost: ActionCost | undefined,
  ): boolean {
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

  private static hasResourceAvailable(
    turn: Turn,
    character: Character,
    resource: keyof TurnResources,
  ): boolean {
    return turn.usedResources[resource] < character.currentStats.turnResources[resource];
  }
}
