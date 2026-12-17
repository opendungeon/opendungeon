import { DiceRoller, type Expression } from "#lib/diceroller.ts";
import type { Turn } from "#lib/domain/turnorder.ts";
import type { Coord } from "#lib/point.ts";
import { unwrap } from "@opendungeon/result";

type Skill = {
  name: string;
  proficiency: "none" | "proficiency" | "expertise";
  modifier: number;
};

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
  hitDieCount: number;
  maxHitPoints: number;
  currentHitPoints: number;
  temporaryHitPoints: number;
  initiativeModifier: number;
  armorClass: number;
  movementSpeed: number;
  skills: Record<string, Skill>;
  abilityScores: Record<Ability, AbilityScore>;
  spellSlots: SpellSlot[];
  damageTakenMultipliers: Record<string, number>;
};

type InventoryItem = {
  name: string;
  types: string[];
  actions: CharacterAction[];
  passives: Effect[];
};

export type Inventory = {
  items: InventoryItem[];
  gold: number;
  silver: number;
  copper: number;
};

type Spell = {
  name: string;
  level: number;
  school: string;
  actions: CharacterAction[];
};

type Feature = {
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
  ignoresResistance: boolean;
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
  cost: ActionCost;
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

type Target =
  | {
      type: "creature";
      targetIds: string[];
    }
  | {
      type: "space";
      origin: Coord;
      shape?: Shape;
    };

type ActionType = "attack" | "dash" | "magic";

type Action = {
  cost: ActionCost;
  destination: ActionDestination;
  effects: Effect[];
} & (
  | {
      type: "attack";
      attackModifier: number;
      damages: Damage[];
      range: number;
    }
  | {
      type: "dash";
    }
  | {
      type: "magic";
      slotLevel?: number;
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

type SaveDamage = {
  damages: Damage[];
  onSuccessRatio: number;
};

type Effect = {
  isActive: boolean;
  triggers: Trigger[];
  duration?: Duration;
  activeAt?: Date;
} & (
  | {
      type: "damage";
      damages: Damage[];
    }
  | {
      type: "heal";
      quantity: Expression;
    }
  | {
      type: "roll";
      rollTypes: RollType[];
      quantity: Expression;
      operation: "add" | "subtract";
      rollMethod?: "advantage" | "disadvantage";
    }
  | {
      type: "save";
      ability: Ability;
      successEffects: Effect[];
      failureEffects: Effect[];
      saveDamage?: SaveDamage;
      endOnSuccess?: boolean;
    }
  | {
      type: "stat";
      stat: string;
      quantity: Expression;
      operation: "add" | "subtract";
    }
);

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

  useItem(item: InventoryItem, action: string, target: Target) {
    // build an Action
    // call performAction
  }

  castSpell(spell: Spell, action: string, target: Target) {
    // same as above
  }

  useFeature(feature: Feature, action: string, target: Target) {
    // same as above
  }
}

export interface CharacterRepository {
  byId(characterId: string): Promise<Character>;
}
