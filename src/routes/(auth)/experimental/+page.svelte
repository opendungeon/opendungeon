<script lang="ts">
  import {
    Color,
    DynamicModelInstance,
    DynamicModelMesh,
    PerspectiveCamera,
    PlaneInstance,
    PlaneMesh,
    Scene,
    StaticModelInstance,
    StaticModelMesh,
    Texture,
  } from "@opendungeon/renderer";
  import { expect, unwrap } from "@opendungeon/result";
  import { onMount } from "svelte";
  import * as GLM from "gl-matrix";

  let canvas = $state<HTMLCanvasElement>();
  let scene: Scene;
  let crateMesh: number | undefined;
  let crate2Id: number | undefined;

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

    const plane = expect(
      scene.registerMesh(PlaneMesh.withTextures(textures)),
      "Failed to register plane mesh.",
    );

    const dirtRectId = expect(scene.createMeshInstance<PlaneMesh>(plane), "Failed to create dirt.");
    const dirtRect = unwrap(scene.getMeshInstance<PlaneInstance>(plane, dirtRectId));
    dirtRect.transform = GLM.mat4.create();
    dirtRect.color = GLM.vec4.fromValues(1, 1, 1, 1);
    dirtRect.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    dirtRect.texture = 0;

    const grassRectId = unwrap(scene.createMeshInstance<PlaneMesh>(plane));
    const grassRect = unwrap(scene.getMeshInstance<PlaneInstance>(plane, grassRectId));
    const grassTransform = GLM.mat4.create();
    GLM.mat4.translate(grassTransform, grassTransform, GLM.vec3.fromValues(1, 0, 0));
    grassRect.transform = grassTransform;
    grassRect.color = GLM.vec4.fromValues(1, 1, 1, 1);
    grassRect.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    grassRect.texture = 1;

    const waterRectId = unwrap(scene.createMeshInstance<PlaneMesh>(plane));
    const waterRect = unwrap(scene.getMeshInstance<PlaneInstance>(plane, waterRectId));
    const waterTransform = GLM.mat4.create();
    GLM.mat4.translate(waterTransform, waterTransform, GLM.vec3.fromValues(0, 1, 0));
    waterRect.transform = waterTransform;
    waterRect.color = GLM.vec4.fromValues(1, 1, 1, 1);
    waterRect.uv = GLM.vec4.fromValues(0, 0, 1, 1);
    waterRect.texture = 2;

    const gltf = unwrap(await StaticModelMesh.fromGLTF("/crate.gltf"));
    crateMesh = expect(scene.registerMesh(gltf), "Failed to register model mesh.");

    const crate1Id = expect(
      scene.createMeshInstance<StaticModelMesh>(crateMesh),
      "Failed to create crate 1.",
    );
    const crate1 = unwrap(scene.getMeshInstance<StaticModelInstance>(crateMesh, crate1Id));
    const crate1Transform = GLM.mat4.create();
    crate1.transform = crate1Transform;

    crate2Id = expect(
      scene.createMeshInstance<StaticModelMesh>(crateMesh),
      "Failed to create crate 2.",
    );
    const crate2 = unwrap(scene.getMeshInstance<StaticModelInstance>(crateMesh, crate2Id));
    const crate2Transform = GLM.mat4.create();
    GLM.mat4.translate(crate2Transform, crate2Transform, GLM.vec3.fromValues(1, -1, 0));
    crate2.transform = crate2Transform;

    const dynamic = unwrap(await DynamicModelMesh.fromGLTF("/human.male.gltf"));
    const humanMesh = expect(scene.registerMesh(dynamic), "Failed to register human mesh.");
    const humanId = expect(scene.createMeshInstance(humanMesh), "Failed to create human instance.");
    const human = unwrap(scene.getMeshInstance<DynamicModelInstance>(humanMesh, humanId));
    human.applyAnimation("Run", 0.1);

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
        if (crateMesh !== undefined && crate2Id !== undefined) {
          const result = scene.deleteMeshInstance(crateMesh, crate2Id);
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
