import type { Expression } from "#lib/diceroller.ts";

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

export type Damage = {
  type: DamageType;
  quantity: Expression;
  ignoresResistance?: boolean;
};
