import type { TextureV3 } from "../texture";
import type { Rig } from "./rig";
import type { InstanceLayout, VertexLayout } from "./shader";
import type { Result } from "@opendungeon/result";

export interface Mesh<I = unknown> {
  instanceByteLength: number;
  defaultInstanceBuffer: Uint8Array<ArrayBuffer>;
  vertexShader: string;
  fragmentShader: string;
  vertexAttributes: ArrayBuffer;
  indices: Uint32Array<ArrayBuffer>;
  vertexLayout: VertexLayout;
  instanceLayout: InstanceLayout;
  textures: TextureV3[];
  additionalUniforms?: string[];
  rig?: Rig;
  createInstanceFromBuffers(
    instanceBuffer: Uint8Array<ArrayBuffer>,
    paletteBuffer?: Float32Array<ArrayBuffer>,
  ): Result<I, string>;
}
