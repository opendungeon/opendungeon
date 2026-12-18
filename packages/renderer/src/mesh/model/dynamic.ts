import type { Mesh } from "..";
import type { ElementConstructor } from "../../denseslotmap";
import type { InstanceLayout, VertexLayout } from "../shader";

export class DynamicModelInstance {
  static get byteLength(): number {
    return -1;
  }
}

export class DynamicModelMesh implements Mesh<DynamicModelInstance> {
  readonly instanceByteLength = DynamicModelInstance.byteLength;

  readonly vertexShader = `#version 300 es
  in vec3 a_vertex_position;
  in vec3 a_normal;
  in vec2 a_tex_coord;
  in vec4 a_color;
  in int a_selected_texture;
  in vec4 a_joint;
  in vec4 a_weight;

  in mat4 a_model;

  uniform mat4 u_view;
  uniform mat4 u_projection;
  uniform sampler2DArray u_skeletons;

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

  readonly fragmentShader = `#version 300 es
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

  readonly vertexLayout: VertexLayout = {};

  readonly instanceLayout: InstanceLayout = {};

  readonly additionalUniforms = ["u_skeletons"];

  constructor() {}

  getInstanceConstructor(): ElementConstructor<DynamicModelInstance> {
    return DynamicModelInstance;
  }
}
