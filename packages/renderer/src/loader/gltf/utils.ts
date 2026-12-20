import { TextureV3 } from "../../texture";
import {
  GLTFComponentType,
  type GLTFAccessor,
  type GLTFBufferView,
  type GLTFImage,
  type GLTFMaterial,
  type GLTFNode,
  type GLTFTexture,
  type GLTFType,
} from "./types";
import * as GLM from "gl-matrix";

export const DEFAULT_MATERIAL: GLTFMaterial = {
  name: "defaultMaterial",
  alphaMode: "OPAQUE",
  alphaCutoff: 1,
  pbrMetallicRoughness: {
    metallicFactor: 0,
    roughnessFactor: 0,
    baseColorFactor: [1, 0, 1, 1],
  },
};

export async function uriToBuffer(uri: string): Promise<ArrayBuffer> {
  return uri.startsWith("data:")
    ? Uint8Array.fromBase64(uri.split(",").slice(1).join("")).buffer
    : await fetch(uri).then(async (res) => (!res.ok ? Promise.reject() : await res.arrayBuffer()));
}

export async function loadTextures(
  textures: GLTFTexture[],
  images: GLTFImage[],
  bufferViews: GLTFBufferView[],
  buffers: ArrayBuffer[],
): Promise<TextureV3[]> {
  return Promise.all(
    textures.map(async (texture) => {
      const image = images[texture.source];
      if (image === undefined) {
        throw new Error("Texture references a nonexistent image.");
      }

      if (image.uri) {
        return TextureV3.fromUri(image.uri);
      } else if (image.bufferView === undefined) {
        throw new Error("Image must have a uri or buffer view.");
      }

      const bufferView = bufferViews[image.bufferView];
      if (bufferView === undefined) {
        throw new Error("Image references a nonexistent buffer view.");
      }

      const buffer = buffers[bufferView.buffer];
      if (buffer === undefined) {
        throw new Error("Buffer view references a nonexistent buffer.");
      }

      const view = new Uint8Array(buffer, bufferView.byteOffset ?? 0, bufferView.byteLength);
      return TextureV3.fromBuffer(view, image.mimeType);
    }),
  );
}

export function writeNodeTRS(
  node: GLTFNode,
  buffer: Float32Array<ArrayBuffer>,
  offset: number = 0,
) {
  const translation = !node.translation
    ? GLM.vec3.fromValues(0, 0, 0)
    : GLM.vec3.fromValues(...node.translation);
  const rotation = !node.rotation
    ? GLM.vec4.fromValues(0, 0, 0, 1)
    : GLM.vec4.fromValues(...node.rotation);
  const scale = !node.scale ? GLM.vec3.fromValues(1, 1, 1) : GLM.vec3.fromValues(...node.scale);

  if (node.matrix) {
    const matrix = GLM.mat4.fromValues(...node.matrix);
    GLM.mat4.getTranslation(translation, matrix);
    GLM.mat4.getRotation(rotation, matrix);
    GLM.mat4.getScaling(scale, matrix);
  }

  buffer.set(translation, offset);
  buffer.set(rotation, offset + translation.length);
  buffer.set(scale, offset + translation.length + rotation.length);
}

export type AccessorData = {
  bytes: Uint8Array<ArrayBuffer>;
  stride: number;
  elementSize: number;
  elementCount: number;
  componentType: GLTFComponentType;
};

export function getAccessorBuffer(
  buffers: ArrayBuffer[],
  bufferViews: GLTFBufferView[],
  accessor: GLTFAccessor | undefined,
): AccessorData {
  if (accessor === undefined) {
    throw new Error("Referenced accessor does not exist.");
  }

  const bufferView = bufferViews[accessor.bufferView];
  if (bufferView === undefined) {
    throw new Error("Accessor references a nonexistent buffer view.");
  }

  const buffer = buffers[bufferView.buffer];
  if (buffer === undefined) {
    throw new Error("Buffer view references a nonexistent buffer.");
  }

  const elementSize = sizeOfType(accessor.type) * sizeOfComponent(accessor.componentType);
  const elementCount = accessor.count;
  const stride = bufferView.byteStride || elementSize;
  const start = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const length = accessor.count === 0 ? 0 : (accessor.count - 1) * stride + elementSize;
  const bytes = new Uint8Array(buffer, start, length);
  return { componentType: accessor.componentType, bytes, stride, elementSize, elementCount };
}

export function sizeOfComponent(component: GLTFComponentType): number {
  switch (component) {
    case GLTFComponentType.SignedByte:
      return 1;
    case GLTFComponentType.UnsignedByte:
      return 1;
    case GLTFComponentType.SignedShort:
      return 2;
    case GLTFComponentType.UnsignedShort:
      return 2;
    case GLTFComponentType.UnsignedInt:
      return 4;
    case GLTFComponentType.Float:
      return 4;
  }
}

export function sizeOfType(type: GLTFType): number {
  switch (type) {
    case "SCALAR":
      return 1;
    case "VEC2":
      return 2;
    case "VEC3":
      return 3;
    case "VEC4":
      return 4;
    case "MAT2":
      return 4;
    case "MAT3":
      return 9;
    case "MAT4":
      return 16;
  }
}
