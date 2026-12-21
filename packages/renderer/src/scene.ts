import type { Camera } from "./camera";
import type { Color } from "./color";
import { DenseSlotMap } from "./denseslotmap";
import type { LightSource } from "./lightsource";
import type { Mesh, MeshInstance, MeshInstanceConstructor } from "./mesh";
import { ShaderV2 } from "./mesh/shader";
import { error, ok, type Result } from "@opendungeon/result";

const MAX_MESH_COUNT = 100;
const MAX_INSTANCE_COUNT = 10_000;

export type MeshId = number;
export type InstanceId = number;

type MeshInstanceGroup<M extends Mesh = Mesh> = {
  mesh: M;
  shader: ShaderV2;
  instances: DenseSlotMap<MeshInstance<M>>;
};

export class Scene {
  private meshGroups: MeshInstanceGroup[];

  camera: Camera | undefined;
  lightSources: LightSource[];

  constructor(
    private gl: WebGL2RenderingContext,
    public backgroundColor: Color,
  ) {
    this.meshGroups = [];
    this.lightSources = [];

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  clear() {
    this.camera = undefined;
    this.lightSources = [];

    for (const { shader } of this.meshGroups.values()) {
      shader.destroy(this.gl);
    }
    this.meshGroups = [];
  }

  draw() {
    if (!this.camera) {
      console.warn("Draw issued with no camera set.");
      return;
    }

    this.gl.clearColor(
      this.backgroundColor.red,
      this.backgroundColor.green,
      this.backgroundColor.blue,
      this.backgroundColor.alpha,
    );
    this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);

    for (const group of this.meshGroups.values()) {
      if (group.instances.count < 1) {
        continue;
      }

      group.shader.use(this.gl);

      // set camera
      group.shader.setCamera(this.gl, this.camera);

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
    this.meshGroups.push({
      instances: new DenseSlotMap(mesh.instanceByteLength, MAX_INSTANCE_COUNT),
      shader: shaderResult.value,
      mesh,
    });

    return ok(meshId);
  }

  createMeshInstance<M extends Mesh>(
    meshId: MeshId,
  ): Result<{ instanceId: InstanceId; instance: MeshInstance<M> }, string> {
    const group = this.meshGroups.at(meshId) as MeshInstanceGroup<M>;
    if (group === undefined) {
      return error("Cannot create instance of an unregistered mesh.");
    }

    const result = group.instances.create(
      group.mesh.getInstanceConstructor() as MeshInstanceConstructor<M>,
    );
    if (!result.ok) {
      return result;
    }

    return ok({ instanceId: result.value.slotIndex, instance: result.value.element });
  }

  getMeshInstance<M extends Mesh>(
    meshId: MeshId,
    instanceId: InstanceId,
  ): Result<MeshInstance<M>, string> {
    const group = this.meshGroups.at(meshId) as MeshInstanceGroup<M>;
    if (group === undefined) {
      return error("Unknown mesh ID.");
    }

    return group.instances.get(
      group.mesh.getInstanceConstructor() as MeshInstanceConstructor<M>,
      instanceId,
    );
  }

  deleteMeshInstance(meshId: MeshId, instanceId: InstanceId): Result<void, string> {
    const group = this.meshGroups.at(meshId);
    if (group === undefined) {
      return error("Unknown mesh ID.");
    }

    return group.instances.delete(instanceId);
  }
}
