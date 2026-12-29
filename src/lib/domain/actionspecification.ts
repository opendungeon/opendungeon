import { DiceRoller } from "#lib/diceroller.ts";
import type { Action, AttackAction, MagicAction, Target } from "./action";
import type { Level } from "./level";
import { unwrap } from "@opendungeon/result";

export class ActionSpecification {
  static attackActionHasValidTarget(action: AttackAction, target: Target): boolean {
    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    // can only attack 1 creature at a time
    return (
      target.type === "creature" &&
      target.targets.length === 1 &&
      targetQuantity?.total === target.targets.length
    );
  }
  static magicActionHasValidTarget(action: MagicAction, target: Target): boolean {
    // todo: validate target types and spaces
    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    return target.type === "creature" && targetQuantity?.total === target.targets.length;
  }
  static moveActionHasValidTarget(action: Action, target: Target, level: Level): boolean {
    if (action.type !== "move") {
      return false;
    }

    switch (target.type) {
      case "space": {
        if (!action.instantMovement) {
          return false;
        }
        const hasValidDestination = level.getCell(target.origin.x, target.origin.y) !== undefined;

        return hasValidDestination;
      }
      case "path": {
        const validPath = !level.checkPathInvalid(target.path);
        return validPath;
      }
      default:
        return false;
    }
  }
}
