import type { Coord } from "#lib/point.ts";

export type Stats = {
  movement: number;
  hitDieCount: number;
  maxHitPoints: number;
  currentHitPoints: number;
  temporaryHitPoints: number;
  initiative: number;
  armorClass: number;
  charisma: number;
  constitution: number;
  dexterity: number;
  intelligence: number;
  strength: number;
  wisdom: number;
  actions: number;
  bonusActions: number;
  spellSlot1: number;
  spellSlot2: number;
  spellSlot3: number;
  spellSlot4: number;
  spellSlot5: number;
  spellSlot6: number;
  spellSlot7: number;
  spellSlot8: number;
  spellSlot9: number;
};

export type Action = {
  type: "attack" | "move";
  consume: keyof Stats;
  quantity: number;
};

type EffectType =
  | {
      type: "stat";
      stat: keyof Stats;
    }
  | { type: "turn" }
  | { type: "action" }
  | { type: "roll" };

type EffectTrigger =
  | {
      type: "immediate";
    }
  | {
      type: "turn";
      time: "start" | "end";
    }
  | {
      type: "act";
      action: Action;
    }
  | {
      type: "effect";
      name: string;
    }
  | {
      type: "statChange";
      direction: "above" | "below";
      threshold: number;
    }
  | {
      type: "save";
      success: boolean;
    }
  | {
      type: "equip";
    };

type Effect = {
  name: string;
  type: EffectType;
  trigger: EffectTrigger;
  active: boolean;
  quantity: number; // TODO: make this an expression because it can be dice (such as guidance)
  visibility: "none" | "private" | "public";
  persistence: "instant" | "persistent";
};

type HitDie = "d6" | "d8" | "d10" | "d12";

export class Character {
  readonly id: string;
  readonly name: string;
  readonly playerId: string;

  coord: Coord;

  private _characterLevel: number;
  private _hitDie: HitDie;
  private _currentLevelId: string;
  private _baseStats: Stats;
  private _currentStats: Stats;
  private _effects: Effect[];

  constructor(
    id: string,
    name: string,
    playerId: string,
    characterLevel: number,
    hitDie: HitDie,
    currentLevelId: string,
    coord: Coord,
    baseStats: Stats,
    currentStats: Stats,
    effects: Effect[],
  ) {
    this.id = id;
    this.name = name;
    this.playerId = playerId;
    this._characterLevel = characterLevel;
    this._hitDie = hitDie;
    this._currentLevelId = currentLevelId;
    this.coord = coord;
    this._baseStats = baseStats;
    this._currentStats = currentStats;
    this._effects = effects;
  }

  get characterLevel(): number {
    return this._characterLevel;
  }

  get hitDie(): "d6" | "d8" | "d10" | "d12" {
    return this._hitDie;
  }

  get currentLevelId(): string {
    return this._currentLevelId;
  }

  get baseStats(): Stats {
    return this._baseStats;
  }

  get currentStats(): Stats {
    return this._currentStats;
  }

  get effects(): Effect[] {
    return this._effects;
  }
}

export interface CharacterRepository {
  byId(characterId: string): Promise<Character>;
}
