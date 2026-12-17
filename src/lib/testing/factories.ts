import {
  Character,
  type Effect,
  type Feature,
  type Skill,
  type Spell,
  type Stats,
} from "#lib/domain/character.ts";

export const STATS: Stats = {
  proficiencyBonus: 3,
  hitDieCount: 5,
  maxHitPoints: 30,
  currentHitPoints: 30,
  temporaryHitPoints: 0,
  initiativeModifier: 10,
  armorClass: 10,
  movementSpeed: 30,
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
  spellSlots: {
    1: {
      slotMaximum: 1,
      currentSlots: 1,
    },
  },
  damageTakenMultipliers: {},
};

export function createCharacter(
  id: string,
  baseStats: Stats,
  currentStats: Stats,
  effects: Effect[] = [],
): Character {
  const inventory = { items: [], gold: 0, silver: 0, copper: 0 };
  const skills: Skill[] = [];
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
    skills,
    spells,
    features,
    effects,
  );
}
