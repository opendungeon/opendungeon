import { Character, type Feature, type Spell, type Stats } from "#lib/domain/character.ts";
import type { Effect } from "#lib/domain/effect.ts";
import { Level, type Cell } from "#lib/domain/level.ts";

export const STATS: Stats = {
  proficiencyBonus: 3,
  hitDieCount: 5,
  maxHitPoints: 30,
  currentHitPoints: 30,
  temporaryHitPoints: 0,
  initiativeModifier: 0,
  armorClass: 10,
  movementSpeed: 30,
  maxAttacks: 1,
  abilityScores: {
    strength: {
      value: 10,
      modifier: 0,
    },
    dexterity: {
      value: 10,
      modifier: 0,
    },
    constitution: {
      value: 10,
      modifier: 0,
    },
    wisdom: {
      value: 10,
      modifier: 0,
    },
    intelligence: {
      value: 10,
      modifier: 0,
    },
    charisma: {
      value: 10,
      modifier: 0,
    },
  },
  spellSlots: {},
  damageTakenMultipliers: {},
};

export const CELLS: Cell[][] = [
  [{ traversable: "yes", obstacles: [], pattern: -1 }],
  [{ traversable: "yes", obstacles: [], pattern: -1 }],
];

export function createCharacter(
  id: string,
  baseStats: Stats,
  currentStats: Stats,
  effects: Effect[] = [],
): Character {
  const inventory = { items: [], gold: 0, silver: 0, copper: 0 };
  const spells: Spell[] = [];
  const features: Feature[] = [];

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
    inventory,
    spells,
    features,
    effects,
  );
}

export function createLevel(id: string, name: string, cells: Cell[][] = []): Level {
  return new Level("id", "name", [], [], [], cells);
}
