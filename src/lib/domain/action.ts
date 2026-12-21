import type { Expression } from "#lib/diceroller.ts";
import type { Coord } from "#lib/point.ts";
import type { Damage } from "./damage";
import type { Effect } from "./effect";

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

export type ActionType = "attack" | "dash" | "magic" | "move";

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
