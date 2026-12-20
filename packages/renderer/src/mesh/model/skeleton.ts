import { FLOAT_BYTE_SIZE, MAT4_FLOAT_SIZE } from "../../consts";

export const JOINT_BYTE_SIZE = FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE;

export class Skeleton {
  readonly jointCount: number;
  readonly joints: Float32Array<ArrayBuffer>;
  jointLookup: Map<string, number>;

  constructor(buffer: ArrayBuffer, byteOffset?: number, byteLength?: number) {
    this.jointCount = (byteLength ?? 0) / JOINT_BYTE_SIZE;
    this.joints = new Float32Array(buffer, byteOffset, MAT4_FLOAT_SIZE * this.jointCount);
    this.jointLookup = new Map();
  }
}
