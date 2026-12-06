import { Character, type Effect, type Stats } from "#lib/domain/character.ts";

export const STATS: Stats = {
  movement: 12,
  hitDieCount: 5,
  maxHitPoints: 30,
  currentHitPoints: 30,
  temporaryHitPoints: 0,
  initiativeModifier: 10,
  armorClass: 10,
  charisma: 10,
  constitution: 10,
  dexterity: 10,
  intelligence: 10,
  strength: 10,
  wisdom: 10,
  actions: 1,
  bonusActions: 1,
  spellSlot1: 1,
  spellSlot2: 1,
  spellSlot3: 1,
  spellSlot4: 1,
  spellSlot5: 1,
  spellSlot6: 1,
  spellSlot7: 1,
  spellSlot8: 1,
  spellSlot9: 1,
};

export function createCharacter(
  id: string,
  baseStats: Stats,
  currentStats: Stats,
  effects: Effect[] = [],
): Character {
  return new Character(
    id,
    "name",
    "playerId",
    5,
    "d8",
    "levelId",
    { x: 0, y: 0 },
    baseStats,
    currentStats,
    effects,
  );
}
