import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  UNSIGNED_SHORT_BYTE_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import type { Rig } from "../../mesh/rig";
import type { TextureV3 } from "../../texture";
import {
  GLTFComponentType,
  GLTFPrimitiveMode,
  type Animation,
  type GLTFAccessor,
  type GLTFAnimation,
  type GLTFBufferView,
  type GLTFImage,
  type GLTFMaterial,
  type GLTFMesh,
  type GLTFMeshAttribute,
  type GLTFNode,
  type GLTFObject,
  type GLTFPrimitive,
  type GLTFSampler,
  type GLTFScene,
  type GLTFSkin,
  type GLTFType,
} from "./types";
import {
  DEFAULT_MATERIAL,
  getAccessorBuffer,
  getNodeTransform,
  loadTextures,
  uriToBuffer,
  type AccessorData,
} from "./utils";
import { error, ok, tryFetch, tryMap, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export const STATIC_ATTRIBUTES_BYTE_LENGTH =
  FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
  INT_BYTE_SIZE;

export const DYNAMIC_ATTRIBUTES_BYTE_LENGTH =
  FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
  INT_BYTE_SIZE +
  UNSIGNED_SHORT_BYTE_SIZE * VEC4_FLOAT_SIZE +
  FLOAT_BYTE_SIZE * VEC4_FLOAT_SIZE;

type PrimitiveAttributes = {
  vertexPosition: GLM.vec3;
  normal: GLM.vec3;
  texCoord: GLM.vec2;
  color: GLM.vec4;
  selectedTexture: number;
  joint: Uint16Array<ArrayBuffer>;
  weight: GLM.vec4;
};

type DropFirst<T extends readonly unknown[]> = T extends readonly [any, ...infer Rest] ? Rest : [];

export class GLTFLoader {
  private constructor(
    private accessors: GLTFAccessor[],
    private activeSkins: Set<number>,
    private animations: GLTFAnimation[],
    private buffers: ArrayBuffer[],
    private bufferViews: GLTFBufferView[],
    private images: GLTFImage[],
    private materials: GLTFMaterial[],
    private meshes: GLTFMesh[],
    private nodes: GLTFNode[],
    private nodeTransforms: Float32Array<ArrayBuffer>,
    private samplers: GLTFSampler[],
    private scene: GLTFScene,
    private sceneNodes: number[],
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

    const scene = gltf.scenes[gltf.scene];
    if (scene === undefined) {
      return error("Model is missing a default scene.");
    }

    const sceneNodes = [];
    const nodeTransforms = new Float32Array(gltf.nodes.length * MAT4_FLOAT_SIZE);
    const activeSkins = new Set<number>();
    for (const root of scene.nodes) {
      const stack = [{ nodeIndex: root, parentGlobal: GLM.mat4.create() }];

      while (stack.length > 0) {
        const { nodeIndex, parentGlobal } = stack.pop()!;
        const node = gltf.nodes[nodeIndex];
        if (node === undefined) {
          return error("Model scene graph references a nonexistent node.");
        }
        sceneNodes.push(nodeIndex);

        const localTransform = getNodeTransform(node);
        const globalTransform = GLM.mat4.create();
        GLM.mat4.mul(globalTransform, parentGlobal, localTransform);

        for (const child of node.children ?? []) {
          stack.push({ nodeIndex: child, parentGlobal: globalTransform });
        }

        const offset = nodeIndex * MAT4_FLOAT_SIZE;
        nodeTransforms.set(globalTransform, offset);

        if (node.mesh !== undefined && node.skin !== undefined) {
          activeSkins.add(node.skin);
        }
      }
    }

    return ok(
      new GLTFLoader(
        gltf.accessors,
        activeSkins,
        gltf.animations ?? [],
        buffers,
        gltf.bufferViews,
        gltf.images ?? [],
        gltf.materials ?? [],
        gltf.meshes,
        gltf.nodes,
        nodeTransforms,
        gltf.samplers ?? [],
        scene,
        sceneNodes,
        gltf.skins ?? [],
        textures,
      ),
    );
  }

  getStaticAttributes(): Result<
    { vertexAttributes: ArrayBuffer; indices: Uint32Array<ArrayBuffer> },
    string
  > {
    const result = this.calculateAttributes();
    if (!result.ok) {
      return result;
    }
    const { attributes, indices } = result.value;

    const vertexAttributes = new ArrayBuffer(STATIC_ATTRIBUTES_BYTE_LENGTH * attributes.length);
    for (let i = 0; i < attributes.length; i++) {
      const { vertexPosition, normal, texCoord, color, selectedTexture } = attributes[i]!;

      const offset = i * STATIC_ATTRIBUTES_BYTE_LENGTH;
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
        offset + STATIC_ATTRIBUTES_BYTE_LENGTH - INT_BYTE_SIZE,
        INT_BYTE_SIZE,
      );
      view.setInt32(0, selectedTexture, true);
    }

    return ok({ indices: new Uint32Array(indices), vertexAttributes });
  }

  getDynamicAttributes(): Result<
    { vertexAttributes: ArrayBuffer; indices: Uint32Array<ArrayBuffer> },
    string
  > {
    const result = this.calculateAttributes();
    if (!result.ok) {
      return result;
    }
    const { attributes, indices } = result.value;

    const vertexAttributes = new ArrayBuffer(DYNAMIC_ATTRIBUTES_BYTE_LENGTH * attributes.length);
    for (let i = 0; i < attributes.length; i++) {
      const { vertexPosition, normal, texCoord, color, selectedTexture, joint, weight } =
        attributes[i]!;

      const offset = i * DYNAMIC_ATTRIBUTES_BYTE_LENGTH;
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
        offset + STATIC_ATTRIBUTES_BYTE_LENGTH - INT_BYTE_SIZE,
        INT_BYTE_SIZE,
      );
      view.setInt32(0, selectedTexture, true);

      const ints = new Uint16Array(vertexAttributes, offset + STATIC_ATTRIBUTES_BYTE_LENGTH, 4);
      ints.set(joint);

      const weights = new Float32Array(
        vertexAttributes,
        offset + STATIC_ATTRIBUTES_BYTE_LENGTH + ints.byteLength,
        4,
      );
      weights.set(weight);
    }

    return ok({ indices: new Uint32Array(indices), vertexAttributes });
  }

  getBaseRig(): Result<Rig | null, string> {
    if (this.activeSkins.size === 0) {
      return ok(null);
    }

    if (this.activeSkins.size > 1) {
      return error("Multiple skins per mesh are unsupported.");
    }

    const skin = this.skins[Array.from(this.activeSkins).at(0)!];
    if (skin === undefined) {
      return error("Skin does not exist.");
    }

    let inverseBindMatrices = undefined;
    if (skin.inverseBindMatrices !== undefined) {
      const result = getAccessorBuffer(
        this.buffers,
        this.bufferViews,
        this.accessors[skin.inverseBindMatrices],
      );
      if (!result.ok) {
        return result;
      }
      inverseBindMatrices = new Float32Array(
        result.value.bytes.buffer,
        result.value.bytes.byteOffset,
        MAT4_FLOAT_SIZE * result.value.elementCount,
      );
    }

    const joints = new Float32Array(MAT4_FLOAT_SIZE * skin.joints.length);
    const jointLookup = new Map<string, number>();

    for (let j = 0; j < skin.joints.length; j++) {
      const nodeIndex = skin.joints[j]!;
      const node = this.nodes[nodeIndex];
      if (node === undefined) {
        return error("Skin references a nonexistent node.");
      }

      const globalJointTransform: GLM.mat4 = this.nodeTransforms.subarray(
        MAT4_FLOAT_SIZE * nodeIndex,
        MAT4_FLOAT_SIZE * (nodeIndex + 1),
      );
      const inverseBindMatrix = !inverseBindMatrices
        ? GLM.mat4.create()
        : inverseBindMatrices.subarray(MAT4_FLOAT_SIZE * j, MAT4_FLOAT_SIZE * (j + 1));
      const jointMatrix = GLM.mat4.create();
      GLM.mat4.mul(jointMatrix, globalJointTransform, inverseBindMatrix);

      joints.set(jointMatrix, MAT4_FLOAT_SIZE * j);
      if (node.name) {
        jointLookup.set(node.name, j);
      }
    }

    const skeleton: Skeleton = {
      jointCount: skin.joints.length,
      joints,
      jointLookup,
    };

    return ok(skeleton);
  }

  getAnimations(): Result<Record<string, Animation>, string> {
    if (this.activeSkins.size === 0) {
      return ok({});
    }

    if (this.activeSkins.size > 1) {
      return error("Multiple skins per mesh are unsupported.");
    }

    const skin = this.skins[Array.from(this.activeSkins).at(0)!];
    if (skin === undefined) {
      return error("Skin does not exist.");
    }

    const loadedAnimations: Record<string, Animation> = {};

    for (let i = 0; i < this.animations.length; i++) {
      const animation = this.animations[i]!;

      const channels: Animation["channels"] = [];
      let duration = -1;

      for (const channel of animation.channels) {
        const joint = skin.joints.find((node) => node === channel.target.node);
        if (joint === undefined) {
          console.warn("Non-joint anumation is unsupported");
          continue;
        }

        const sampler = animation.samplers[channel.sampler];
        const interpolation = sampler?.interpolation;
        if (!interpolation || !["LINEAR", "STEP"].includes(interpolation)) {
          return error(`"${sampler?.interpolation}" animation interpolation is unsupported.`);
        }

        const inputAccessor = this.accessors[sampler.input];
        if (inputAccessor === undefined) {
          return error("Animation references a nonexistent accesor.");
        }
        const inputResult = getAccessorBuffer(this.buffers, this.bufferViews, inputAccessor);
        if (!inputResult.ok) {
          return inputResult;
        }
        const inputBuffer = inputResult.value.bytes;

        const input = {
          min: inputAccessor.min ?? [],
          max: inputAccessor.max ?? [],
          buffer: new Float32Array(
            inputBuffer.buffer,
            inputBuffer.byteOffset,
            inputBuffer.byteLength / Float32Array.BYTES_PER_ELEMENT,
          ),
        };

        const channelDuration = inputAccessor.max[0]!;
        if (channelDuration > duration) {
          duration = channelDuration;
        }

        const outputAccessor = this.accessors[sampler.output];
        if (!outputAccessor || outputAccessor.componentType !== GLTFComponentType.Float) {
          return error("Invalid animation output accessor.");
        }

        const outputResult = getAccessorBuffer(this.buffers, this.bufferViews, outputAccessor);
        if (!outputResult.ok) {
          return outputResult;
        }
        const outputBuffer = outputResult.value.bytes;

        const output = {
          componentType: outputAccessor.componentType,
          type: outputAccessor.type,
          buffer: new Float32Array(
            outputBuffer.buffer,
            outputBuffer.byteOffset,
            outputBuffer.byteLength / Float32Array.BYTES_PER_ELEMENT,
          ),
        };

        channels.push({
          path: channel.target.path,
          times: input,
          values: output,
          interpolation,
          joint,
        });
      }

      loadedAnimations[animation.name ?? `animation${i}`] = { duration, channels };
    }

    return ok(loadedAnimations);
  }

  private calculateAttributes(): Result<
    { attributes: PrimitiveAttributes[]; indices: number[] },
    string
  > {
    let indices: number[] = [];
    let attributes: PrimitiveAttributes[] = [];

    for (const nodeIndex of this.sceneNodes) {
      const node = this.nodes[nodeIndex];
      if (node === undefined) {
        return error("Scene references nonexistent node.");
      }

      if (node.mesh === undefined) {
        continue;
      }

      const offset = nodeIndex * MAT4_FLOAT_SIZE;
      const globalTransform = this.nodeTransforms.subarray(offset, offset + MAT4_FLOAT_SIZE);

      const hasSkin = node.skin !== undefined;
      const result = this.calculateNodePrimitiveAttributes(
        node,
        hasSkin ? GLM.mat4.create() : globalTransform,
      );
      if (!result.ok) {
        return result;
      }

      indices = indices.concat(result.value.indices.map((index) => index + attributes.length));
      attributes = attributes.concat(result.value.attributes);
    }

    if (indices.length % 3 !== 0) {
      return error("Scene contains an incorrect number of indices.");
    }

    return ok({ attributes, indices });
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

    const buffersResult = tryMap(
      [
        ["POSITION", "VEC3", GLTFComponentType.Float],
        ["NORMAL", "VEC3", GLTFComponentType.Float],
        ["TEXCOORD_0", "VEC2", GLTFComponentType.Float, { optional: true }],
        ["JOINTS_0", "VEC4", GLTFComponentType.UnsignedByte, { optional: true }],
        ["WEIGHTS_0", "VEC4", GLTFComponentType.Float, { optional: true }],
      ] as DropFirst<Parameters<GLTFLoader["getPrimitiveTypedAttributeBuffer"]>>[],
      (args) => this.getPrimitiveTypedAttributeBuffer(primitive, ...args),
    );
    if (!buffersResult.ok) {
      return buffersResult;
    }

    const positionBuffer = buffersResult.value[0]!;
    const normalBuffer = buffersResult.value[1]!;
    const texCoordBuffer = buffersResult.value[2];
    const jointBuffer = buffersResult.value[3];
    const weightBuffer = buffersResult.value[4];

    if (
      positionBuffer.elementCount !== normalBuffer.elementCount ||
      positionBuffer.elementCount !==
        (texCoordBuffer?.elementCount ?? positionBuffer.elementCount) ||
      positionBuffer.elementCount !== (jointBuffer?.elementCount ?? positionBuffer.elementCount) ||
      positionBuffer.elementCount !== (weightBuffer?.elementCount ?? positionBuffer.elementCount)
    ) {
      return error("Primitive accessors are of different size.");
    }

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

    const indicesResult = this.getPrimitiveIndices(primitive, globalTransform);
    if (!indicesResult.ok) {
      return indicesResult;
    }
    const indices = indicesResult.value;

    for (let i = 0; i < positionBuffer.elementCount; i++) {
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

      const jointByteOffset = i * (jointBuffer?.stride ?? 0);
      const joint = !jointBuffer
        ? new Uint16Array([0, 0, 0, 0])
        : new Uint16Array(
            Array.from(
              new Uint8Array(
                jointBuffer.bytes.buffer,
                jointBuffer.bytes.byteOffset + jointByteOffset,
                VEC4_FLOAT_SIZE,
              ),
            ),
          );

      const weightByteOffset = i * (weightBuffer?.stride ?? 0);
      const weight = !weightBuffer
        ? new Float32Array([1, 0, 0, 0])
        : new Float32Array(
            weightBuffer.bytes.buffer,
            weightBuffer.bytes.byteOffset + weightByteOffset,
            VEC4_FLOAT_SIZE,
          );

      attributes.push({ vertexPosition, normal, texCoord, color, selectedTexture, joint, weight });
    }

    return ok({ attributes, indices });
  }

  private getPrimitiveIndices(
    primitive: GLTFPrimitive,
    globalTransform: GLM.mat4,
  ): Result<number[], string> {
    const attribute = primitive.attributes["POSITION"];
    if (attribute === undefined) {
      return error('Primitive is missing required attribute "POSITION".');
    }

    const accessor = this.accessors[attribute];
    if (accessor === undefined) {
      return error("Primitive references nonexistent accessor.");
    }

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

  private getPrimitiveTypedAttributeBuffer(
    primitive: GLTFPrimitive,
    attribute: GLTFMeshAttribute,
    type: GLTFType,
    componentType: GLTFComponentType,
    { optional }: { optional: boolean } = { optional: false },
  ): Result<AccessorData | undefined, string> {
    const accessorIndex = primitive.attributes[attribute];
    if (accessorIndex === undefined) {
      if (optional) {
        return ok(undefined);
      }

      return error(`Primitive is missing required attribute "${attribute}".`);
    }

    const accessor = this.accessors[accessorIndex];
    if (accessor === undefined) {
      return error("Primitive references a nonexistent accessor.");
    }

    if (accessor.type !== type || accessor.componentType !== componentType) {
      return error(`Invalid accessor on attribute "${attribute}".`);
    }

    return getAccessorBuffer(this.buffers, this.bufferViews, accessor);
  }
}
