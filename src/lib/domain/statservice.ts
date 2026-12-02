import { Character, type Stats } from "#lib/domain/character.ts";

export class StatService {
  static getStat(character: Character, stat: keyof Stats) {
    const applicableEffects = character.effects.filter(
      ({ active, type }) => active && type.type === "stat" && type.stat === stat,
    );

    const currentStat = character.currentStats[stat];
    const effectedStat = applicableEffects.reduce(
      (accumulatedValue, effect) => accumulatedValue + effect.quantity,
      currentStat,
    );
    return effectedStat;
  }
}
