import { DiceRoller, type Expression } from "#lib/diceroller.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Coord } from "#lib/point.ts";
import { unwrap } from "@opendungeon/result";

export type Stats = {
  movement: number;
  hitDieCount: number;
  maxHitPoints: number;
  currentHitPoints: number;
  temporaryHitPoints: number;
  initiativeModifier: number;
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

type ItemAction = {};

type ItemPassive = {};

type InventoryItem = {
  name: string;
  types: string[];
  actions: ItemAction[];
  passives: ItemPassive[];
};

export type Inventory = {
  items: InventoryItem[];
  gold: number;
  silver: number;
  copper: number;
};

type DamageType =
  | "bludgeoning"
  | "piercing"
  | "slashing"
  | "fire"
  | "cold"
  | "lightning"
  | "thunder"
  | "acid"
  | "poison"
  | "psychic"
  | "force"
  | "necrotic"
  | "radiant";

type ActionCost = {
  stat: keyof Stats;
  quantity: number;
};

export type Action =
  | {
      type: "attack";
      cost: ActionCost;
      attackRoll: Expression;
      damageRoll: Expression;
      damageType: DamageType;
      effects: Effect[];
    }
  | {
      type: "move";
      cost: ActionCost;
    }
  | {
      type: "dash";
      cost: ActionCost;
    }
  | {
      type: "utilize";
      cost: ActionCost;
    }
  | {
      type: "magic";
      cost: ActionCost;
    };

type EffectRollModifier =
  | {
      type: "advantage";
    }
  | {
      type: "disadvantage";
    }
  | {
      type: "static";
      quantity: Expression;
    };

export type StatEffect = {
  type: "stat";
  stat: keyof Stats;
  quantity: Expression;
};

type RollEffect = {
  type: "roll";
  rollType: "abilityCheck" | "attackRoll" | "savingThrow";
  modifier: EffectRollModifier;
};

type DamageEffect = {
  type: "damage";
  damageType: DamageType;
  quantity: Expression;
};

type HealEffect = {
  type: "heal";
  quantity: Expression;
};

type EffectType = StatEffect | RollEffect | DamageEffect | HealEffect;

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
      action: Action["type"];
    }
  | {
      type: "effect"; // todo: protect against recursion/loops
      name: string;
    }
  | {
      type: "statChange";
      stat: keyof Stats;
      direction: "above" | "below";
      threshold: number;
    };

export type Effect = {
  name: string;
  type: EffectType;
  triggers: EffectTrigger[];
  wasTriggered: boolean;
  visibility: "none" | "private" | "public";
  duration: number;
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

  getStat(stat: keyof Stats, turn?: Turn): number {
    const applicableEffects = this._effects.filter(
      ({ wasTriggered, type }) => wasTriggered && type.type === "stat" && type.stat === stat,
    );

    const currentStat = this._currentStats[stat];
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

export interface CharacterRepository {
  byId(characterId: string): Promise<Character>;
}
