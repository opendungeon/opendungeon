import type { Mesh } from "..";
import {
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "../../consts";
import type { ElementConstructor } from "../../denseslotmap";
import { GLTFLoader } from "../../loader/gltf";
import { TextureV3 } from "../../texture";
import { type InstanceLayout, type VertexLayout } from "../shader";
import { ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

const vertexShaderTemplate = `#version 300 es
in vec3 a_vertex_position;
in vec3 a_normal;
in vec2 a_tex_coord;
in vec4 a_color;
in int a_selected_texture;

in mat4 a_model;

uniform mat4 u_view;
uniform mat4 u_projection;

out vec3 v_normal;
out vec4 v_color;
out vec2 v_tex_coord;
flat out int v_selected_texture;

void main() {
  gl_Position = u_projection * u_view * a_model * vec4(a_vertex_position.xyz, 1.0);
  v_color = a_color;

  v_normal = a_normal;
  v_tex_coord = a_tex_coord;
  v_selected_texture = a_selected_texture;
}
`;
const fragmentShaderTemplate = `#version 300 es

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

export class StaticModelInstance {
  private floats: Float32Array<ArrayBuffer>;
  static get byteLength(): number {
    return FLOAT_BYTE_SIZE * MAT4_FLOAT_SIZE;
  }

  constructor(buffer: ArrayBuffer, byteOffset: number = 0) {
    this.floats = new Float32Array(buffer, byteOffset, MAT4_FLOAT_SIZE);
  }

  set transform(transform: GLM.mat4) {
    this.floats.set(transform);
  }
}

export class StaticModelMesh implements Mesh<StaticModelInstance> {
  readonly instanceByteLength = StaticModelInstance.byteLength;

  readonly vertexLayout: VertexLayout = {
    byteStride:
      FLOAT_BYTE_SIZE * (VEC3_FLOAT_SIZE + VEC3_FLOAT_SIZE + VEC2_FLOAT_SIZE + VEC4_FLOAT_SIZE) +
      INT_BYTE_SIZE,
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

  private constructor(
    readonly vertexShader: string,
    readonly fragmentShader: string,
    readonly vertexAttributes: ArrayBuffer,
    readonly indices: Uint32Array<ArrayBuffer>,
    readonly textures: TextureV3[],
  ) {}

  static async fromGLTF(uri: string): Promise<Result<StaticModelMesh, string>> {
    const loaderResult = await GLTFLoader.fromURI(uri);
    if (!loaderResult.ok) {
      return loaderResult;
    }
    const loader = loaderResult.value;

    const vertexAttributesResult = loader.getStaticAttributes();
    if (!vertexAttributesResult.ok) {
      return vertexAttributesResult;
    }
    const { vertexAttributes, indices } = vertexAttributesResult.value;

    return ok(
      new StaticModelMesh(
        vertexShaderTemplate,
        fragmentShaderTemplate,
        vertexAttributes,
        indices,
        loader.textures,
      ),
    );
  }

  getInstanceConstructor(): ElementConstructor<StaticModelInstance> {
    return StaticModelInstance;
  }
}
