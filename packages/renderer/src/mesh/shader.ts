import type { Mesh } from ".";
import type { Camera } from "../camera";
import { MAX_DYNAMIC_INSTANCE_COUNT, SAMPLER_SIZE } from "../consts";
import { sizeof } from "../utils";
import { error, ok, type Result } from "@opendungeon/result";

const BASE_UNIFORMS = ["u_view", "u_projection", "u_textures"] as const;

export type VertexAttribute = {
  name: string;
  size: number;
  type: GLenum;
  normalized: boolean;
  byteOffset: number;
};

export type VertexLayout = {
  byteStride: number;
  attributes: VertexAttribute[];
};

type InstanceAttribute = {
  name: string;
  size: number;
  type: GLenum;
  normalized: boolean;
  byteOffset: number;
  locations?: number; // defaults to 1
};

export type InstanceLayout = {
  byteStride: number;
  attributes: InstanceAttribute[];
};

export class ShaderV2 {
  private constructor(
    private program: WebGLProgram,
    private vertexArray: WebGLVertexArrayObject,
    private vertexBuffer: WebGLBuffer,
    private elementBuffer: WebGLBuffer,
    private instanceBuffer: WebGLBuffer,
    private elementCount: number,
    private uniforms: Record<string, WebGLUniformLocation>,
    private textureArray: WebGLTexture | undefined,
    private palette: WebGLTexture | undefined,
  ) {}

  static create(gl: WebGL2RenderingContext, mesh: Mesh): Result<ShaderV2, string> {
    gl.activeTexture(gl.TEXTURE0);

    const vertexShaderResult = compileShaderSource(gl, gl.VERTEX_SHADER, mesh.vertexShader);
    if (!vertexShaderResult.ok) {
      return vertexShaderResult;
    }
    const vertexShader = vertexShaderResult.value;

    const fragmentShaderResult = compileShaderSource(gl, gl.FRAGMENT_SHADER, mesh.fragmentShader);
    if (!fragmentShaderResult.ok) {
      return fragmentShaderResult;
    }
    const fragmentShader = fragmentShaderResult.value;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    const linkSuccessful = gl.getProgramParameter(program, gl.LINK_STATUS);
    if (!linkSuccessful) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return error(`Failed to link shader program: ${log}`);
    }

    // clean up now that the program has been linked
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    // setup buffers
    const vertexArray = gl.createVertexArray();
    const vertexBuffer = gl.createBuffer();
    const elementBuffer = gl.createBuffer();
    const instanceBuffer = gl.createBuffer();
    const elementCount = mesh.indices.length;

    gl.bindVertexArray(vertexArray); // MUST GO FIRST

