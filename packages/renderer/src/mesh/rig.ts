export class Rig {
  constructor(
    readonly nodeCount: number,
    readonly nodeHierarchy: number[],
    readonly nodeTRS: Float32Array<ArrayBuffer>,
    readonly inverseBindMatrices: Float32Array<ArrayBuffer>,
    readonly palettes: Map<number, number>,
  ) {}
}
