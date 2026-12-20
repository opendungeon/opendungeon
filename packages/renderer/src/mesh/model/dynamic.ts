import type { Mesh } from "..";
import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  SAMPLER_SIZE,
  UNSIGNED_SHORT_BYTE_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import { DYNAMIC_ATTRIBUTES_BYTE_LENGTH, GLTFLoader } from "../../loader/gltf";
import type { Animation } from "../../loader/gltf/types";
import { sizeOfType } from "../../loader/gltf/utils";
import { clamp } from "../../model/utils";
import type { TextureV3 } from "../../texture";
import type { InstanceLayout, VertexLayout } from "../shader";
import { Skeleton } from "./skeleton";
import { error, ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export class DynamicModelInstance {
  private floats: Float32Array<ArrayBuffer>;
  private skeleton: Skeleton;
  private _animations: Record<string, Animation>;

  constructor(
    buffer: ArrayBuffer,
    byteOffset: number,
    skeleton: Skeleton,
    animations: Record<string, Animation>,
  ) {
    this.floats = new Float32Array(buffer, byteOffset, MAT4_FLOAT_SIZE);
    this.skeleton = skeleton;
    this._animations = animations;
  }

  static get byteLength(): number {
    return FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE;
  }

  static get defaultBuffer(): Uint8Array<ArrayBuffer> {
    const buffer = new Float32Array(MAT4_FLOAT_SIZE);
    buffer.set(GLM.mat4.create());
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }

  get animations(): Record<string, { duration: number }> {
    return this._animations;
  }

  set transform(transform: GLM.mat4) {
    this.floats.set(transform);
  }
}

export class DynamicModelMesh implements Mesh<DynamicModelInstance> {
  readonly instanceByteLength = DynamicModelInstance.byteLength;

  readonly vertexShader: string;
  readonly fragmentShader = `
  precision mediump float;
  precision mediump sampler2DArray;

  uniform sampler2DArray u_textures;

  in vec3 v_normal;
  in vec4 v_color;
  in vec2 v_tex_coord;
  flat in int v_selected_texture;

  out vec4 frag_color;

  void main() {
    if (v_selected_texture < 0) {
      frag_color = v_color;
    } else {
      frag_color = texture(u_textures, vec3(v_tex_coord, float(v_selected_texture))) * v_color;
    }
  }
  `;

  readonly vertexLayout: VertexLayout = {
    byteStride: DYNAMIC_ATTRIBUTES_BYTE_LENGTH,
    attributes: [
      {
        name: "a_vertex_position",
        size: VEC3_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: 0,
      },
      {
        name: "a_normal",
        size: VEC3_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: true,
        byteOffset: FLOAT_BYTE_SIZE * VEC3_FLOAT_SIZE,
      },
      {
        name: "a_tex_coord",
        size: VEC2_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE),
      },
      {
        name: "a_color",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE),
      },
      {
        name: "a_selected_texture",
        size: 1,
        type: WebGL2RenderingContext.INT,
        normalized: false,
        byteOffset:
          FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE),
      },
      {
        name: "a_joint",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.UNSIGNED_SHORT,
        normalized: false,
        byteOffset:
          FLOAT_BYTE_SIZE *
            (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
          INT_BYTE_SIZE,
      },
      {
        name: "a_weight",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset:
          FLOAT_BYTE_SIZE *
            (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
          INT_BYTE_SIZE +
          UNSIGNED_SHORT_BYTE_SIZE * VEC4_FLOAT_SIZE,
      },
    ],
  };

  readonly instanceLayout: InstanceLayout = {
    byteStride: FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE,
    attributes: [
      {
        name: "a_model",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: 0,
        locations: 4,
      },
    ],
  };

  readonly additionalUniforms = ["u_joints"];

  private constructor(
    readonly vertexAttributes: ArrayBuffer,
    readonly indices: Uint32Array<ArrayBuffer>,
    readonly textures: TextureV3[],
    readonly skeleton: Skeleton,
    readonly animations: Record<string, Animation>,
  ) {
    this.vertexShader = `
    #define joint_count ${skeleton.jointCount}
    #define sampler_size ${SAMPLER_SIZE}

    precision highp sampler2D;
    precision highp float;

    in vec3 a_vertex_position;
    in vec3 a_normal;
    in vec2 a_tex_coord;
    in vec4 a_color;
    in int a_selected_texture;
    in uvec4 a_joint;
    in vec4 a_weight;

    in mat4 a_model;

    uniform mat4 u_view;
    uniform mat4 u_projection;
    uniform sampler2D u_joints;

    out vec3 v_normal;
    out vec4 v_color;
    out vec2 v_tex_coord;
    flat out int v_selected_texture;

    mat4 get_joint(int joint_index) {
      int joint_offset = gl_InstanceID * joint_count + joint_index;
      int texel_offset = joint_offset * 4;
      mat4 joint;
      for (int col = 0; col < 4; col++) {
        int texel_index = texel_offset + col;
        ivec2 texel_coord = ivec2(texel_index % sampler_size, texel_index / sampler_size);
        joint[col] = texelFetch(u_joints, texel_coord, 0);
      }
      return joint;
    }

    void main() {
      mat4 j0 = get_joint(int(a_joint.x));
      mat4 j1 = get_joint(int(a_joint.y));
      mat4 j2 = get_joint(int(a_joint.z));
      mat4 j3 = get_joint(int(a_joint.w));

      mat4 skin_matrix = a_weight.x * j0
        + a_weight.y * j1
        + a_weight.z * j2
        + a_weight.w * j3;

      gl_Position = u_projection * u_view * a_model * skin_matrix * vec4(a_vertex_position.xyz, 1.0);
      v_normal = mat3(skin_matrix) * a_normal;

      v_color = a_color;
      v_tex_coord = a_tex_coord;
      v_selected_texture = a_selected_texture;
    }
    `;
  }

  static async fromGLTF(uri: string): Promise<Result<DynamicModelMesh, string>> {
    const loaderResult = await GLTFLoader.fromURI(uri);
    if (!loaderResult.ok) {
      return loaderResult;
    }
    const loader = loaderResult.value;

    const vertexAttributesResult = loader.getDynamicAttributes();
    if (!vertexAttributesResult.ok) {
      return vertexAttributesResult;
    }
    const { vertexAttributes, indices } = vertexAttributesResult.value;

    const skeleton = loader.getBaseSkeleton();
    if (!skeleton.ok || !skeleton.value) {
      return error("Dynamic mesh is missing a required skeleton.");
    }

    const animations = loader.getAnimations();
    if (!animations.ok) {
      return animations;
    }

    return ok(
      new DynamicModelMesh(
        vertexAttributes,
        indices,
        loader.textures,
        skeleton.value,
        animations.value,
      ),
    );
  }

  get defaultInstanceBuffer(): Uint8Array<ArrayBuffer> {
    return DynamicModelInstance.defaultBuffer;
  }

  createInstanceFromBuffers(
    instanceBuffer: Uint8Array<ArrayBuffer>,
    jointsBuffer?: Uint8Array<ArrayBuffer>,
  ): Result<DynamicModelInstance, string> {
    if (!jointsBuffer) {
      return error("Dynamic models require a joints buffer.");
    }

    const skeleton = new Skeleton(
      jointsBuffer.buffer,
      jointsBuffer.byteOffset,
      jointsBuffer.byteLength,
    );
    const instance = new DynamicModelInstance(
      instanceBuffer.buffer,
      instanceBuffer.byteOffset,
      skeleton,
      this.animations,
    );
    return ok(instance);
  }
}
