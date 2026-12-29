import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import type { Action, AttackAction, MagicAction, MoveAction, Target } from "./action";
import type { Turn } from "./turnorder";
import { error, ok, type Result } from "@opendungeon/result";

export class ActionService {
  static performAction(
    campaign: Campaign,
    level: Level,
    character: Character,
    action: Action,
    target?: Target,
  ): Result<void, string> {
    const { allowed, turn } = ActionStrategy.validateAction(
      campaign,
      level,
      character,
      action,
      target,
    );
    if (!allowed) {
      return error("Cannot perform action.");
    }

    // perform the action, apply effects, etc.
    switch (action.type) {
      case "move": {
        if (target!.type === "path") {
          character.coord = target!.path.at(-1)!;
        } else if (target!.type === "space") {
          character.coord = target!.origin;
        }

        break;
      }
      case "attack": {
        // attack the target and apply damage and effects

        break;
      }
      case "magic": {
        // todo: apply effects

        break;
      }
      case "dash": {
        if (turn) {
          character.currentStats.turnResources.movement += character.currentStats.walkingSpeed;
        }
        break;
      }
      default: {
        break;
      }
    }

    this.consumeActionResources(action, character, target, turn);

    return ok(undefined);
  }

  private static consumeActionResources(
    action: Action,
    character: Character,
    target?: Target,
    turn?: Turn,
  ) {
    switch (action.type) {
      case "attack": {
        if (turn) {
          this.consumeAttackActionResources(action, turn);
        }
        break;
      }
      case "magic": {
        this.consumeMagicActionResources(action, character, turn);
        break;
      }
      case "move": {
        if (turn) {
          this.consumeMoveActionResources(action, target!, turn);
        }
        break;
      }
      case "dash": {
        if (turn) {
          this.consumeTurnActionResources(action, turn);
        }
        break;
      }
    }
  }

  private static consumeAttackActionResources(action: AttackAction, turn: Turn) {
    switch (action.cost) {
      case "action": {
        if (turn.usedResources.attacks === 0) {
          turn.usedResources.actions += 1;
        }
        turn.usedResources.attacks += 1;

        break;
      }
      case "bonusAction": {
        turn.usedResources.bonusActions += 1;
        break;
      }
      case "reaction": {
        turn.usedResources.reactions += 1;
        break;
      }
      case "legendaryAction": {
        turn.usedResources.legendaryActions += 1;
        break;
      }
    }
  }

  private static consumeMagicActionResources(
    action: MagicAction,
    character: Character,
    turn?: Turn,
  ) {
    if (turn) {
      this.consumeTurnActionResources(action, turn);
    }

    if (action.spellLevel) {
      if (turn) {
        turn.usedResources.leveledSpellCasts += 1;
      }
      character.currentStats.spellSlots[action.spellLevel].currentSlots -= 1;
    }
  }

  private static consumeMoveActionResources(action: MoveAction, target: Target, turn: Turn) {
    if (action.instantMovement) {
      return;
    }
    // todo: deal with different movement types
    if (target.type === "path") {
      turn.usedResources.movement += target.distance;
    }
  }

  private static consumeTurnActionResources(action: Action, turn: Turn) {
    switch (action.cost) {
      case "action": {
        turn.usedResources.actions += 1;
        break;
      }
      case "bonusAction": {
        turn.usedResources.bonusActions += 1;
        break;
      }
      case "reaction": {
        turn.usedResources.reactions += 1;
        break;
      }
      case "legendaryAction": {
        turn.usedResources.legendaryActions += 1;
        break;
      }
    }
  }
}
