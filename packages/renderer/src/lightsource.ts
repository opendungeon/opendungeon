import * as GLM from "gl-matrix";

export enum LightSourceType {
  Directional,
  Point,
}

export type DirectionalLightSource = {
  type: LightSourceType.Directional;
  direction: GLM.vec3;
  ambient: GLM.vec3;
  diffuse: GLM.vec3;
  specular: GLM.vec3;
};

export type PointLightSource = {
  type: LightSourceType.Point;
  position: GLM.vec3;
  constant: number;
  linear: number;
  quadratic: number;
  ambient: GLM.vec3;
  diffuse: GLM.vec3;
  specular: GLM.vec3;
};

export type LightSource = DirectionalLightSource | PointLightSource;
