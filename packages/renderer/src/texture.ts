import { error, ok, type Result } from "@opendungeon/result";

const CHANNEL_COUNT = 4;

export default class Texture {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array<ArrayBuffer>;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;

    const array = new Array<number>(width * height * CHANNEL_COUNT);
    array.fill(255);

    this.data = new Uint8Array(array);
  }
}

export class TextureV3 {
  private constructor(
    readonly data: HTMLImageElement | Uint8Array<ArrayBuffer>,
    readonly width: number,
    readonly height: number,
  ) {}

  static async fromUri(uri: string): Promise<TextureV3> {
    const image = new Image();
    image.src = uri;

    await new Promise((res, rej) => {
      image.addEventListener("load", res);
      image.addEventListener("error", rej);
      image.addEventListener("abort", rej);
    });

    return new TextureV3(image, image.width, image.height);
  }

  static fromPixels(
    width: number,
    height: number,
    rgba: Uint8Array<ArrayBuffer>,
  ): Result<TextureV3, string> {
    if (rgba.length !== width * height * CHANNEL_COUNT) {
      return error("Invalid pixel count.");
    }

    return ok(new TextureV3(rgba, width, height));
  }

  static async fromBuffer(
    buffer: Uint8Array<ArrayBuffer>,
    type: string = "image/jpeg",
  ): Promise<TextureV3> {
    const image = new Image();
    const blob = new Blob([buffer], { type });
    const load = new Promise((res, rej) => {
      image.onload = res;
      image.onerror = (reason) => {
        rej(reason);
      };
    });
    image.src = URL.createObjectURL(blob);
    await load;

    URL.revokeObjectURL(image.src);
    return new TextureV3(image, image.width, image.height);
  }
}
