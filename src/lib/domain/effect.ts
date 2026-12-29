import type { Expression } from "#lib/diceroller.ts";
import type { ActionType } from "./action";
import type { Ability } from "./character";
import type { Damage } from "./damage";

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

export type DamageEffect = BaseEffect & {
  type: "damage";
  damages: Damage[];
};

export type HealEffect = BaseEffect & {
  type: "heal";
  quantity: Expression;
};

export type RollEffect = BaseEffect & {
  type: "roll";
  rollTypes: RollType[];
  quantity: Expression;
  operation: "add" | "subtract" | "replace";
  rollMethod?: "advantage" | "disadvantage";
};

export type SaveDamage = BaseEffect & {
  damages: Damage[];
  onSuccessRatio: number;
};

export type SaveEffect = BaseEffect & {
  type: "save";
  ability: Ability;
  successEffects: Effect[];
  failureEffects: Effect[];
  saveDamage?: SaveDamage;
  endOnSuccess?: boolean;
};

export type StatEffect = BaseEffect & {
  type: "stat";
  stat: string[]; // todo: figure out deep stats
  quantity: Expression;
  operation: "add" | "subtract" | "replace";
};

export type Effect = DamageEffect | HealEffect | RollEffect | SaveEffect | StatEffect;
