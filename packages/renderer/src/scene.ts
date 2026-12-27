import { OrthographicCamera, PerspectiveCamera, type Camera } from "./camera";
import { MAX_INSTANCE_COUNT, MAX_DYNAMIC_INSTANCE_COUNT, MAX_MESH_COUNT } from "./consts";
import { DenseSlotMap } from "./denseslotmap";
import type { LightSource } from "./lightsource";
import type { Mesh } from "./mesh";
import { PALETTE_BYTE_SIZE } from "./mesh/rig";
import { ShaderV2 } from "./mesh/shader";
import { error, ok, type Result } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export type MeshId = number;
export type InstanceId = number;

export type MeshInstanceGroup<M extends Mesh = Mesh> = {
  mesh: M;
  shader: ShaderV2;
  instances: DenseSlotMap;
  palettes?: DenseSlotMap;
};

export class Scene {
  private gl: WebGL2RenderingContext;
  private meshGroups: (MeshInstanceGroup | undefined)[];
  private _camera: Camera | undefined;

  lightSources: LightSource[];

  /**
   * Create a new scene on the given canvas.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {Float32Array} [backgroundColor=new Float32Array([0, 0, 0, 1])]
   *
   * @throws WebGL2 not supported by current environment.
   */
  constructor(
    private canvas: HTMLCanvasElement,
    public backgroundColor: Float32Array = new Float32Array([0, 0, 0, 1]),
  ) {
    this.meshGroups = [];
    this.lightSources = [];

    const gl = canvas.getContext("webgl2", { antialias: true });
    if (!gl) {
      throw new Error("WebGL2 not supported by current environment.");
    }

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.gl = gl;
  }

  get camera(): Camera | undefined {
    return this._camera;
  }

  get lookingAt(): { x: number; y: number } | undefined {
    if (!this._camera) {
      return undefined;
    }

    const cameraWorld = GLM.mat4.create();
    GLM.mat4.invert(cameraWorld, this._camera.view);

    const cameraTranslation = GLM.vec3.create();
    GLM.mat4.getTranslation(cameraTranslation, cameraWorld);

    const forward = GLM.vec3.fromValues(0, 0, -1);
    GLM.vec3.transformMat4(forward, forward, cameraWorld);
    GLM.vec3.sub(forward, forward, cameraTranslation);
    GLM.vec3.normalize(forward, forward);
    return this.getRayWorldIntersect(cameraTranslation, forward);
  }

  usePerspectiveCamera() {
    const aspectRatio = this.canvas.width / this.canvas.height;
    this._camera = new PerspectiveCamera(aspectRatio);
  }

  useOrthographicCamera() {
    const aspectRatio = this.canvas.width / this.canvas.height;
    this._camera = new OrthographicCamera(aspectRatio);
  }

  clear() {
    this._camera = undefined;
    this.lightSources = [];

    for (const group of this.meshGroups.values()) {
      if (group) {
        group.shader.destroy(this.gl);
      }
    }
    this.meshGroups = [];
  }

  draw() {
    if (!this._camera) {
      console.warn("Draw issued with no camera set.");
      return;
    }

    this.gl.clearColor(
      this.backgroundColor[0]!,
      this.backgroundColor[1]!,
      this.backgroundColor[2]!,
      this.backgroundColor[3]!,
    );
    this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);

