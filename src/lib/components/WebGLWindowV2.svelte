<script lang="ts">
  import { MouseButton } from "#lib/controller.ts";
  import { Scene } from "@opendungeon/renderer";
  import { onMount } from "svelte";
  import type { HTMLCanvasAttributes } from "svelte/elements";

  const BUTTON_MASK: Record<number, number> = {
    [MouseButton.Left]: 1,
    [MouseButton.Right]: 2,
    [MouseButton.Middle]: 4,
  };

  type Props = {
    scene?: Scene;
    startTime?: number;
    draw: (time: number) => void;
    tick?: (time: number, dt: number) => void;
    ondbltap?: (event: KeyboardEvent) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    onkeyup?: (event: KeyboardEvent) => void;
    onleftmousedown?: (event: MouseEvent) => void;
    onmiddlemousedown?: (event: MouseEvent) => void;
    onrightmousedown?: (event: MouseEvent) => void;
    onleftmouseup?: (event: MouseEvent) => void;
    onmiddlemouseup?: (event: MouseEvent) => void;
    onrightmouseup?: (event: MouseEvent) => void;
    onpointermove?: (event: MouseEvent) => void;
  } & Omit<
    HTMLCanvasAttributes,
    | "onkeydown"
    | "onkeyup"
    | "onpointerdown"
    | "onmousedown"
    | "oncontextmenu"
    | "onpointerup"
    | "onmouseup"
    | "onpointermove"
  >;

  let {
    scene = $bindable(),
    startTime = Date.now() - performance.now(),
    draw,
    tick,
    ondbltap,
    onkeydown,
    onkeyup,
    onleftmousedown,
    onmiddlemousedown,
    onrightmousedown,
    onleftmouseup,
    onmiddlemouseup,
    onrightmouseup,
    onpointermove,
    ...props
  }: Props = $props();

  let canvas = $state<HTMLCanvasElement>();

  let frameHandle = -1;
  let lastFrameTime = 0;
  let lastPressKey: string | null = null;
  let lastPressTime = 0;

  onMount(() => {
    if (!canvas) {
      throw new Error("Missing canvas element.");
    }

    const ctx = canvas.getContext("webgl2");
    if (!ctx) {
      throw new Error("WebGL2 not supported by this browser.");
    }

    scene = new Scene(ctx, new Float32Array([0, 0, 0, 1]));
    loop();

    return () => {
      window.cancelAnimationFrame(frameHandle);
    };
  });

  function loop() {
    frameHandle = window.requestAnimationFrame((elapsed) => {
      const time = startTime + elapsed;
      const dt = time - lastFrameTime;
      tick?.(time, dt);
      scene?.draw();
      loop();
      lastFrameTime = time;
    });
  }

  function handleKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      target?.tagName === "INPUT" ||
      target?.tagName === "TEXTAREA" ||
      target?.isContentEditable
    ) {
      return;
    }

    const currentTime = Date.now();
    const delay = currentTime - lastPressTime;

    if (event.key === lastPressKey && delay < 250) {
      ondbltap?.(event);

      lastPressKey = null;
      lastPressTime = 0;
    } else {
      onkeydown?.(event);

      lastPressKey = event.key;
      lastPressTime = currentTime;
    }
  }

  function handleKeyUp(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      target?.tagName === "INPUT" ||
      target?.tagName === "TEXTAREA" ||
      target?.isContentEditable
    ) {
      return;
    }

    onkeyup?.(event);
  }

  function handleMouseDown(event: MouseEvent) {
    event.preventDefault();

    switch (event.button) {
      case MouseButton.Left:
        onleftmousedown?.(event);
        break;
      case MouseButton.Middle:
        onmiddlemousedown?.(event);
        break;
      case MouseButton.Right:
        onrightmousedown?.(event);
        break;
    }
  }

  function handleMouseUp(event: MouseEvent) {
    event.preventDefault();

    switch (event.button) {
      case MouseButton.Left:
        onleftmouseup?.(event);
        break;
      case MouseButton.Middle:
        onmiddlemouseup?.(event);
        break;
      case MouseButton.Right:
        onrightmouseup?.(event);
        break;
    }
  }

  function handleMouseMove(event: MouseEvent) {
    if (event.button === -1) {
      onpointermove?.(event);
    }
    const isPressed = (event.buttons & BUTTON_MASK[event.button]) !== 0;
    if (isPressed) handleMouseDown(event);
    else handleMouseUp(event);
  }
</script>

<svelte:window onkeydown={handleKeyDown} onkeyup={handleKeyUp} />

<canvas
  {...props}
  bind:this={canvas}
  onpointerdown={handleMouseDown}
  onmousedown={handleMouseDown}
  oncontextmenu={handleMouseDown}
  onpointerup={handleMouseUp}
  onpointermove={handleMouseMove}
></canvas>
