import { vertex, fragment } from "./shaders/basic";
import { type Camera, OrthographicCamera, PerspectiveCamera } from "./src/camera";
import { Color } from "./src/color";
import {
  FLOAT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  TRS_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
} from "./src/consts";
import { type BatchRenderElement, BaseRenderElement, type RenderElement } from "./src/element";
import { DynamicModelInstance, DynamicModelMesh } from "./src/mesh/model/dynamic";
import { StaticModelInstance, StaticModelMesh } from "./src/mesh/model/static";
import { PlaneInstance, PlaneMesh } from "./src/mesh/plane";
import DynamicModel from "./src/model/dynamic";
import { getGLBChunks } from "./src/model/glb";
import { getGLTFModelParams } from "./src/model/gltf";
import ModelInstance from "./src/model/instance";
import StaticModel from "./src/model/static";
import Renderer from "./src/renderer";
import { Scene } from "./src/scene";
import Shader from "./src/shader";
import Texture, { TextureV3 } from "./src/texture";

export {
  FLOAT_BYTE_SIZE,
  MAT4_FLOAT_SIZE,
  TRS_SIZE,
  VEC2_FLOAT_SIZE,
  VEC3_FLOAT_SIZE,
  VEC4_FLOAT_SIZE,
  type BatchRenderElement,
  type Camera,
  type RenderElement,
  BaseRenderElement,
  Color,
  DynamicModel,
  DynamicModelInstance,
  DynamicModelMesh,
  ModelInstance,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneMesh,
  PlaneInstance,
  Renderer,
  Scene,
  Shader,
  StaticModel,
  StaticModelMesh,
  StaticModelInstance,
  TextureV3 as Texture,
  Texture as OldTexture,
  vertex as basicVertexShader,
  fragment as basicFragmentShader,
  getGLBChunks,
  getGLTFModelParams,
};
