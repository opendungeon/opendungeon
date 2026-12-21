import { DiceRoller, type Expression } from "#lib/diceroller.ts";
import type { Coord } from "#lib/point.ts";
import { error, ok, unwrap, type Result } from "@opendungeon/result";

type Ability = "strength" | "dexterity" | "constitution" | "wisdom" | "intelligence" | "charisma";

type AbilityScore = {
  value: number;
  modifier: number;
};

type SpellSlot = {
  slotMaximum: number;
  currentSlots: number;
};

export type Stats = {
  proficiencyBonus: number;
  hitDieCount: number;
  maxHitPoints: number;
  currentHitPoints: number;
  temporaryHitPoints: number;
  initiativeModifier: number;
  armorClass: number;
  movementSpeed: number;
  maxAttacks: number;
  abilityScores: Record<Ability, AbilityScore>;
  spellSlots: Record<number, SpellSlot>;
  damageTakenMultipliers: Record<string, number>;
};

export type InventoryItem = {
  id: string;
  name: string;
  actions: CharacterAction[];
  passives: Effect[];
};

export type Inventory = {
  items: InventoryItem[];
  gold: number;
  silver: number;
  copper: number;
};

export type Spell = {
  id: string;
  name: string;
  level: number;
  school: string;
  actions: CharacterAction[];
};