    for (const group of this.meshGroups.values()) {
      if (!group || group.instances.count < 1) {
        continue;
      }

      group.shader.use(this.gl);
      if (group.palettes) {
        // TODO: only load the palettes that have changed (bufferSubData). this will get very expensive.
        group.shader.loadPaletteBuffer(this.gl, group.palettes.bytes);
      }

      // set camera
      group.shader.setCamera(this.gl, this._camera);

      // TODO: set light sources

      group.shader.loadInstanceBuffer(this.gl, group.instances.bytes);
      group.shader.drawInstances(this.gl, group.instances.count);
    }
  }

  registerMesh(mesh: Mesh): Result<MeshId, string> {
    if (this.meshGroups.length >= MAX_MESH_COUNT) {
      return error("Max mesh count exceeded.");
    }

    const shaderResult = ShaderV2.create(this.gl, mesh);
    if (!shaderResult.ok) {
      return shaderResult;
    }

    const meshId = this.meshGroups.length;
    const palettes = !mesh.rig
      ? undefined
      : new DenseSlotMap(PALETTE_BYTE_SIZE * mesh.rig.paletteSize, MAX_DYNAMIC_INSTANCE_COUNT);
    this.meshGroups.push({
      instances: new DenseSlotMap(
        mesh.instanceByteLength,
        mesh.rig ? MAX_DYNAMIC_INSTANCE_COUNT : MAX_INSTANCE_COUNT,
      ),
      shader: shaderResult.value,
      palettes,
      mesh,
    });

    return ok(meshId);
  }

  unregisterMesh(meshId: MeshId): Result<void, string> {
    const group = this.meshGroups.at(meshId);
    if (group === undefined) {
      return error("Cannot destroy an unregistered mesh.");
    }

    group.shader.destroy(this.gl);
    this.meshGroups[meshId] = undefined;

    return ok(undefined);
  }

  createMeshInstance<M extends Mesh>(meshId: MeshId): Result<number, string> {
    const group = this.meshGroups.at(meshId) as MeshInstanceGroup<M>;
    if (group === undefined) {
      return error("Cannot create instance of an unregistered mesh.");
    }

    const instanceBuffer = group.mesh.defaultInstanceBuffer;
    const result = group.instances.create(instanceBuffer);
    if (!result.ok) {
      return result;
    }

    if (group.palettes && group.mesh.rig) {
      const palette = group.mesh.rig.restPalette;
      const buffer = new Uint8Array(palette.buffer, palette.byteOffset, palette.byteLength);
      const jointsResult = group.palettes.create(buffer);
      if (!jointsResult.ok) {
        return jointsResult;
      }

      if (result.value !== jointsResult.value) {
        return error("Instance and joints buffers are out of sync.");
      }
    }

    return ok(result.value);
  }

  getMeshInstance<I>(meshId: MeshId, instanceId: InstanceId): Result<I, string> {
    const group = this.meshGroups.at(meshId) as MeshInstanceGroup<Mesh<I>>;
    if (group === undefined) {
      return error("Unknown mesh ID.");
    }

    const instanceBufferResult = group.instances.get(instanceId);
    if (!instanceBufferResult.ok) {
      return instanceBufferResult;
    }
    const instanceBuffer = instanceBufferResult.value;

    const jointsBufferResult = group.palettes?.get(instanceId);
    if (jointsBufferResult && !jointsBufferResult.ok) {
      return jointsBufferResult;
    }
    const paletteBuffer = !jointsBufferResult?.value
      ? undefined
      : new Float32Array(
          jointsBufferResult.value.buffer,
          jointsBufferResult.value.byteOffset,
          jointsBufferResult.value.byteLength / Float32Array.BYTES_PER_ELEMENT,
        );

    return group.mesh.createInstanceFromBuffers(instanceBuffer, paletteBuffer);
  }

  deleteAllMeshInstances(meshId: MeshId): Result<void, string> {
    const group = this.meshGroups.at(meshId);
    if (group === undefined) {
      return error("Unknown mesh ID.");
    }

    group.instances.clear();
    if (group.palettes) {
      group.palettes.clear();
    }

    return ok(undefined);
  }

  deleteMeshInstance(meshId: MeshId, instanceId: InstanceId): Result<void, string> {
    const group = this.meshGroups.at(meshId);
    if (group === undefined) {
      return error("Unknown mesh ID.");
    }

    if (group.palettes) {
      const result = group.palettes.delete(instanceId);
      if (!result.ok) {
        return result;
      }
    }

    return group.instances.delete(instanceId);
  }

  canvasCoordToWorldCoord({
    x,
    y,
  }: {
    x: number;
    y: number;
  }): Result<{ x: number; y: number }, string> {
    if (!this._camera) {
      return error("Camera required to convert coordinates.");
    }

    // normalized device coordinates, all values in [-1, 1]
    const ndcX = (x / this.gl.canvas.width) * 2 - 1;
    const ndcY = 1 - (y / this.gl.canvas.height) * 2;

    // get the inverse of the camera transform (view-projection)
    const viewProjection = GLM.mat4.create();
    GLM.mat4.multiply(viewProjection, this._camera.projection, this._camera.view);
    const inverseViewProjection = GLM.mat4.create();
    GLM.mat4.invert(inverseViewProjection, viewProjection);

    // unproject the near and far points on the ray through the pixel
    const nearNDC = GLM.vec4.fromValues(ndcX, ndcY, -1.0, 1.0);
    const farNDC = GLM.vec4.fromValues(ndcX, ndcY, 1.0, 1.0);

    const nearWorld = GLM.vec4.create();
    const farWorld = GLM.vec4.create();
    GLM.vec4.transformMat4(nearWorld, nearNDC, inverseViewProjection);
    GLM.vec4.transformMat4(farWorld, farNDC, inverseViewProjection);

    // perspective divide (no-op for orthographic since w == 1)
    for (let i = 0; i < 3; i++) {
      nearWorld[i]! /= nearWorld[3];
      farWorld[i]! /= farWorld[3];
    }

    // ray direction goes from the near point to the far point (per-pixel for perspective)
    const rayDirection = GLM.vec3.fromValues(
      farWorld[0] - nearWorld[0],
      farWorld[1] - nearWorld[1],
      farWorld[2] - nearWorld[2],
    );

    return ok(this.getRayWorldIntersect(nearWorld, rayDirection));
  }

  getRayWorldIntersect(point: GLM.vec3, ray: GLM.vec3): { x: number; y: number } {
    // intersect the ray with the z = 0 plane
    const t = -point[2] / ray[2];
    const x = point[0] + t * ray[0];
    const y = point[1] + t * ray[1];
    return { x, y };
  }

  worldCoordToCanvasCoord(x: number, y: number, z = 0): Result<{ x: number; y: number }, string> {
    if (!this._camera) {
      return error("Camera required to convert coordinates.");
    }

    const viewProjection = GLM.mat4.create();
    GLM.mat4.multiply(viewProjection, this._camera.projection, this._camera.view);

    // world -> clip space
    const clip = GLM.vec4.fromValues(x, y, z, 1.0);
    GLM.vec4.transformMat4(clip, clip, viewProjection);

    // perspective divide (no-op for orthographic since w == 1)
    const ndcX = clip[0] / clip[3];
    const ndcY = clip[1] / clip[3];

    // normalized device coordinates -> canvas pixels (inverse of canvasCoordToWorldCoord)
    return ok({
      x: ((ndcX + 1) / 2) * this.gl.canvas.width,
      y: ((1 - ndcY) / 2) * this.gl.canvas.height,
    });
  }
}
