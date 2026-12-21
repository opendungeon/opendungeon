import type Shader from "../shader.js";
import * as GLM from "gl-matrix";

export type GLTFVec3 = [number, number, number];

export type GLTFVec4 = [number, number, number, number];

export type GLTFMatrix = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export enum GLTFComponentType {
  SignedByte = 5120,
  UnsignedByte = 5121,
  SignedShort = 5122,
  UnsignedShort = 5123,
  UnsignedInt = 5125,
  Float = 5126,
}

export type GLTFType = "SCALAR" | "VEC2" | "VEC3" | "VEC4" | "MAT2" | "MAT3" | "MAT4";

export type GLTFMeshAttribute =
  | "POSITION"
  | "NORMAL"
  | "TANGENT"
  | `TEXCOORD_${number}`
  | `COLOR_${number}`
  | `JOINTS_${number}`
  | `WEIGHTS_${number}`;

export enum GLTFPrimitiveMode {
  Points = 0,
  Lines = 1,
  LineLoop = 2,
  LineStrip = 3,
  Triangles = 4,
  TriangleStrip = 5,
  TriangleFan = 6,
}

export enum GLTFViewTarget {
  ArrayBuffer = 34962,
  ElementArrayBuffer = 34963,
}

export type GLTFAccessor = {
  bufferView: number;
  byteOffset?: number;
  componentType: GLTFComponentType;
  count: number;
  max: number[];
  min: number[];
  type: GLTFType;
  sparse: {
    count: number;
    indices: {
      bufferView: number;
      byteOffset: 0;
      componentType: GLTFComponentType;
    };
    values: { bufferView: number; byteOffset: number };
  };
};

export type GLTFAnimationChannel = {
  sampler: number;
  target: {
    node: number;
    path: "rotation" | "scale" | "translation" | "weights";
  };
};

type AnimationInterpolation = "LINEAR" | "STEP";

export type GLTFAnimationSampler = {
  input: number;
  interpolation: AnimationInterpolation;
  output: number;
};

export type GLTFAnimation = {
  name?: string;
  channels: GLTFAnimationChannel[];
  samplers: GLTFAnimationSampler[];
};

export type GLTFBuffer = { byteLength: number; uri?: string };

export type GLTFBufferView = {
  buffer: number;
  byteLength: number;
  byteOffset?: number;
  byteStride?: number;
  target?: GLTFViewTarget;
};

export type GLTFImage = {
  bufferView?: number;
  mimeType?: string;
  uri?: string;
};

export type GLTFPrimitive = {
  attributes: Record<GLTFMeshAttribute, number>;
  indices?: number;
  material?: number;
  mode?: GLTFPrimitiveMode;
};

export type GLTFAlphaMode = "OPAQUE" | "MASK" | "BLEND";

export type GLTFMaterial = {
  name: string;
  alphaMode?: GLTFAlphaMode;
  alphaCutoff?: number;
  doubleSided?: boolean;
  pbrMetallicRoughness?: {
    metallicFactor: number;
    roughnessFactor: number;
    baseColorFactor?: GLTFVec4;
    baseColorTexture?: {
      index: number;
      texCoord?: number;
    };
  };
};

export type GLTFMesh = {
  primitives: GLTFPrimitive[];
};

export type GLTFNode = {
  name: string;
  mesh?: number;
  children?: number[];
  camera?: number;
  matrix?: GLTFMatrix;
  rotation?: GLTFVec4;
  scale?: GLTFVec3;
  skin?: number;
  translation?: GLTFVec3;
};

export type GLTFSampler = {
  magFilter?: number;
  minFilter?: number;
  wrapS?: number;
  wrapT?: number;
};

export type GLTFScene = {
  name: string;
  nodes: number[];
};

export type GLTFSkin = {
  inverseBindMatrices: number;
  joints: number[];
  skeleton?: number;
};

export type GLTFTexture = { sampler?: number; source: number; name: string };

export type GLTFObject = {
  accessors: GLTFAccessor[];
  animations?: GLTFAnimation[];
  asset: { version: string; generator: string; copyright: string };
  buffers: GLTFBuffer[];
  bufferViews: GLTFBufferView[];
  images: GLTFImage[];
  materials?: GLTFMaterial[];
  meshes: GLTFMesh[];
  nodes: GLTFNode[];
  samplers: GLTFSampler[];
  scene: number;
  scenes: GLTFScene[];
  skins?: GLTFSkin[];
  textures?: GLTFTexture[];
};

export type Animation = {
  duration: number;
  channels: {
    node: number;
    interpolation: AnimationInterpolation;
    path: "rotation" | "scale" | "translation" | "weights";
    times: { min: number[]; max: number[]; buffer: Float32Array };
    values: { componentType: GLTFComponentType; type: GLTFType; buffer: Float32Array };
  }[];
};

type AlphaMode = "OPAQUE" | "MASK" | "BLEND";

export type Material = {
  name?: string;
  baseColorFactor: GLM.vec4;
  baseColorTexture?: number;
  alphaMode: AlphaMode;
  alphaCutoff: number;
  doubleSided: boolean;
};

export type Primitive = {
  vertexArray: WebGLVertexArrayObject;
  drawMode: GLenum;
  indices: {
    count: number;
    componentType: GLTFComponentType;
    byteOffset?: number;
  };
  material?: number;
};

export type Mesh = {
  primitives: Primitive[];
};

export type Node = {
  globalTransform: number;
  trsOffset: number;
  children: number[];
  mesh?: number;
  skin?: number;
};

export type Skin = {
  inverseBindMatrices: Float32Array;
  joints: number[];
};

export type ModelParameters = {
  shader: Shader;
  buffers: WebGLBuffer[];
  materials: Material[];
  meshes: Mesh[];
  textures: WebGLTexture[];
  nodes: Node[];
  roots: number[];

  // specific to dynamic models
  animations?: Record<string, Animation>;
  skins?: Skin[];
  trsTransforms?: Float32Array;
  nodeLookup?: Record<string, number>;

  // specific to static models
  transforms?: Float32Array;
  instanceBuffer?: WebGLBuffer;
};
