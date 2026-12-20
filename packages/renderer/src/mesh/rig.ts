import { FLOAT_BYTE_SIZE, MAT4_FLOAT_SIZE, TRS_SIZE } from "../consts";
import * as GLM from "gl-matrix";

export const PALETTE_BYTE_SIZE = FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE;

export class Rig {
  readonly restPalette: Float32Array<ArrayBuffer>;

  constructor(
    readonly nodeHierarchy: number[],
    readonly parentOrderedNodes: number[],
    readonly nodeTRS: Float32Array<ArrayBuffer>,
    readonly paletteNodes: number[],
    readonly jointCount: number,
    readonly inverseBindMatrices?: Float32Array<ArrayBuffer>,
  ) {
    const globalTransforms = new Float32Array(nodeHierarchy.length * MAT4_FLOAT_SIZE);
    for (let i = 0; i < parentOrderedNodes.length; i++) {
      const node = parentOrderedNodes[i]!;
      const trsOffset = node * TRS_SIZE;
      const trs = nodeTRS.subarray(trsOffset, trsOffset + TRS_SIZE);
      const translation: GLM.vec3 = trs.subarray(0, 3);
      const rotation: GLM.vec4 = trs.subarray(3, 7);
      const scale: GLM.vec3 = trs.subarray(7, 10);

      const parent = nodeHierarchy[node]!;
      const globalOffset = node * MAT4_FLOAT_SIZE;
      const globalTransform: GLM.mat4 = globalTransforms.subarray(
        globalOffset,
        globalOffset + MAT4_FLOAT_SIZE,
      );
      if (parent === -1) {
        GLM.mat4.fromRotationTranslationScale(globalTransform, rotation, translation, scale);
      } else {
        const parentOffset = parent * MAT4_FLOAT_SIZE;
        const localTransform = GLM.mat4.create();
        GLM.mat4.fromRotationTranslationScale(localTransform, rotation, translation, scale);

        const parentTransform: GLM.mat4 = globalTransforms.subarray(
          parentOffset,
          parentOffset + MAT4_FLOAT_SIZE,
        );
        GLM.mat4.mul(globalTransform, parentTransform, localTransform);
      }
    }

    this.restPalette = new Float32Array(MAT4_FLOAT_SIZE * this.paletteSize);
    for (let slot = 0; slot < this.paletteSize; slot++) {
      const node = paletteNodes[slot]!;
      const offset = slot * MAT4_FLOAT_SIZE;
      const palette: GLM.mat4 = this.restPalette.subarray(offset, offset + MAT4_FLOAT_SIZE);
      const transformOffset = node * MAT4_FLOAT_SIZE;
      const global: GLM.mat4 = globalTransforms.subarray(
        transformOffset,
        transformOffset + MAT4_FLOAT_SIZE,
      );
      if (slot < jointCount) {
        const ibm: GLM.mat4 = inverseBindMatrices!.subarray(offset, offset + MAT4_FLOAT_SIZE);
        GLM.mat4.mul(palette, global, ibm);
      } else {
        GLM.mat4.copy(palette, global);
      }
    }
  }

  get paletteSize(): number {
    return this.paletteNodes.length;
  }
}
