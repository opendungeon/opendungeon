import { DiceRoller } from "#lib/diceroller.ts";
import type { Action, Target } from "./action";
import type { Character } from "./character";
import type { Level } from "./level";
import { unwrap } from "@opendungeon/result";

export class ActionSpecification {
  static attackActionHasValidTarget(action: Action, target: Target): boolean {
    if (action.type !== "attack") {
      return false;
    }

    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    // can only attack 1 creature at a time
    return (
      target.type !== "creature" ||
      target.targets.length !== 1 ||
      targetQuantity?.total !== target.targets.length
    );
  }
  static magicActionHasValidTarget(action: Action, target: Target): boolean {
    // todo: validate target types and spaces
    return true;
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
