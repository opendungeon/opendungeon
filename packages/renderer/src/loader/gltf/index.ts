import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import type { TextureV3 } from "../../texture";
import {
  GLTFComponentType,
  GLTFPrimitiveMode,
  type GLTFAccessor,
  type GLTFAnimation,
  type GLTFBufferView,
  type GLTFImage,
  type GLTFMaterial,
  type GLTFMesh,
  type GLTFNode,
  type GLTFObject,
  type GLTFPrimitive,
  type GLTFSampler,
  type GLTFScene,
  type GLTFSkin,
} from "./types";
import {
  DEFAULT_MATERIAL,
  getAccessorBuffer,
  getNodeTransform,
  loadTextures,
  uriToBuffer,
} from "./utils";
import { error, ok, tryFetch, tryMap, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

const PRIMITIVE_ATTRIBUTES_BYTE_LENGTH =
  FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
  INT_BYTE_SIZE;

type PrimitiveAttributes = {
  vertexPosition: GLM.vec3;
  normal: GLM.vec3;
  texCoord: GLM.vec2;
  color: GLM.vec4;
  selectedTexture: number;
};

export class GLTFLoader {
  private constructor(
    private accessors: GLTFAccessor[],
    private animations: GLTFAnimation[],
    private buffers: ArrayBuffer[],
    private bufferViews: GLTFBufferView[],
    private images: GLTFImage[],
    private materials: GLTFMaterial[],
    private meshes: GLTFMesh[],
    private nodes: GLTFNode[],
    private samplers: GLTFSampler[],
    private scene: number,
    private scenes: GLTFScene[],
    private skins: GLTFSkin[],
    readonly textures: TextureV3[],
  ) {}

  static async fromURI(uri: string): Promise<Result<GLTFLoader, string>> {
    const fetchResult = await tryFetch(uri);
    if (!fetchResult.ok) {
      return error(fetchResult.error.message);
    }

    if (!fetchResult.value.ok) {
      return error(await fetchResult.value.text());
    }

    const gltf: GLTFObject = await fetchResult.value.json();

    const buffersResult = await Promise.all(gltf.buffers.map(({ uri }) => uriToBuffer(uri!))).then(
      (results) => tryMap(results, (result) => result),
    );
    if (!buffersResult.ok) {
      return buffersResult;
    }
    const buffers = buffersResult.value;

    const texturesResult = await loadTextures(
      gltf.textures ?? [],
      gltf.images ?? [],
      gltf.bufferViews,
      buffers,
    );
    if (!texturesResult.ok) {
      return texturesResult;
    }
    const textures = texturesResult.value;

    return ok(
      new GLTFLoader(
        gltf.accessors,
        gltf.animations ?? [],
        buffers,
        gltf.bufferViews,
        gltf.images ?? [],
        gltf.materials ?? [],
        gltf.meshes,
        gltf.nodes,
        gltf.samplers ?? [],
        gltf.scene,
        gltf.scenes,
        gltf.skins ?? [],
        textures,
      ),
    );
  }

  getStaticAttributes(): Result<
    { vertexAttributes: ArrayBuffer; indices: Uint32Array<ArrayBuffer> },
    string
  > {
    const defaultScene = this.scenes[this.scene];
    if (defaultScene === undefined) {
      return error("Default scene doesn't exist.");
    }

    // DFS the scene graph and calculate all attributes
    let indices: number[] = [];
    let attributes: PrimitiveAttributes[] = [];
    for (const root of defaultScene.nodes) {
      const stack = [{ nodeIndex: root, parentGlobal: GLM.mat4.create() }];

      while (stack.length > 0) {
        const { nodeIndex, parentGlobal } = stack.pop()!;
        const node = this.nodes[nodeIndex];

        if (node === undefined) {
          return error("Model scene graph references a nonexistent node.");
        }

        const localTransform = getNodeTransform(node);
        const globalTransform = GLM.mat4.create();
        GLM.mat4.mul(globalTransform, parentGlobal, localTransform);

        for (const child of node.children ?? []) {
          stack.push({ nodeIndex: child, parentGlobal: globalTransform });
        }

        if (node.mesh === undefined) {
          continue;
        }

        const result = this.calculateNodePrimitiveAttributes(node, globalTransform);
        if (!result.ok) {
          return result;
        }

        indices = indices.concat(result.value.indices.map((index) => index + attributes.length));
        attributes = attributes.concat(result.value.attributes);
      }
    }
    if (indices.length % 3 !== 0) {
      return error("Scene contains an incorrect number of indices.");
    }

    const vertexAttributes = new ArrayBuffer(PRIMITIVE_ATTRIBUTES_BYTE_LENGTH * attributes.length);
    for (let i = 0; i < attributes.length; i++) {
      const { vertexPosition, normal, texCoord, color, selectedTexture } = attributes[i]!;

      const offset = i * PRIMITIVE_ATTRIBUTES_BYTE_LENGTH;
      const floats = new Float32Array(
        vertexAttributes,
        offset,
        VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE,
      );

      floats.set(vertexPosition, 0);
      floats.set(normal, VEC3_FLOAT_SIZE);
      floats.set(texCoord, VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE);
      floats.set(color, VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE);

      const view = new DataView(
        vertexAttributes,
        offset + PRIMITIVE_ATTRIBUTES_BYTE_LENGTH - INT_BYTE_SIZE,
        INT_BYTE_SIZE,
      );
      view.setInt32(0, selectedTexture, true);
    }

    return ok({ indices: new Uint32Array(indices), vertexAttributes });
  }

  private calculateNodePrimitiveAttributes(
    node: GLTFNode,
    globalTransform: GLM.mat4,
  ): Result<{ attributes: PrimitiveAttributes[]; indices: number[] }, string> {
    const mesh = this.meshes[node.mesh!];
    if (mesh === undefined) {
      return error("Model node references a nonexistent mesh.");
    }

    let indices: number[] = [];
    let attributes: PrimitiveAttributes[] = [];
    for (let i = 0; i < mesh.primitives.length; i++) {
      const primitive = mesh.primitives[i]!;
      const result = this.calculatePrimitiveAttributes(primitive, globalTransform);
      if (!result.ok) {
        return result;
      }

      indices = indices.concat(result.value.indices.map((index) => index + attributes.length));
      attributes = attributes.concat(result.value.attributes);
    }

    return ok({ attributes, indices });
  }

  private calculatePrimitiveAttributes(
    primitive: GLTFPrimitive,
    globalTransform: GLM.mat4,
  ): Result<{ attributes: PrimitiveAttributes[]; indices: number[] }, string> {
    const mode = primitive.mode ?? GLTFPrimitiveMode.Triangles;
    if (mode !== GLTFPrimitiveMode.Triangles) {
      return error("Non-triangle primitives are unsupported.");
    }

    const position = primitive.attributes["POSITION"];
    if (position === undefined) {
      return error("Primitive is missing position attribute.");
    }

    const normal = primitive.attributes["NORMAL"];
    if (normal === undefined) {
      return error("Primitive is missing normal attribute.");
    }

    const texCoord = primitive.attributes["TEXCOORD_0"];

    const positionAccessor = this.accessors[position];
    const normalAccessor = this.accessors[normal];
    const texCoordAccessor = texCoord === undefined ? undefined : this.accessors[texCoord];
    if (
      positionAccessor === undefined ||
      normalAccessor === undefined ||
      (texCoord !== undefined && texCoordAccessor === undefined)
    ) {
      return error("Primitive references a nonexistent accessor.");
    }

    if (
      positionAccessor.type !== "VEC3" ||
      positionAccessor.componentType !== GLTFComponentType.Float
    ) {
      return error("Invalid position accessor.");
    }

    if (
      normalAccessor.type !== "VEC3" ||
      normalAccessor.componentType !== GLTFComponentType.Float
    ) {
      return error("Invalid normal accessor.");
    }

    if (
      texCoordAccessor &&
      (texCoordAccessor.type !== "VEC2" ||
        texCoordAccessor.componentType !== GLTFComponentType.Float)
    ) {
      return error("Non-float texture coordinates are unsupported.");
    }

    if (
      positionAccessor.count !== normalAccessor.count ||
      positionAccessor.count !== (texCoordAccessor?.count ?? positionAccessor.count)
    ) {
      return error("Primitive accessors are of different size.");
    }

    const positionBufferResult = getAccessorBuffer(
      this.buffers,
      this.bufferViews,
      positionAccessor,
    );
    if (!positionBufferResult.ok) {
      return positionBufferResult;
    }

    const normalBufferResult = getAccessorBuffer(this.buffers, this.bufferViews, normalAccessor);
    if (!normalBufferResult.ok) {
      return normalBufferResult;
    }

    const texCoordBufferResult = !texCoordAccessor
      ? ok(undefined)
      : getAccessorBuffer(this.buffers, this.bufferViews, texCoordAccessor);
    if (!texCoordBufferResult.ok) {
      return texCoordBufferResult;
    }

    const positionBuffer = positionBufferResult.value;
    const normalBuffer = normalBufferResult.value;
    const texCoordBuffer = texCoordBufferResult.value;

    const material =
      primitive.material === undefined ? DEFAULT_MATERIAL : this.materials[primitive.material];
    if (material === undefined) {
      return error("Primitive references a nonexistent material.");
    }

    const selectedTexture = material.pbrMetallicRoughness?.baseColorTexture?.index ?? -1;
    const color = GLM.vec4.fromValues(
      ...(material.pbrMetallicRoughness?.baseColorFactor ??
        (selectedTexture !== -1
          ? [1, 1, 1, 1]
          : DEFAULT_MATERIAL.pbrMetallicRoughness!.baseColorFactor!)),
    );

    if (selectedTexture !== -1 && !texCoordBuffer) {
      return error("Primitive uses a textured material but has no texture coordinates.");
    }

    const normalMatrix = GLM.mat3.normalFromMat4(GLM.mat3.create(), globalTransform);
    if (normalMatrix === null) {
      return error("Global transform produced an invalid normal matrix.");
    }

    const attributes: PrimitiveAttributes[] = [];

    const indicesResult = this.getPrimitiveIndices(primitive, positionAccessor, globalTransform);
    if (!indicesResult.ok) {
      return indicesResult;
    }
    const indices = indicesResult.value;

    for (let i = 0; i < positionAccessor.count; i++) {
      const positionByteOffset = i * positionBuffer.stride;
      const localPosition = new Float32Array(
        positionBuffer.bytes.buffer,
        positionBuffer.bytes.byteOffset + positionByteOffset,
        VEC3_FLOAT_SIZE,
      );
      const vertexPosition = GLM.vec3.transformMat4(
        GLM.vec3.create(),
        localPosition,
        globalTransform,
      );

      const normalByteOffset = i * normalBuffer.stride;
      const localNormal = new Float32Array(
        normalBuffer.bytes.buffer,
        normalBuffer.bytes.byteOffset + normalByteOffset,
        VEC3_FLOAT_SIZE,
      );
      const normal = GLM.vec3.transformMat3(GLM.vec3.create(), localNormal, normalMatrix);
      GLM.vec3.normalize(normal, normal);

      const texCoordByteOffset = i * (texCoordBuffer?.stride ?? 0);
      const texCoord = !texCoordBuffer
        ? new Float32Array([0, 0])
        : new Float32Array(
            texCoordBuffer.bytes.buffer,
            texCoordBuffer.bytes.byteOffset + texCoordByteOffset,
            VEC2_FLOAT_SIZE,
          );

      attributes.push({ vertexPosition, normal, texCoord, color, selectedTexture });
    }

    return ok({ attributes, indices });
  }

  private getPrimitiveIndices(
    primitive: GLTFPrimitive,
    accessor: GLTFAccessor,
    globalTransform: GLM.mat4,
  ): Result<number[], string> {
    let indices = Array.from({ length: accessor.count }, (_, i) => i);

    if (primitive.indices !== undefined) {
      const accessor = this.accessors[primitive.indices];
      if (accessor === undefined) {
        return error("Primitive references a nonexistent accessor.");
      }

      if (accessor.type !== "SCALAR") {
        return error("Invalid indices accessor.");
      }

      const bufferResult = getAccessorBuffer(this.buffers, this.bufferViews, accessor);
      if (!bufferResult.ok) {
        return bufferResult;
      }
      const buffer = bufferResult.value;

      switch (accessor.componentType) {
        case GLTFComponentType.UnsignedByte:
          indices = Array.from(buffer.bytes);
          break;
        case GLTFComponentType.UnsignedShort:
          indices = Array.from(
            new Uint16Array(buffer.bytes.buffer, buffer.bytes.byteOffset, accessor.count),
          );
          break;
        case GLTFComponentType.UnsignedInt:
          indices = Array.from(
            new Uint32Array(buffer.bytes.buffer, buffer.bytes.byteOffset, accessor.count),
          );
          break;
        default:
          return error("Invalid indices accessor.");
      }
    }

    // swap indices on mirrored transform
    if (GLM.mat4.determinant(globalTransform) < 0) {
      for (let i = 0; i + 2 < indices.length; i += 3) {
        const tmp = indices[i + 1]!;
        indices[i + 1] = indices[i + 2]!;
        indices[i + 2] = tmp;
      }
    }

    return ok(indices);
  }
}