export type Feature = {
  id: string;
  name: string;
  actions: CharacterAction[];
  effects: Effect[];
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

type Damage = {
  type: DamageType;
  quantity: Expression;
  ignoresResistance?: boolean;
};

type ActionCost = "action" | "bonusAction";

type EntityType = "self" | "creature" | "object";

type Shape =
  | {
      type: "line";
      width: number;
      height: number;
    }
  | {
      type: "circle";
      radius: number;
    }
  | {
      type: "square";
      width: number;
    }
  | {
      type: "cone";
      length: number;
    };

type ActionDestination = {
  quantity?: Expression;
  entityTypes: EntityType[];
  range: number;
  shape?: Shape;
  relation?: "ally" | "enemy";
};

type CharacterAction = {
  name: string;
  cost?: ActionCost;
  destination: ActionDestination;
  effects: Effect[];
} & (
  | {
      type: "attack";
      damages: Damage[];
    }
  | {
      type: "spellProxy";
      spell: string;
      spellLevel: number;
    }
  | {
      type: "other";
    }
);

export type CreatureTarget = {
  type: "creature";
  targetIds: string[];
};

export type SpaceTarget = {
  type: "space";
  origin: Coord;
  shape?: Shape;
};

export type Target = CreatureTarget | SpaceTarget;

type ActionType = "attack" | "dash" | "magic" | "move";

export type Action = {
  cost?: ActionCost;
  effects?: Effect[];
} & (
  | {
      type: "attack";
      destination: ActionDestination;
      attackModifier: number;
      damages: Damage[];
    }
  | {
      type: "dash";
    }
  | {
      type: "magic";
      destination: ActionDestination;
      spellLevel?: number;
    }
  | {
      type: "move";
    }
);

type RollType = "abilityCheck" | "savingThrow" | "attackRoll" | "damageRoll";

type Trigger = {
  onTrigger: "activate" | "deactivate" | "remove";
} & (
  | {
      type: "turn";
      timing: "start" | "end";
      roundOffset: number;
    }
  | {
      type: "roll";
      rollTypes: RollType[];
      result: "success" | "failure";
    }
  | {
      type: "action";
      actionType: ActionType;
      affectsTarget?: boolean;
    }
  | {
      type: "move";
      threshold: number;
    }
);

type Duration =
  | {
      type: "time";
      quantity: Expression;
      unit: "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
    }
  | {
      type: "rest";
      restType: "short" | "long";
    }
  | {
      type: "active";
      alwaysActive?: boolean;
    };

type BaseEffect = {
  name: string;
  isActive: boolean;
  triggers: Trigger[];
  duration?: Duration;
  activeAt?: Date;
};

type DamageEffect = BaseEffect & {
  type: "damage";
  damages: Damage[];
};

type HealEffect = BaseEffect & {
  type: "heal";
  quantity: Expression;
};

type RollEffect = BaseEffect & {
  type: "roll";
  rollTypes: RollType[];
  quantity: Expression;
  operation: "add" | "subtract" | "replace";
  rollMethod?: "advantage" | "disadvantage";
};

type SaveDamage = BaseEffect & {
  damages: Damage[];
  onSuccessRatio: number;
};

type SaveEffect = BaseEffect & {
  type: "save";
  ability: Ability;
  successEffects: Effect[];
  failureEffects: Effect[];
  saveDamage?: SaveDamage;
  endOnSuccess?: boolean;
};

type StatEffect = BaseEffect & {
  type: "stat";
  stat: string[];
  quantity: Expression;
  operation: "add" | "subtract" | "replace";
};

export type Effect = DamageEffect | HealEffect | RollEffect | SaveEffect | StatEffect;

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
  private _inventory: Inventory;
  private _spells: Spell[];
  private _features: Feature[];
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
    inventory: Inventory,
    spells: Spell[],
    features: Feature[],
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
    this._inventory = inventory;
    this._spells = spells;
    this._features = features;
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

  get inventory(): Inventory {
    return this._inventory;
  }

  get spells(): Spell[] {
    return this._spells;
  }

  get features(): Feature[] {
    return this._features;
  }

  get effects(): Effect[] {
    return this._effects;
  }

  private unwrapStat(stat: (string | number)[], base: boolean): Result<number, string> {
    let current: number | any;
    try {
      current = base
        ? this._baseStats[stat[0] as keyof Stats]
        : this._currentStats[stat[0] as keyof Stats];
    } catch {
      return error("Stat not found.");
    }

    if (stat.length === 1 && typeof current === "number") {
      return ok(current);
    }

    for (let i = 1; i < stat.length; i++) {
      const inner = current[stat[i]];
      if (i + 1 < stat.length) {
        current = inner;
        continue;
      } else if (typeof inner === "number") {
        return ok(inner);
      }

      return error("Invalid stat.");
    }

    return error("Stat not found.");
  }

  getStat(stat: (string | number)[]): Result<number, string> {
    const applicableEffects = this._effects.filter(
      (effect) =>
        effect.isActive &&
        effect.type === "stat" &&
        effect.stat.every((val, index) => val === stat[index]),
    );

    let result = this.unwrapStat(stat, false);
    if (!result.ok) {
      return error(result.error);
    }
    const currentStat = applicableEffects.reduce((accumulatedValue, effect) => {
      const effectTotal = unwrap(
        DiceRoller.fromExpression((effect as StatEffect).quantity).evaluate(),
      ).total;
      switch ((effect as StatEffect).operation) {
        case "add":
          return accumulatedValue + effectTotal;
        case "subtract":
          return accumulatedValue - effectTotal;
        case "replace":
        default:
          return effectTotal;
      }
    }, result.value);

    return ok(Math.max(0, currentStat));
  }

  getItem(id: string): Result<InventoryItem, string> {
    const item = this._inventory.items.find((i) => i.id === id);
    if (!item) {
      return error("Item not found.");
    }

    return ok(item);
  }

  addItem(item: InventoryItem) {
    this._inventory.items.push(item);
  }

  getSpell(id: string): Result<Spell, string> {
    const spell = this._spells.find((s) => s.id === id);
    if (!spell) {
      return error("Spell not found.");
    }

    return ok(spell);
  }

  addSpell(spell: Spell) {
    this._spells.push(spell);
  }

  getFeature(id: string): Result<Feature, string> {
    const feature = this._features.find((f) => f.id === id);
    if (!feature) {
      return error("Feature not found.");
    }

    return ok(feature);
  }

  addFeature(feature: Feature) {
    this._features.push(feature);
  }
}

export interface CharacterRepository {
  byId(characterId: string): Promise<Character>;
}
