<script lang="ts">
  import {
    Color,
    OrthographicCamera,
    PlaneInstance,
    PlaneMesh,
    Scene,
    Texture,
    type Camera,
  } from "@opendungeon/renderer";
  import { unwrap } from "@opendungeon/result";
  import { onMount } from "svelte";
  import * as GLM from "gl-matrix";

  let canvas = $state<HTMLCanvasElement>();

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

    const camera = new OrthographicCamera(canvas.width / canvas.height);
    camera.zoom = 1;

    const scene = new Scene(gl, new Color(0, 0, 0, 1));

    drawScene(scene, camera);
  });

  async function drawScene(scene: Scene, camera: Camera) {
    scene.camera = camera;

    const textures = await Promise.all([
      Texture.fromUri("/assets/textures/dirt.webp"),
      Texture.fromUri("/assets/textures/grass.webp"),
      Texture.fromUri("/assets/textures/water.webp"),
    ]).then((results) => results.map(unwrap));

    const plane = unwrap(scene.registerMesh(PlaneMesh.withTextures(textures)));

    const dirtRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane, PlaneInstance));
    dirtRect.instance.transform = GLM.mat4.create();
    dirtRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    dirtRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    dirtRect.instance.texture = 0;

    const grassRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane, PlaneInstance));
    const grassTransform = GLM.mat4.create();
    GLM.mat4.translate(grassTransform, grassTransform, GLM.vec3.fromValues(1, 0, 0));
    grassRect.instance.transform = grassTransform;
    grassRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    grassRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    grassRect.instance.texture = 1;

    const waterRect = unwrap(scene.createMeshInstance<PlaneMesh>(plane, PlaneInstance));
    const waterTransform = GLM.mat4.create();
    GLM.mat4.translate(waterTransform, waterTransform, GLM.vec3.fromValues(0, 1, 0));
    waterRect.instance.transform = waterTransform;
    waterRect.instance.color = GLM.vec4.fromValues(1, 1, 1, 1);
    waterRect.instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    waterRect.instance.texture = 2;

    scene.draw();
  }
</script>

<canvas bind:this={canvas}></canvas>
