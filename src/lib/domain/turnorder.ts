import type { Character } from "#lib/domain/character.ts";

export type Turn = {
  characterId: string;
  initiative: number;
  usedResources: {
    movement: number;
    actions: number;
    bonusActions: number;
    reactions: number;
    legendaryActions: number;
  };
};

export class TurnOrder {
  private activeTurnIndex: number;
  private _turns: Turn[];

  constructor() {
    this.activeTurnIndex = 0;
    this._turns = [];
  }

  get turns(): Turn[] {
    return this._turns;
  }

  get activeTurn(): Turn | null {
    return this._turns.at(this.activeTurnIndex) ?? null;
  }

  advance() {
    this.activeTurnIndex++;

    if (this.activeTurnIndex >= this._turns.length) {
      this.activeTurnIndex = 0;
    }
  }

  addCharacters(characters: Character[]) {
    const activeTurnCharacterId = this._turns.at(this.activeTurnIndex)?.characterId ?? null;

    const newTurns = characters.map((character) => {
      const modifier = character.getStat("initiativeModifier");
      const initiative = Math.ceil(Math.random() * 20) + modifier;

      return {
        characterId: character.id,
        usedResources: {
          movement: 0,
          actions: 0,
          bonusActions: 0,
          reactions: 0,
          legendaryActions: 0,
        },
        initiative,
      };
    });

    this._turns = this._turns.concat(newTurns).sort((a, b) => b.initiative - a.initiative);
    this.activeTurnIndex = !activeTurnCharacterId
      ? 0
      : this._turns.findIndex(({ characterId }) => characterId === activeTurnCharacterId);
  }

  removeCharacters(characterIds: string[]) {
    const passedCharacters = Object.fromEntries(
      this._turns
        .filter((_, i) => i < this.activeTurnIndex)
        .map(({ characterId }) => [characterId, true]),
    );

    this._turns = this._turns.filter(({ characterId }) => !characterIds.includes(characterId));
    this.activeTurnIndex =
      this._turns.length < 1
        ? 0
        : this._turns.findIndex(({ characterId }) => !passedCharacters[characterId]);
  }
}
