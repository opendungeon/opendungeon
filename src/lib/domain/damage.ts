import type { Expression } from "#lib/diceroller.ts";

export type DamageType =
  | "acid"
  | "bludgeoning"
  | "cold"
  | "fire"
  | "force"
  | "lightning"
  | "necrotic"
  | "piercing"
  | "poison"
  | "psychic"
  | "radiant"
  | "slashing"
  | "thunder";

export type Damage = {
  type: DamageType;
  quantity: Expression;
  ignoresResistance?: boolean;
};
