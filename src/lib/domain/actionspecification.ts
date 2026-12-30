import { DiceRoller } from "#lib/diceroller.ts";
import { Point } from "#lib/point.ts";
import type { AttackAction, CreatureTarget, MagicAction, MoveAction, Target } from "./action";
import type { Character } from "./character";
import type { Level } from "./level";
import { unwrap } from "@opendungeon/result";

export class ActionSpecification {
  static attackActionHasValidTarget(
    action: AttackAction,
    target: Target,
    character: Character,
  ): boolean {
    if (action.destination.entityTypes.length === 0) {
      return false;
    }

    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    if (target.type !== "creature") {
      return false;
    }
    const targetsOneCreature = target.targets.length === 1;
    const targetingSelf = target.targets[0].id === character.id;
    const targetInRange =
      Point.fromCoord(character.coord).diagonalDistance(target.targets[0].coord) <=
      action.destination.range;
    const targetMatchesAction = targetQuantity?.total === target.targets.length;

    // todo: validate obstructions (will need level)
    return targetsOneCreature && !targetingSelf && targetInRange && targetMatchesAction;
  }
  static magicActionHasValidTarget(
    action: MagicAction,
    target: Target,
    character: Character,
    level: Level,
  ): boolean {
    if (action.destination.entityTypes.length === 0) {
      return false;
    }

    const targetQuantity = action.destination.quantity
      ? unwrap(DiceRoller.fromExpression(action.destination.quantity).evaluate())
      : undefined;

    switch (target.type) {
      case "creature": {
        const targetMatchesAction = targetQuantity?.total === target.targets.length;
        const targetsAreUnique = new Set(target.targets).size === target.targets.length;
        const targetsAreInRange = target.targets.every(
          ({ coord }) =>
            Point.fromCoord(character.coord).diagonalDistance(coord) <= action.destination.range,
        );
        const targetingSelf = target.targets.some(({ id }) => id === character.id);
        const targetingOnlySelf = targetingSelf && target.targets.length === 1;
        const actionCanTargetSelf = action.destination.entityTypes.includes("self");
        const actionCanOnlyTargetSelf =
          actionCanTargetSelf && action.destination.entityTypes.length === 1;

        if (
          (targetingSelf && !actionCanTargetSelf) ||
          (!targetingOnlySelf && actionCanOnlyTargetSelf)
        ) {
          return false;
        }

        // todo: obstructions

        return targetMatchesAction && targetsAreUnique && targetsAreInRange;
      }
      case "space": {
        return level.getCell(target.origin.x, target.origin.y) !== undefined;
      }
      default:
        return false;
    }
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
