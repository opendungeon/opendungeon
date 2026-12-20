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
import { error, ok, tryMapAsync, type Result } from "@opendungeon/result";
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

export async function uriToBuffer(uri: string): Promise<Result<ArrayBuffer, string>> {
  try {
    return ok(
      uri.startsWith("data:")
        ? Uint8Array.fromBase64(uri.split(",").slice(1).join("")).buffer
        : await fetch(uri).then(async (res) =>
            !res.ok ? Promise.reject() : await res.arrayBuffer(),
          ),
    );
  } catch (e) {
    return error(
      e instanceof Error ? e.message : "Unknown error occurred while loading buffer from uri.",
    );
  }
}

export async function loadTextures(
  textures: GLTFTexture[],
  images: GLTFImage[],
  bufferViews: GLTFBufferView[],
  buffers: ArrayBuffer[],
): Promise<Result<TextureV3[], string>> {
  return tryMapAsync<GLTFTexture, TextureV3, string>(textures, async (texture) => {
    const image = images[texture.source];
    if (image === undefined) {
      return error("Texture references a nonexistent image.");
    }

    if (image.uri) {
      return TextureV3.fromUri(image.uri);
    } else if (image.bufferView === undefined) {
      return error("Image must have a uri or buffer view.");
    }

    const bufferView = bufferViews[image.bufferView];
    if (bufferView === undefined) {
      return error("Image references a nonexistent buffer view.");
    }

    const buffer = buffers[bufferView.buffer];
    if (buffer === undefined) {
      return error("Buffer view references a nonexistent buffer.");
    }

    const view = new Uint8Array(buffer, bufferView.byteOffset ?? 0, bufferView.byteLength);
    return TextureV3.fromBuffer(view, image.mimeType);
  });
}

export function getNodeTransform(node: GLTFNode): GLM.mat4 {
  if (node.matrix) {
    return GLM.mat4.fromValues(...node.matrix);
  }

  const translation = !node.translation
    ? GLM.vec3.fromValues(0, 0, 0)
    : GLM.vec3.fromValues(...node.translation);
  const rotation = !node.rotation
    ? GLM.vec4.fromValues(0, 0, 0, 1)
    : GLM.vec4.fromValues(...node.rotation);
  const scale = !node.scale ? GLM.vec3.fromValues(1, 1, 1) : GLM.vec3.fromValues(...node.scale);

  const transform = GLM.mat4.create();
  GLM.mat4.fromRotationTranslationScale(transform, rotation, translation, scale);
  return transform;
}

export type AccessorData = {
  bytes: Uint8Array<ArrayBuffer>;
  stride: number;
  elementSize: number;
  elementCount: number;
};

export function getAccessorBuffer(
  buffers: ArrayBuffer[],
  bufferViews: GLTFBufferView[],
  accessor: GLTFAccessor | undefined,
): Result<AccessorData, string> {
  if (accessor === undefined) {
    return error("Referenced accessor does not exist.");
  }

  const bufferView = bufferViews[accessor.bufferView];
  if (bufferView === undefined) {
    return error("Accessor references a nonexistent buffer view.");
  }

  const buffer = buffers[bufferView.buffer];
  if (buffer === undefined) {
    return error("Buffer view references a nonexistent buffer.");
  }

  const elementSize = sizeOfType(accessor.type) * sizeOfComponent(accessor.componentType);
  const elementCount = accessor.count;
  const stride = bufferView.byteStride || elementSize;
  const start = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const length = accessor.count === 0 ? 0 : (accessor.count - 1) * stride + elementSize;
  const bytes = new Uint8Array(buffer, start, length);
  return ok({ bytes, stride, elementSize, elementCount });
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
