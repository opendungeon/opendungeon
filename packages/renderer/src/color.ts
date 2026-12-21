export class Color {
  private _rgba: Float32Array<ArrayBuffer>;

  constructor(r: number, g: number, b: number, a: number = 1) {
    this._rgba = new Float32Array([r, g, b, a]);
  }

  get rgba(): Float32Array {
    return this._rgba;
  }

  get red(): number {
    return this._rgba[0]!;
  }

  get green(): number {
    return this._rgba[1]!;
  }

  get blue(): number {
    return this._rgba[2]!;
  }

  get alpha(): number {
    return this._rgba[3]!;
  }
}