    // bind vertex attributes
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertexAttributes, gl.STATIC_DRAW);

    // bind indices (instructs GL how to construct a shape from the vertices)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    for (let i = 0; i < mesh.vertexLayout.attributes.length; i++) {
      const attribute = mesh.vertexLayout.attributes[i]!;
      const location = gl.getAttribLocation(program, attribute.name);
      if (location === -1) {
        gl.deleteProgram(program);
        gl.deleteVertexArray(vertexArray);
        gl.deleteBuffer(vertexBuffer);
        gl.deleteBuffer(elementBuffer);
        gl.deleteBuffer(instanceBuffer);
        return error(`Failed to get attribute location for "${attribute.name}".`);
      }

      loadAttributePointer(
        gl,
        attribute.type,
        location,
        attribute.size,
        attribute.normalized,
        mesh.vertexLayout.byteStride,
        attribute.byteOffset,
      );
      gl.enableVertexAttribArray(location);
    }

    // bind instance layout
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);

    for (let i = 0; i < mesh.instanceLayout.attributes.length; i++) {
      const { name, size, type, normalized, byteOffset, ...attribute } =
        mesh.instanceLayout.attributes[i]!;
      const locations = attribute.locations ?? 1;

      const base = gl.getAttribLocation(program, name);
      if (base === -1) {
        gl.deleteProgram(program);
        gl.deleteVertexArray(vertexArray);
        gl.deleteBuffer(vertexBuffer);
        gl.deleteBuffer(elementBuffer);
        gl.deleteBuffer(instanceBuffer);
        return error(`Failed to get attribute location for "${name}".`);
      }

      for (let l = 0; l < locations; l++) {
        const location = base + l;
        const offset = byteOffset + l * size * sizeof(type);
        loadAttributePointer(
          gl,
          type,
          location,
          size,
          normalized,
          mesh.instanceLayout.byteStride,
          offset,
        );
        gl.enableVertexAttribArray(location);
        gl.vertexAttribDivisor(location, 1);
      }
    }

    // load uniforms
    const uniforms: Record<string, WebGLUniformLocation> = {};
    for (const uniform of [...BASE_UNIFORMS, ...(mesh.additionalUniforms ?? [])]) {
      const location = gl.getUniformLocation(program, uniform);
      if (location === null) {
        gl.deleteProgram(program);
        gl.deleteVertexArray(vertexArray);
        gl.deleteBuffer(vertexBuffer);
        gl.deleteBuffer(elementBuffer);
        gl.deleteBuffer(instanceBuffer);
        return error(`Failed to get uniform location for "${uniform}".`);
      }
      uniforms[uniform] = location;
    }

    // load textures
    let loadedTextureArray: WebGLTexture | undefined;
    if (mesh.textures.length >= 1) {
      const firstTexture = mesh.textures[0]!;
      const { width, height } = firstTexture;

      const textureArray = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, textureArray);

      const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, width, height, mesh.textures.length);

      for (let i = 0; i < mesh.textures.length; i++) {
        const texture = mesh.textures[i]!;
        if (texture.width !== width || texture.height !== height) {
          gl.deleteProgram(program);
          gl.deleteVertexArray(vertexArray);
          gl.deleteBuffer(vertexBuffer);
          gl.deleteBuffer(elementBuffer);
          gl.deleteBuffer(instanceBuffer);
          gl.deleteTexture(textureArray);
          return error("Cannot generate textures with differing dimensions.");
        }

        gl.texSubImage3D(
          gl.TEXTURE_2D_ARRAY,
          0,
          0,
          0,
          i,
          width,
          height,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          texture.data as Uint8Array,
        );
      }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);

      // repeat and nearest neighbor filtering
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      loadedTextureArray = textureArray;
    }

    // load palette
    let loadedPalette: WebGLTexture | undefined;
    if (mesh.rig) {
      const palette = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, palette);

      const width = SAMPLER_SIZE;
      const height = Math.ceil(
        (MAX_DYNAMIC_INSTANCE_COUNT * mesh.rig.paletteSize * 4) / SAMPLER_SIZE,
      );
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        width,
        height,
        0,
        gl.RGBA,
        gl.FLOAT,
        new Float32Array(width * height * 4),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      loadedPalette = palette;
    }

    return ok(
      new ShaderV2(
        program,
        vertexArray,
        vertexBuffer,
        elementBuffer,
        instanceBuffer,
        elementCount,
        uniforms,
        loadedTextureArray,
        loadedPalette,
      ),
    );
  }

  use(gl: WebGL2RenderingContext) {
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    if (this.textureArray !== undefined) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textureArray);
    }
  }

  loadInstanceBuffer(gl: WebGL2RenderingContext, buffer: Uint8Array<ArrayBuffer>) {
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.DYNAMIC_DRAW);
  }

  loadPaletteBuffer(gl: WebGL2RenderingContext, buffer: Uint8Array<ArrayBuffer>) {
    if (this.palette === undefined) {
      console.warn("Cannot load joint buffer onto a shader with no joints.");
      return;
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.palette);
    gl.uniform1i(this.uniforms["u_palettes"]!, 1);

    const joints = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4);
    const totalTexels = joints.length / 4;
    const width = SAMPLER_SIZE;
    const fullRows = Math.floor(totalTexels / width);
    const remainder = totalTexels % width;
    const rowFloats = fullRows * width * 4;

    if (fullRows > 0) {
      const height = fullRows;
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        width,
        height,
        gl.RGBA,
        gl.FLOAT,
        joints.subarray(0, rowFloats),
      );
    }

    if (remainder > 0) {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        fullRows,
        remainder,
        1,
        gl.RGBA,
        gl.FLOAT,
        joints.subarray(rowFloats, rowFloats + remainder * 4),
      );
    }
  }

  drawInstances(gl: WebGL2RenderingContext, count: number) {
    gl.drawElementsInstanced(gl.TRIANGLES, this.elementCount, gl.UNSIGNED_INT, 0, count);
  }

  destroy(gl: WebGL2RenderingContext) {
    gl.deleteTexture(this.palette ?? null);
    gl.deleteTexture(this.textureArray ?? null);
    gl.deleteVertexArray(this.vertexArray);
    gl.deleteBuffer(this.vertexBuffer);
    gl.deleteBuffer(this.elementBuffer);
    gl.deleteBuffer(this.instanceBuffer);
    gl.deleteProgram(this.program);
  }

  setCamera(gl: WebGL2RenderingContext, camera: Camera) {
    gl.uniformMatrix4fv(this.uniforms["u_view"]!, false, camera.view as Float32List);
    gl.uniformMatrix4fv(this.uniforms["u_projection"]!, false, camera.projection as Float32List);
  }
}

function compileShaderSource(
  gl: WebGL2RenderingContext,
  type: GLenum,
  source: string,
): Result<WebGLShader, string> {
  const header = "#version 300 es\n";

  const shader = gl.createShader(type);
  if (!shader) {
    return error("failed to create shader");
  }

  gl.shaderSource(shader, header + "\n" + source);
  gl.compileShader(shader);
  const success = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
  if (!success) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    return error(`failed to compile shader: ${log}`);
  }

  return ok(shader);
}

function loadAttributePointer(
  gl: WebGL2RenderingContext,
  type: number,
  location: number,
  size: number,
  normalized: boolean,
  byteStride: number,
  byteOffset: number,
) {
  switch (type) {
    case gl.INT:
    case gl.SHORT:
    case gl.BYTE:
    case gl.UNSIGNED_INT:
    case gl.UNSIGNED_SHORT:
    case gl.UNSIGNED_BYTE:
      gl.vertexAttribIPointer(location, size, type, byteStride, byteOffset);
      break;
    default:
      gl.vertexAttribPointer(location, size, type, normalized, byteStride, byteOffset);
      break;
  }
}
