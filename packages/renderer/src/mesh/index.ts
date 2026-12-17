import type { ElementConstructor } from "../denseslotmap";
import type { TextureV3 } from "../texture";
import type { InstanceLayout, VertexLayout } from "./shader";

export type MeshInstanceConstructor<M extends Mesh> = ElementConstructor<MeshInstance<M>>;
export type MeshInstance<M extends Mesh> = InstanceType<ReturnType<M["getInstanceConstructor"]>>;

export interface Mesh<I = unknown> {
  instanceByteLength: number;
  vertexShader: string;
  fragmentShader: string;
  vertexAttributes: ArrayBuffer;
  indices: Uint16Array<ArrayBuffer>; // TODO: may be better to make this a raw ArrayBuffer
  vertexLayout: VertexLayout;
  instanceLayout: InstanceLayout;
  textures: TextureV3[];
  additionalUniforms?: string[];

  getInstanceConstructor(): ElementConstructor<I>;
}
