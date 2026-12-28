import {
  FLOAT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  TRS_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../consts";
import type { Animation } from "../loader/gltf/types";
import { sizeOfType } from "../loader/gltf/utils";
import { clamp } from "../model/utils";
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
    readonly animations: Record<string, Animation>,
    readonly inverseBindMatrices?: Float32Array<ArrayBuffer>,
  ) {
    this.restPalette = new Float32Array(MAT4_FLOAT_SIZE * this.paletteSize);
    this.calculatePalette(this.restPalette, nodeTRS);
  }

  get paletteSize(): number {
    return this.paletteNodes.length;
  }

  calculatePalette(palette: Float32Array<ArrayBuffer>, nodeTRS: Float32Array<ArrayBuffer>) {
    const globalTransforms = new Float32Array(this.nodeHierarchy.length * MAT4_FLOAT_SIZE);
    for (let i = 0; i < this.parentOrderedNodes.length; i++) {
      const node = this.parentOrderedNodes[i]!;
      const trsOffset = node * TRS_SIZE;
      const trs = nodeTRS.subarray(trsOffset, trsOffset + TRS_SIZE);
      const translation: GLM.vec3 = trs.subarray(0, 3);
      const rotation: GLM.vec4 = trs.subarray(3, 7);
      const scale: GLM.vec3 = trs.subarray(7, 10);

      const parent = this.nodeHierarchy[node]!;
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

    for (let slot = 0; slot < this.paletteSize; slot++) {
      const node = this.paletteNodes[slot]!;
      const offset = slot * MAT4_FLOAT_SIZE;
      const paletteMatrix: GLM.mat4 = palette.subarray(offset, offset + MAT4_FLOAT_SIZE);
      const transformOffset = node * MAT4_FLOAT_SIZE;
      const global: GLM.mat4 = globalTransforms.subarray(
        transformOffset,
        transformOffset + MAT4_FLOAT_SIZE,
      );
      if (slot < this.jointCount) {
        const ibm: GLM.mat4 =
          this.inverseBindMatrices?.subarray(offset, offset + MAT4_FLOAT_SIZE) ?? GLM.mat4.create();
        GLM.mat4.mul(paletteMatrix, global, ibm);
      } else {
        GLM.mat4.copy(paletteMatrix, global);
      }
    }
  }

  pose(palette: Float32Array<ArrayBuffer>, animation: string, t: number = 0) {
    const anim = this.animations[animation];
    if (anim === undefined) {
      throw new Error(`Unknown animation "${animation}".`);
    }

    const poseTRS = this.nodeTRS.slice();
    for (const { path, times, values, interpolation, ...channel } of anim.channels) {
      const elementSize = sizeOfType(values.type);

      // find the two bordering input indices
      const a = times.buffer.findLastIndex((keyFrameTime) => keyFrameTime <= t);
      const b = times.buffer.findIndex((keyFrameTime) => keyFrameTime > t);
      if (a < 0 && b < 0) {
        throw new Error("Missing a and b frame.");
      }

      const localTime =
        b < 0
          ? 1
          : a < 0
            ? 0
            : clamp((t - times.buffer.at(a)!) / (times.buffer.at(b)! - times.buffer.at(a)!), 0, 1);

      const aFrame =
        a < 0
          ? values.buffer.subarray(0, elementSize)
          : values.buffer.subarray(elementSize * a, elementSize * (a + 1));
      const bFrame =
        b < 0
          ? values.buffer.subarray(values.buffer.length - elementSize, values.buffer.length)
          : values.buffer.subarray(elementSize * b, elementSize * (b + 1));

      const offset = channel.node * TRS_SIZE;
      const trs = poseTRS.subarray(offset, offset + TRS_SIZE);
      switch (path) {
        case "translation": {
          const frame =
            interpolation === "STEP"
              ? aFrame
              : GLM.vec3.lerp(GLM.vec3.create(), aFrame, bFrame, localTime);
          trs.set(frame);
          break;
        }
        case "rotation": {
          const frame =
            interpolation === "STEP"
              ? aFrame
              : GLM.quat.slerp(GLM.quat.create(), aFrame, bFrame, localTime);
          trs.set(frame, VEC3_FLOAT_SIZE);
          break;
        }
        case "scale": {
          const frame =
            interpolation === "STEP"
              ? aFrame
              : GLM.vec3.lerp(GLM.vec3.create(), aFrame, bFrame, localTime);
          trs.set(frame, VEC3_FLOAT_SIZE + VEC4_FLOAT_SIZE);
          break;
        }
        default:
          throw new Error(`Unsupported path "${path}".`);
      }
    }

    this.calculatePalette(palette, poseTRS);
  }
}
