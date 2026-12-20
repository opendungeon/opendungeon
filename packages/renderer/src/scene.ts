import type { Camera } from "./camera";
import type { Color } from "./color";
import { MAX_INSTANCE_COUNT, MAX_DYNAMIC_INSTANCE_COUNT, MAX_MESH_COUNT } from "./consts";
import { DenseSlotMap } from "./denseslotmap";
import type { LightSource } from "./lightsource";
import type { Mesh } from "./mesh";
import { PALETTE_BYTE_SIZE } from "./mesh/rig";
import { ShaderV2 } from "./mesh/shader";
import { error, ok, type Result } from "@opendungeon/result";

export type MeshId = number;
export type InstanceId = number;

export type MeshInstanceGroup<M extends Mesh = Mesh> = {
  mesh: M;
  shader: ShaderV2;
  instances: DenseSlotMap;
  palettes?: DenseSlotMap;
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
      if (group.palettes) {
        // TODO: only load the palettes that have changed (bufferSubData). this will get very expensive.
        group.shader.loadPaletteBuffer(this.gl, group.palettes.bytes);
      }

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
}
