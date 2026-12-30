import type { Expression } from "#lib/diceroller.ts";
import type { Coord } from "#lib/point.ts";
import type { Character, SpellLevel } from "./character";
import type { Damage } from "./damage";
import type { Effect } from "./effect";

export type CreatureTarget = {
  type: "creature";
  targets: Character[];
};

export type SpaceTarget = {
  type: "space";
  origin: Coord;
  shape?: Shape;
};

export type PathTarget = {
  type: "path";
  path: {
    x: number;
    y: number;
  }[];
  distance: number;
};

export type Target = CreatureTarget | SpaceTarget | PathTarget;

export type ActionType = "attack" | "dash" | "magic" | "move";

type BaseAction = {
  cost?: ActionCost; // no cost means free action
  spellLevel?: SpellLevel; // every action can be from a spell
  effects?: Effect[];
};

export type AttackAction = BaseAction & {
  type: "attack";
  destination: ActionDestination;
  attackModifier: number;
  damages: Damage[];
  advantage?: boolean;
  guaranteedCrit?: boolean;
  criticalThreshold?: number;
};

export type DashAction = BaseAction & {
  type: "dash";
};

export type MagicAction = BaseAction & {
  type: "magic";
  destination: ActionDestination;
};

export type MoveAction = BaseAction & {
  type: "move";
  instantMovement?: boolean;
};

export type Action = AttackAction | DashAction | MagicAction | MoveAction;

export type ActionCost = "action" | "bonusAction" | "reaction" | "legendaryAction";

export type EntityType = "self" | "creature" | "object";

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

export type CharacterAction = {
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
