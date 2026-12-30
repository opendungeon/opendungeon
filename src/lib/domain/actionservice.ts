import { DiceRoller, ExpressionType } from "#lib/diceroller.ts";
import { ActionStrategy } from "#lib/domain/actionstrategy.ts";
import type { Campaign } from "#lib/domain/campaign.ts";
import { Character } from "#lib/domain/character.ts";
import { Level } from "#lib/domain/level.ts";
import type {
  Action,
  AttackAction,
  CreatureTarget,
  MagicAction,
  MoveAction,
  Target,
} from "./action";
import type { Turn } from "./turnorder";
import { error, ok, unwrap, type Result } from "@opendungeon/result";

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
        this.performAttack(action, (target as CreatureTarget).targets[0]);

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
          this.consumeAttackActionResources(action, character, turn);
        }
        break;
      }
      case "magic": {
        this.consumeMagicActionResources(action, character, turn);
        break;
      }
      case "move": {
        if (turn) {
          this.consumeMoveActionResources(action, target!, character, turn);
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

  private static consumeAttackActionResources(
    action: AttackAction,
    character: Character,
    turn: Turn,
  ) {
    const isSpellAttack = action.spellLevel !== undefined;
    if (action.cost === "action") {
      if (isSpellAttack) {
        turn.usedResources.actions += 1;
      } else {
        if (turn.usedResources.attacks === 0) {
          turn.usedResources.actions += 1;
        }
        turn.usedResources.attacks += 1;
      }
    } else {
      this.consumeTurnActionResources(action, turn);
    }

    if (isSpellAttack && action.spellLevel! > 0) {
      if (turn) {
        turn.usedResources.leveledSpellCasts += 1;
      }
      character.currentStats.spellSlots[action.spellLevel!].currentSlots -= 1;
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

    if (action.spellLevel !== undefined && action.spellLevel > 0) {
      if (turn) {
        turn.usedResources.leveledSpellCasts += 1;
      }
      character.currentStats.spellSlots[action.spellLevel].currentSlots -= 1;
    }
  }

  private static consumeMoveActionResources(
    action: MoveAction,
    target: Target,
    character: Character,
    turn: Turn,
  ) {
    // todo: deal with different movement types
    if (target.type === "path" && !action.instantMovement) {
      turn.usedResources.movement += target.distance;
    }

    if (action.spellLevel !== undefined && action.spellLevel > 0) {
      if (turn) {
        turn.usedResources.leveledSpellCasts += 1;
      }
      character.currentStats.spellSlots[action.spellLevel].currentSlots -= 1;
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

  static performAttack(action: AttackAction, target: Character) {
    const modifier = action.attackModifier;
    const attackResult = unwrap(
      unwrap(
        DiceRoller.parse(
          `${action.advantage ? "adv(1d20)" : "1d20"} ${modifier >= 0 ? "+" : "-"} ${Math.abs(modifier)}`,
        ),
      ).evaluate(),
    );

    const criticalThreshold = action.criticalThreshold ?? 20;
    const isCriticalHit =
      action.guaranteedCrit ||
      (action.advantage
        ? attackResult.rolls.slice(0, 2).some((roll) => roll >= criticalThreshold)
        : attackResult.rolls[0] >= criticalThreshold);

    const armorClass = target.currentStats.armorClass;
    if (attackResult.total >= armorClass || isCriticalHit) {
      (action as AttackAction).damages.forEach(({ type, quantity }) => {
        // calculate damage
        const isCriticalDamage = quantity.type === ExpressionType.Dice && isCriticalHit;
        const damageRoll = isCriticalDamage
          ? {
              ...quantity,
              count: quantity.count * 2,
            }
          : quantity;
        const damage = unwrap(DiceRoller.fromExpression(damageRoll).evaluate());

        // get damage taken multiplier
        const damageMultiplier = target.currentStats.damageTakenMultipliers[type];

        // apply damage to hit points
        const resultingHitpoints = Math.max(
          0,
          target.currentStats["currentHitPoints"] - Math.floor(damage.total * damageMultiplier),
        );
        target.currentStats["currentHitPoints"] = resultingHitpoints;

        // todo: trigger effects, apply effects, etc
      });
    }
  }
}
