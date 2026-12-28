import type { Mesh } from ".";
import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../consts";
import type { TextureV3 } from "../texture";
import { type InstanceLayout, type VertexLayout } from "./shader";
import { ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export class PlaneInstance {
  private floats: Float32Array<ArrayBuffer>;
  private ints: Int32Array<ArrayBuffer>;

  constructor(buffer: ArrayBuffer, byteOffset: number = 0) {
    this.floats = new Float32Array(
      buffer,
      byteOffset,
      MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE,
    );
    this.ints = new Int32Array(
      buffer,
      byteOffset + FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE),
      1,
    );
  }

  static get byteLength(): number {
    return FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE) + INT_BYTE_SIZE;
  }

  static get defaultBuffer(): Uint8Array<ArrayBuffer> {
    const buffer = new Uint8Array(this.byteLength);
    const floats = new Float32Array(
      buffer.buffer,
      buffer.byteOffset,
      MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE,
    );
    const ints = new Int32Array(
      buffer.buffer,
      buffer.byteOffset + FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE),
      1,
    );

    const defaultTransform = GLM.mat4.create();
    floats.set(defaultTransform);

    const defaultColor = GLM.vec4.fromValues(1, 1, 1, 1);
    floats.set(defaultColor, defaultTransform.length);

    const defaultUV = GLM.vec4.fromValues(0, 0, 1, 1);
    floats.set(defaultUV, defaultTransform.length + defaultColor.length);

    const defaultTexture = -1;
    ints.set([defaultTexture]);

    return buffer;
  }

  set transform(transform: GLM.mat4) {
    this.floats.set(transform, 0);
  }

  set color(color: GLM.vec4) {
    this.floats.set(color, MAT4_FLOAT_SIZE);
  }

  set uv(uv: GLM.vec4) {
    this.floats.set(uv, MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE);
  }

  set texture(texture: number) {
    this.ints[0] = texture;
  }
}

export class PlaneMesh implements Mesh<PlaneInstance> {
  readonly instanceByteLength = PlaneInstance.byteLength;

  readonly vertexShader = `
  in vec3 a_vertex_position;

  in mat4 a_model;
  in vec4 a_color;
  in vec4 a_uv;
  in int a_selected_texture;

  uniform mat4 u_view;
  uniform mat4 u_projection;

  out vec4 v_color;
  out vec2 v_tex_coord;
  flat out int v_selected_texture;

  void main() {
    gl_Position = u_projection * u_view * a_model * vec4(a_vertex_position.xyz, 1.0);

    v_color = a_color;
    vec2 corner = a_vertex_position.xy + 0.5; // 0..1; use vec2(corner.x, 1.0 - corner.y) if the image is upside down
    v_tex_coord = a_uv.xy + corner * a_uv.zw;
    v_selected_texture = a_selected_texture;
  }
  `;

  readonly fragmentShader = `
  precision mediump float;
  precision mediump sampler2DArray;

  uniform sampler2DArray u_textures;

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

  readonly vertexAttributes = new Float32Array([
    0.5, 0.5, 0.0, 0.5, -0.5, 0.0, -0.5, -0.5, 0.0, -0.5, 0.5, 0.0,
  ]).buffer;

  readonly indices = new Uint32Array([3, 1, 0, 3, 2, 1]);

  readonly vertexLayout: VertexLayout = {
    byteStride: FLOAT_BYTE_SIZE * VEC3_FLOAT_SIZE,
    attributes: [
      {
        name: "a_vertex_position",
        size: VEC3_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: 0,
      },
    ],
  };

  readonly instanceLayout: InstanceLayout = {
    byteStride: this.instanceByteLength,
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
      {
        name: "a_uv",
        size: VEC4_FLOAT_SIZE,
        type: WebGL2RenderingContext.FLOAT,
        normalized: false,
        byteOffset: FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE),
      },
      {
        name: "a_selected_texture",
        size: 1,
        type: WebGL2RenderingContext.INT,
        normalized: false,
        byteOffset: FLOAT_BYTE_SIZE * (MAT4_FLOAT_SIZE + VEC4_FLOAT_SIZE + VEC4_FLOAT_SIZE),
      },
    ],
  };

  readonly textures: TextureV3[];

  constructor(textures: TextureV3[] = []) {
    this.textures = textures;
  }

  static withTextures(textures: TextureV3[]): PlaneMesh {
    return new PlaneMesh(textures);
  }

  get defaultInstanceBuffer(): Uint8Array<ArrayBuffer> {
    return PlaneInstance.defaultBuffer;
  }

  createInstanceFromBuffers(
    instanceBuffer: Uint8Array<ArrayBuffer>,
  ): Result<PlaneInstance, string> {
    return ok(new PlaneInstance(instanceBuffer.buffer, instanceBuffer.byteOffset));
  }
}
