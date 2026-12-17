<script lang="ts">
  import {
    Color,
    PerspectiveCamera,
    PlaneMesh,
    Scene,
    StaticModelMesh,
    Texture,
  } from "@opendungeon/renderer";
  import { unwrap } from "@opendungeon/result";
  import { onMount } from "svelte";
  import * as GLM from "gl-matrix";

  let canvas = $state<HTMLCanvasElement>();
  let scene: Scene;
  let crateMesh: number | undefined;
  let crate2: number | undefined;

  onMount(() => {
    if (!canvas) {
      console.error("canvas is undefined");
      return;
    }

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const gl = canvas.getContext("webgl2");
    if (!gl) {
      console.error("webgl2 unsupported");
      return;
    }

    const camera = new PerspectiveCamera(canvas.width / canvas.height);
    camera.zoom = 4;

    scene = new Scene(gl, new Color(0, 0, 0, 1));
    scene.camera = camera;

    drawScene();
  });

  async function drawScene() {
    const textures = await Promise.all([
      Texture.fromUri("/assets/textures/dirt.webp"),
      Texture.fromUri("/assets/textures/grass.webp"),
      Texture.fromUri("/assets/textures/water.webp"),
    ]).then((results) => results.map(unwrap));

    const plane = unwrap(scene.registerMesh(PlaneMesh.withTextures(textures)));

    const dirtRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane));
    dirtRect.instance.transform = GLM.mat4.create();
    dirtRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    dirtRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    dirtRect.instance.texture = 0;

    const grassRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane));
    const grassTransform = GLM.mat4.create();
    GLM.mat4.translate(grassTransform, grassTransform, GLM.vec3.fromValues(1, 0, 0));
    grassRect.instance.transform = grassTransform;
    grassRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    grassRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    grassRect.instance.texture = 1;

    const waterRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane));
    const waterTransform = GLM.mat4.create();
    GLM.mat4.translate(waterTransform, waterTransform, GLM.vec3.fromValues(0, 1, 0));
    waterRect.instance.transform = waterTransform;
    waterRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    waterRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    waterRect.instance.texture = 2;

    const gltf = unwrap(await StaticModelMesh.fromGLTF("/crate.gltf"));
    crateMesh = unwrap(scene.registerMesh(gltf));

    const crate1 = unwrap(scene.createMeshInstance<StaticModelMesh>(crateMesh));
    const crate1Transform = GLM.mat4.create();
    crate1.instance.transform = crate1Transform;

    const { instance, instanceId } = unwrap(scene.createMeshInstance<StaticModelMesh>(crateMesh));
    crate2 = instanceId;
    const crate2Transform = GLM.mat4.create();
    GLM.mat4.translate(crate2Transform, crate2Transform, GLM.vec3.fromValues(1, -1, 0));
    instance.transform = crate2Transform;

    scene.draw();
  }
</script>

<svelte:window
  onkeydown={(event) => {
    event.preventDefault();
    switch (event.key) {
      case " ":
        console.log("redrawing");
        scene.draw();
        break;
      case "Backspace":
        if (crateMesh !== undefined && crate2 !== undefined) {
          const result = scene.deleteMeshInstance(crateMesh, crate2);
          if (result.ok) {
            console.log("deleting");
            scene.draw();
          } else {
            console.warn("failed to delete: " + result.error);
          }
        }
        break;
    }
  }}
/>

<canvas bind:this={canvas}></canvas>
