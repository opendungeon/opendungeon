import { DiceRoller } from "#lib/diceroller.ts";
import { Character, type StatEffect, type Stats } from "#lib/domain/character.ts";
import type { Turn } from "./campaign";
import { unwrap } from "@opendungeon/result";

export class StatService {
  static getStat(character: Character, stat: keyof Stats, turn?: Turn) {
    const applicableEffects = character.effects.filter(
      ({ wasTriggered, type }) => wasTriggered && type.type === "stat" && type.stat === stat,
    );

    const currentStat = character.currentStats[stat];
    const effectedStat = applicableEffects.reduce(
      (accumulatedValue, effect) =>
        accumulatedValue +
        unwrap(DiceRoller.fromExpression((effect.type as StatEffect).quantity).evaluate()).total,
      currentStat,
    );
    if (!turn || !Object.keys(turn.usedResources).includes(stat)) {
      return effectedStat;
    }

    return Math.max(0, effectedStat - turn.usedResources[stat as keyof Turn["usedResources"]]);
  }
}
