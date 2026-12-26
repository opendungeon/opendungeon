import type { Mesh } from "..";
import {
  FLOAT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import { GLTFLoader, STATIC_ATTRIBUTES_BYTE_LENGTH } from "../../loader/gltf";
import { TextureV3 } from "../../texture";
import { type InstanceLayout, type VertexLayout } from "../shader";
import { error, ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export class StaticModelInstance {
  private floats: Float32Array<ArrayBuffer>;

  constructor(buffer: ArrayBuffer, byteOffset: number = 0) {
    this.floats = new Float32Array(buffer, byteOffset, MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE);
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

  set transform(transform: GLM.mat4) {
    this.floats.set(transform);
  }

  set color(color: Float32Array<ArrayBuffer>) {
    this.floats.set(color, MAT4_FLOAT_SIZE);
  }
}

export class StaticModelMesh implements Mesh<StaticModelInstance> {
  readonly instanceByteLength = StaticModelInstance.byteLength;

  readonly vertexShader = `
  in vec3 a_vertex_position;
  in vec3 a_normal;
  in vec2 a_tex_coord;
  in vec4 a_base_color;
  in int a_selected_texture;

  in mat4 a_model;
  in vec4 a_color;

  uniform mat4 u_view;
  uniform mat4 u_projection;

  out vec3 v_normal;
  out vec4 v_color;
  out vec2 v_tex_coord;
  flat out int v_selected_texture;

  void main() {
    gl_Position = u_projection * u_view * a_model * vec4(a_vertex_position.xyz, 1.0);

    v_color = a_color.a >= 0.0 ? a_color : a_base_color;
    v_normal = a_normal;
    v_tex_coord = a_tex_coord;
    v_selected_texture = a_selected_texture;
  }
  `;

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
    byteStride: STATIC_ATTRIBUTES_BYTE_LENGTH,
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

  private constructor(
    readonly vertexAttributes: ArrayBuffer,
    readonly indices: Uint32Array<ArrayBuffer>,
    readonly textures: TextureV3[],
  ) {}

  static async fromGLTF(uri: string): Promise<Result<StaticModelMesh, string>> {
    try {
      const loader = await GLTFLoader.fromURI(uri);
      const { vertexAttributes, indices } = loader.getStaticAttributes();
      return ok(new StaticModelMesh(vertexAttributes, indices, loader.textures));
    } catch (e) {
      if (e instanceof Error) {
        return error(e.message);
      }
      return error("Unknown error occurred");
    }
  }

  get defaultInstanceBuffer(): Uint8Array<ArrayBuffer> {
    return StaticModelInstance.defaultBuffer;
  }

  createInstanceFromBuffers(
    instanceBuffer: Uint8Array<ArrayBuffer>,
  ): Result<StaticModelInstance, string> {
    return ok(new StaticModelInstance(instanceBuffer.buffer, instanceBuffer.byteOffset));
  }
}
