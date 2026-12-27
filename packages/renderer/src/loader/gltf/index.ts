import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  TRS_SIZE,
  UNSIGNED_SHORT_BYTE_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import { Rig } from "../../mesh/rig";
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
  getGLBChunks,
  loadTextures,
  uriToBuffer,
  writeNodeTRS,
  type AccessorData,
} from "./utils";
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

type NodeTransform =
  | { type: "baked"; transform: GLM.mat4 }
  | { type: "rigid"; transform: GLM.mat4; slot: number }
  | { type: "skinned"; transform: GLM.mat4; jointOffset: number };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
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
    private nodeHierarchy: number[],
    private nodeTRS: Float32Array<ArrayBuffer>,
    private nodeTransforms: Float32Array<ArrayBuffer>,
    private rigidNodes: number[],
    private samplers: GLTFSampler[],
    private scene: GLTFScene,
    private sceneNodes: number[],
    private skins: GLTFSkin[],
    readonly textures: TextureV3[],
  ) {}

  static async fromURI(uri: string): Promise<GLTFLoader> {
    const fetchResult = await fetch(uri);
    if (!fetchResult.ok) {
      throw new Error(await fetchResult.text());
    }

    const gltf = uri.endsWith(".gltf")
      ? (async () => {
          const source: GLTFObject = await fetchResult.json();
          const buffers = await Promise.all(source.buffers.map(({ uri }) => uriToBuffer(uri!)));
          return { source, buffers };
        })()
      : (async () => {
          const buffer = await fetchResult.arrayBuffer();
          const { source, data } = getGLBChunks(buffer);
          return { source, buffers: [data] };
        })();
    const { source, buffers } = await gltf;

    const textures = await loadTextures(
      source.textures ?? [],
      source.images ?? [],
      source.bufferViews,
      buffers,
    );

    const scene = source.scenes[source.scene];
    if (scene === undefined) {
      throw new Error("Model is missing a default scene.");
    }

    const sceneNodes: number[] = [];

    const nodeHierarchy = new Array<number>(source.nodes.length).fill(-1);
    const nodeTRS = new Float32Array(source.nodes.length * TRS_SIZE);
    const nodeTransforms = new Float32Array(source.nodes.length * MAT4_FLOAT_SIZE);
    const activeSkins = new Set<number>();
    const rigidNodes: number[] = [];
    for (const root of scene.nodes) {
      const stack = [{ nodeIndex: root, parentGlobal: GLM.mat4.create() }];

      while (stack.length > 0) {
        const { nodeIndex, parentGlobal } = stack.pop()!;
        const node = source.nodes[nodeIndex];
        if (node === undefined) {
          throw new Error("Model scene graph references a nonexistent node.");
        }
        sceneNodes.push(nodeIndex);

        const trsOffset = nodeIndex * TRS_SIZE;
        writeNodeTRS(node, nodeTRS, trsOffset);
        const trs = nodeTRS.subarray(trsOffset, trsOffset + TRS_SIZE);
        const translation: GLM.vec3 = trs.subarray(0, 3);
        const rotation: GLM.vec4 = trs.subarray(3, 7);
        const scale: GLM.vec3 = trs.subarray(7, 10);

        const localTransform = GLM.mat4.create();
        GLM.mat4.fromRotationTranslationScale(localTransform, rotation, translation, scale);

        const transformOffset = nodeIndex * MAT4_FLOAT_SIZE;
        const globalTransform: GLM.mat4 = nodeTransforms.subarray(
          transformOffset,
          transformOffset + MAT4_FLOAT_SIZE,
        );
        GLM.mat4.mul(globalTransform, parentGlobal, localTransform);

        for (const child of node.children ?? []) {
          nodeHierarchy[child] = nodeIndex;
          stack.push({ nodeIndex: child, parentGlobal: globalTransform });
        }

        if (node.mesh !== undefined && node.skin !== undefined) {
          activeSkins.add(node.skin);
        } else if (node.mesh !== undefined) {
          rigidNodes.push(nodeIndex);
        }
      }
    }

    return new GLTFLoader(
      source.accessors,
      activeSkins,
      source.animations ?? [],
      buffers,
      source.bufferViews,
      source.images ?? [],
      source.materials ?? [],
      source.meshes,
      source.nodes,
      nodeHierarchy,
      nodeTRS,
      nodeTransforms,
      rigidNodes,
      source.samplers ?? [],
      scene,
      sceneNodes,
      source.skins ?? [],
      textures,
    );
  }

  getStaticAttributes(): { vertexAttributes: ArrayBuffer; indices: Uint32Array<ArrayBuffer> } {
    const { attributes, indices } = this.calculateAttributes(false);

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

    return { indices: new Uint32Array(indices), vertexAttributes };
  }

  getDynamicAttributes(): { vertexAttributes: ArrayBuffer; indices: Uint32Array<ArrayBuffer> } {
    const { attributes, indices } = this.calculateAttributes(true);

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

    return { indices: new Uint32Array(indices), vertexAttributes };
  }

  getBaseRig(): Rig {
    const activeSkin = Array.from(this.activeSkins).at(0);
    const skin = activeSkin === undefined ? undefined : this.skins[activeSkin];
    const inverseBindMatrices =
      skin?.inverseBindMatrices === undefined
        ? undefined
        : (() => {
            const buffer = getAccessorBuffer(
              this.buffers,
              this.bufferViews,
              this.accessors[skin.inverseBindMatrices],
            );

            return new Float32Array(
              buffer.bytes.buffer,
              buffer.bytes.byteOffset,
              MAT4_FLOAT_SIZE * buffer.elementCount,
            );
          })();

    const { paletteNodes, jointCount } = this.getPaletteNodes();
    const animations = this.loadAnimations();

    const rig = new Rig(
      this.nodeHierarchy,
      this.sceneNodes,
      this.nodeTRS,
      paletteNodes,
      jointCount,
      animations,
      inverseBindMatrices,
    );

    return rig;
  }

  // TODO: group animation inputs and outputs into a single buffer to safe GC pressure
  private loadAnimations() {
    const loadedAnimations: Record<string, Animation> = {};
    for (let i = 0; i < this.animations.length; i++) {
      const animation = this.animations[i]!;
      const channels: Animation["channels"] = [];
      let duration = -1;

      for (const channel of animation.channels) {
        const sampler = animation.samplers[channel.sampler];
        const interpolation = sampler?.interpolation;
        if (!interpolation || !["LINEAR", "STEP"].includes(interpolation)) {
          throw new Error(`Unsupported animation interplation type "${sampler?.interpolation}".`);
        }

        const inputAccessor = this.accessors[sampler!.input]!;
        const inputBuffer = getAccessorBuffer(this.buffers, this.bufferViews, inputAccessor).bytes;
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

        const outputAccessor = this.accessors[sampler!.output]!;
        if (outputAccessor.componentType !== GLTFComponentType.Float) {
          throw new Error(
            `Unsupported animation component type "${outputAccessor.componentType}".`,
          );
        }
        const outputBuffer = getAccessorBuffer(
          this.buffers,
          this.bufferViews,
          outputAccessor,
        ).bytes;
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
          node: channel.target.node,
          path: channel.target.path,
          times: input,
          values: output,
          interpolation,
        });
      }

      loadedAnimations[animation.name ?? `animation${i}`] = { duration, channels };
    }

    return loadedAnimations;
  }

  private calculateAttributes(usePalettes: boolean): {
    attributes: PrimitiveAttributes[];
    indices: number[];
  } {
    const { jointCount, skinBaseSlotLookup } = this.getPaletteNodes();
    let indices: number[] = [];
    let attributes: PrimitiveAttributes[] = [];

    for (const nodeIndex of this.sceneNodes) {
      const node = this.nodes[nodeIndex];
      if (node === undefined) {
        throw new Error("Scene references nonexistent node.");
      }

      if (node.mesh === undefined) {
        continue;
      }

      const offset = nodeIndex * MAT4_FLOAT_SIZE;
      const transform = this.nodeTransforms.subarray(offset, offset + MAT4_FLOAT_SIZE);

      const primitiveAttributes = this.calculateNodePrimitiveAttributes(
        node,
        !usePalettes
          ? { type: "baked", transform }
          : node.skin !== undefined
            ? { type: "skinned", jointOffset: skinBaseSlotLookup.get(node.skin)!, transform }
            : { type: "rigid", slot: jointCount + this.rigidNodes.indexOf(nodeIndex), transform }, // TODO: don't do `indexOf`
      );

      indices = indices.concat(
        primitiveAttributes.indices.map((index) => index + attributes.length),
      );
      attributes = attributes.concat(primitiveAttributes.attributes);
    }

    if (indices.length % 3 !== 0) {
      throw new Error("Scene contains an incorrect number of indices.");
    }

    return { attributes, indices };
  }

  private getPaletteNodes(): {
    paletteNodes: number[];
    jointCount: number;
    skinBaseSlotLookup: Map<number, number>;
  } {
    const nodes = [];
    const skinBaseSlotLookup = new Map<number, number>();

    for (const skinIndex of this.activeSkins.values()) {
      const skin = this.skins[skinIndex];
      if (skin === undefined) {
        throw new Error("Active skin does not exist.");
      }

      skinBaseSlotLookup.set(skinIndex, nodes.length);
      nodes.push(...skin.joints);
    }

    const jointCount = nodes.length;
    nodes.push(...this.rigidNodes);

    return { paletteNodes: nodes.concat(), jointCount, skinBaseSlotLookup };
  }

  private calculateNodePrimitiveAttributes(
    node: GLTFNode,
    transform: NodeTransform,
  ): { attributes: PrimitiveAttributes[]; indices: number[] } {
    const mesh = this.meshes[node.mesh!];
    if (mesh === undefined) {
      throw new Error("Model node references a nonexistent mesh.");
    }

    let indices: number[] = [];
    let attributes: PrimitiveAttributes[] = [];
    for (let i = 0; i < mesh.primitives.length; i++) {
      const primitive = mesh.primitives[i]!;
      const primitiveAttributes = this.calculatePrimitiveAttributes(primitive, transform);

      indices = indices.concat(
        primitiveAttributes.indices.map((index) => index + attributes.length),
      );
      attributes = attributes.concat(primitiveAttributes.attributes);
    }

    return { attributes, indices };
  }

  private calculatePrimitiveAttributes(
    primitive: GLTFPrimitive,
    transform: NodeTransform,
  ): { attributes: PrimitiveAttributes[]; indices: number[] } {
    const mode = primitive.mode ?? GLTFPrimitiveMode.Triangles;
    if (mode !== GLTFPrimitiveMode.Triangles) {
      throw new Error("Non-triangle primitives are unsupported.");
    }

    const buffers = (
      [
        ["POSITION", "VEC3", GLTFComponentType.Float],
        ["NORMAL", "VEC3", GLTFComponentType.Float],
        ["TEXCOORD_0", "VEC2", GLTFComponentType.Float, { optional: true }],
        [
          "JOINTS_0",
          "VEC4",
          [GLTFComponentType.UnsignedByte, GLTFComponentType.UnsignedShort],
          { optional: true },
        ],
        ["WEIGHTS_0", "VEC4", GLTFComponentType.Float, { optional: true }],
      ] as DropFirst<Parameters<GLTFLoader["getPrimitiveTypedAttributeBuffer"]>>[]
    ).map((args) => this.getPrimitiveTypedAttributeBuffer(primitive, ...args));

    const positionBuffer = buffers[0]!;
    const normalBuffer = buffers[1]!;
    const texCoordBuffer = buffers[2];
    const jointBuffer = buffers[3];
    const weightBuffer = buffers[4];

    if (transform.type === "skinned" && (!jointBuffer || !weightBuffer)) {
      throw new Error("Skinned node is missing required attributes.");
    }

    if (
      positionBuffer.elementCount !== normalBuffer.elementCount ||
      positionBuffer.elementCount !==
        (texCoordBuffer?.elementCount ?? positionBuffer.elementCount) ||
      positionBuffer.elementCount !== (jointBuffer?.elementCount ?? positionBuffer.elementCount) ||
      positionBuffer.elementCount !== (weightBuffer?.elementCount ?? positionBuffer.elementCount)
    ) {
      throw new Error("Primitive accessors are of different size.");
    }

    const material =
      primitive.material === undefined ? DEFAULT_MATERIAL : this.materials[primitive.material];
    if (material === undefined) {
      throw new Error("Primitive references a nonexistent material.");
    }

    const selectedTexture = material.pbrMetallicRoughness?.baseColorTexture?.index ?? -1;
    const color = GLM.vec4.fromValues(
      ...(material.pbrMetallicRoughness?.baseColorFactor ??
        (selectedTexture !== -1
          ? [1, 1, 1, 1]
          : DEFAULT_MATERIAL.pbrMetallicRoughness!.baseColorFactor!)),
    );

    if (selectedTexture !== -1 && !texCoordBuffer) {
      throw new Error("Primitive uses a textured material but has no texture coordinates.");
    }

    const normalMatrix = GLM.mat3.normalFromMat4(GLM.mat3.create(), transform.transform);
    if (normalMatrix === null) {
      throw new Error("Global transform produced an invalid normal matrix.");
    }

    const attributes: PrimitiveAttributes[] = [];
    const indices = this.getPrimitiveIndices(primitive, transform);

    for (let i = 0; i < positionBuffer.elementCount; i++) {
      const positionByteOffset = i * positionBuffer.stride;
      const localPosition = new Float32Array(
        positionBuffer.bytes.buffer,
        positionBuffer.bytes.byteOffset + positionByteOffset,
        VEC3_FLOAT_SIZE,
      );
      const vertexPosition =
        transform.type !== "baked"
          ? localPosition
          : GLM.vec3.transformMat4(GLM.vec3.create(), localPosition, transform.transform);

      const normalByteOffset = i * normalBuffer.stride;
      const localNormal = new Float32Array(
        normalBuffer.bytes.buffer,
        normalBuffer.bytes.byteOffset + normalByteOffset,
        VEC3_FLOAT_SIZE,
      );
      const normal =
        transform.type !== "baked"
          ? localNormal.slice()
          : GLM.vec3.transformMat3(GLM.vec3.create(), localNormal, normalMatrix);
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
      const joint = (() => {
        switch (transform.type) {
          case "baked":
            return new Uint16Array([0, 0, 0, 0]);
          case "rigid":
            return new Uint16Array([transform.slot, 0, 0, 0]);
          case "skinned": {
            const vec = Array.from(
              jointBuffer!.componentType === GLTFComponentType.UnsignedByte
                ? new Uint8Array(
                    jointBuffer!.bytes.buffer,
                    jointBuffer!.bytes.byteOffset + jointByteOffset,
                    VEC4_FLOAT_SIZE,
                  )
                : new Uint16Array(
                    jointBuffer!.bytes.buffer,
                    jointBuffer!.bytes.byteOffset + jointByteOffset,
                    VEC4_FLOAT_SIZE,
                  ),
            );
            if (vec.some((c) => c > 65536)) {
              throw new Error("Joint component exceeds the maximum short int value (65536)");
            }
            return new Uint16Array(vec);
          }
        }
      })();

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

    return { attributes, indices };
  }

  private getPrimitiveIndices(primitive: GLTFPrimitive, transform: NodeTransform): number[] {
    const attribute = primitive.attributes["POSITION"];
    if (attribute === undefined) {
      throw new Error('Primitive is missing required attribute "POSITION".');
    }

    const accessor = this.accessors[attribute];
    if (accessor === undefined) {
      throw new Error("Primitive references nonexistent accessor.");
    }

    let indices = Array.from({ length: accessor.count }, (_, i) => i);

    if (primitive.indices !== undefined) {
      const accessor = this.accessors[primitive.indices];
      if (accessor === undefined) {
        throw new Error("Primitive references a nonexistent accessor.");
      }

      if (accessor.type !== "SCALAR") {
        throw new Error("Invalid indices accessor.");
      }

      const buffer = getAccessorBuffer(this.buffers, this.bufferViews, accessor);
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
          throw new Error("Invalid indices accessor.");
      }
    }

    // unwind indices on mirrored transform
    if (transform.type === "baked" && GLM.mat4.determinant(transform.transform) < 0) {
      for (let i = 0; i + 2 < indices.length; i += 3) {
        const tmp = indices[i + 1]!;
        indices[i + 1] = indices[i + 2]!;
        indices[i + 2] = tmp;
      }
    }

    // TODO: support rigid indices unwinding via "rest-global determinant" (the determinant of the resting node i believe)

    return indices;
  }

  private getPrimitiveTypedAttributeBuffer(
    primitive: GLTFPrimitive,
    attribute: GLTFMeshAttribute,
    type: GLTFType,
    componentType: GLTFComponentType | GLTFComponentType[],
    { optional }: { optional: boolean } = { optional: false },
  ): AccessorData | undefined {
    const accessorIndex = primitive.attributes[attribute];
    if (accessorIndex === undefined) {
      if (optional) {
        return;
      }

      throw new Error(`Primitive is missing required attribute "${attribute}".`);
    }

    const accessor = this.accessors[accessorIndex];
    if (accessor === undefined) {
      throw new Error("Primitive references a nonexistent accessor.");
    }

    const allowedComponentTypes = Array.isArray(componentType) ? componentType : [componentType];
    if (accessor.type !== type || !allowedComponentTypes.includes(accessor.componentType)) {
      throw new Error(`Invalid accessor on attribute "${attribute}".`);
    }

    return getAccessorBuffer(this.buffers, this.bufferViews, accessor);
  }
}
