import { DiceRoller } from "#lib/diceroller.ts";
import type { AttackAction, MagicAction, MoveAction, Target } from "./action";
import type { Level } from "./level";
import { unwrap } from "@opendungeon/result";

export class ActionSpecification {
  static attackActionHasValidTarget(action: AttackAction, target: Target): boolean {
    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    // can only attack 1 creature at a time
    // todo: validate range and obstructions (will need level)
    return (
      target.type === "creature" &&
      target.targets.length === 1 &&
      targetQuantity?.total === target.targets.length
    );
  }
  static magicActionHasValidTarget(action: MagicAction, target: Target): boolean {
    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    // todo: validate target types, destinations, and spaces
    return (
      (target.type === "creature" && targetQuantity?.total === target.targets.length) ||
      target.type === "space"
    );
  }
  static moveActionHasValidTarget(action: MoveAction, target: Target, level: Level): boolean {
    switch (target.type) {
      case "space": {
        if (!action.instantMovement) {
          return false;
        }

        const hasValidDestination = level.getCell(target.origin.x, target.origin.y) !== undefined;
        return hasValidDestination;
      }
      case "path": {
        if (action.instantMovement) {
          return false;
        }

        const validPath = level.validatePath(target.path);
        return validPath;
      }
      default:
        return false;
    }
  }
}
