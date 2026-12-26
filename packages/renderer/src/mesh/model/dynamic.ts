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
import type { TextureV3 } from "../../texture";
import type { Rig } from "../rig";
import type { InstanceLayout, VertexLayout } from "../shader";
import { error, ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export class DynamicModelInstance {
  private floats: Float32Array<ArrayBuffer>;
  private paletteBuffer: Float32Array<ArrayBuffer>;
  private rig: Rig;

  constructor(
    buffer: ArrayBuffer,
    byteOffset: number,
    paletteBuffer: Float32Array<ArrayBuffer>,
    rig: Rig,
  ) {
    this.floats = new Float32Array(buffer, byteOffset, MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE);
    this.paletteBuffer = paletteBuffer;
    this.rig = rig;
  }

  static get byteLength(): number {
    return FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE);
  }

  static get defaultBuffer(): Uint8Array<ArrayBuffer> {
    const buffer = new Float32Array(MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE);

    const transform = GLM.mat4.create();
    buffer.set(transform);

    const color = new Float32Array([0, 0, 0, -1]);
    buffer.set(color, transform.length);

    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }

  get animations(): Record<string, { duration: number }> {
    return this.rig.animations;
  }

  set transform(transform: GLM.mat4) {
    this.floats.set(transform);
  }

  set color(color: Float32Array<ArrayBuffer>) {
    this.floats.set(color, MAT4_FLOAT_SIZE);
  }

  pose(animation: string, t: number = 0) {
    this.rig.pose(this.paletteBuffer, animation, t);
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
        name: "a_base_color",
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
    byteStride: FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE),
    attributes: [
      {
        name: "a_model",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: 0,
        locations: 4,
      },
      {
        name: "a_color",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE,
      },
    ],
  };

  readonly additionalUniforms = ["u_palettes"];

  private constructor(
    readonly vertexAttributes: ArrayBuffer,
    readonly indices: Uint32Array<ArrayBuffer>,
    readonly textures: TextureV3[],
    readonly rig: Rig,
  ) {
    this.vertexShader = `
    #define palette_count ${rig.paletteNodes.length}
    #define sampler_size ${SAMPLER_SIZE}

    precision highp sampler2D;
    precision highp float;

    in vec3 a_vertex_position;
    in vec3 a_normal;
    in vec2 a_tex_coord;
    in vec4 a_base_color;
    in int a_selected_texture;
    in uvec4 a_joint;
    in vec4 a_weight;

    in mat4 a_model;
    in vec4 a_color;

    uniform mat4 u_view;
    uniform mat4 u_projection;
    uniform sampler2D u_palettes;

    out vec3 v_normal;
    out vec4 v_color;
    out vec2 v_tex_coord;
    flat out int v_selected_texture;

    mat4 get_palette(int palette_index) {
      int palette_offset = gl_InstanceID * palette_count + palette_index;
      int texel_offset = palette_offset * 4;
      mat4 palette;
      for (int col = 0; col < 4; col++) {
        int texel_index = texel_offset + col;
        ivec2 texel_coord = ivec2(texel_index % sampler_size, texel_index / sampler_size);
        palette[col] = texelFetch(u_palettes, texel_coord, 0);
      }
      return palette;
    }

    void main() {
      mat4 j0 = get_palette(int(a_joint.x));
      mat4 j1 = get_palette(int(a_joint.y));
      mat4 j2 = get_palette(int(a_joint.z));
      mat4 j3 = get_palette(int(a_joint.w));

      mat4 skin_matrix = a_weight.x * j0
        + a_weight.y * j1
        + a_weight.z * j2
        + a_weight.w * j3;

      gl_Position = u_projection * u_view * a_model * skin_matrix * vec4(a_vertex_position.xyz, 1.0);
      v_normal = mat3(skin_matrix) * a_normal;

      v_color = a_color.a >= 0.0 ? a_color : a_base_color;
      v_tex_coord = a_tex_coord;
      v_selected_texture = a_selected_texture;
    }
    `;
  }

  static async fromGLTF(uri: string): Promise<Result<DynamicModelMesh, string>> {
    try {
      const loader = await GLTFLoader.fromURI(uri);
      const { vertexAttributes, indices } = loader.getDynamicAttributes();
      const rig = loader.getBaseRig();
      return ok(new DynamicModelMesh(vertexAttributes, indices, loader.textures, rig));
    } catch (e) {
      if (e instanceof Error) {
        return error(e.message);
      }
      return error("Unknown error occurred");
    }
  }

  get defaultInstanceBuffer(): Uint8Array<ArrayBuffer> {
    return DynamicModelInstance.defaultBuffer;
  }

  createInstanceFromBuffers(
    instanceBuffer: Uint8Array<ArrayBuffer>,
    paletteBuffer?: Float32Array<ArrayBuffer>,
  ): Result<DynamicModelInstance, string> {
    if (!paletteBuffer) {
      return error("Dynamic models require a palette buffer.");
    }

    const instance = new DynamicModelInstance(
      instanceBuffer.buffer,
      instanceBuffer.byteOffset,
      paletteBuffer,
      this.rig,
    );
    return ok(instance);
  }
}
