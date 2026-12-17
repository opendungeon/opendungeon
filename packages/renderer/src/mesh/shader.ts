import type { Mesh } from ".";
import type { Camera } from "../camera";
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
  ) {}

  static create(gl: WebGL2RenderingContext, mesh: Mesh): Result<ShaderV2, string> {
    const vertexShader = compileShaderSource(gl, gl.VERTEX_SHADER, mesh.vertexShader);
    const fragmentShader = compileShaderSource(gl, gl.FRAGMENT_SHADER, mesh.fragmentShader);

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    const linkSuccessful = gl.getProgramParameter(program, gl.LINK_STATUS);
    if (!linkSuccessful) {
      const log = gl.getProgramInfoLog(program);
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
        return error(`Failed to get attribute location for "${attribute.name}".`);
      }

      // TODO: this switch should probably be a helper since it happens for the instance attributes as well
      switch (attribute.type) {
        case gl.INT:
        case gl.UNSIGNED_INT:
        case gl.SHORT:
        case gl.UNSIGNED_SHORT:
          gl.vertexAttribIPointer(
            location,
            attribute.size,
            attribute.type,
            mesh.vertexLayout.byteStride,
            attribute.byteOffset,
          );
          break;
        default:
          gl.vertexAttribPointer(
            location,
            attribute.size,
            attribute.type,
            attribute.normalized,
            mesh.vertexLayout.byteStride,
            attribute.byteOffset,
          );
          break;
      }
      gl.enableVertexAttribArray(location);
    }

    // bind instance layout if exists
    let instanceSize = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);

    for (let i = 0; i < mesh.instanceLayout.attributes.length; i++) {
      const { name, size, type, normalized, byteOffset, ...attribute } =
        mesh.instanceLayout.attributes[i]!;
      const locations = attribute.locations ?? 1;

      instanceSize += size * locations;

      const base = gl.getAttribLocation(program, name);
      if (base === -1) {
        return error(`Failed to get attribute location for "${name}".`);
      }

      for (let l = 0; l < locations; l++) {
        switch (type) {
          case gl.INT:
          case gl.UNSIGNED_INT:
          case gl.SHORT:
          case gl.UNSIGNED_SHORT:
            gl.vertexAttribIPointer(
              base + l,
              size,
              type,
              mesh.instanceLayout.byteStride,
              byteOffset + l * size * sizeof(type),
            );
            break;
          default:
            gl.vertexAttribPointer(
              base + l,
              size,
              type,
              normalized,
              mesh.instanceLayout.byteStride,
              byteOffset + l * size * sizeof(type),
            );
            break;
        }
        gl.enableVertexAttribArray(base + l);
        gl.vertexAttribDivisor(base + l, 1);
      }
    }

    // load uniforms
    const uniforms: Record<string, WebGLUniformLocation> = {};
    for (const uniform of [...BASE_UNIFORMS, ...(mesh.additionalUniforms ?? [])]) {
      const location = gl.getUniformLocation(program, uniform);
      if (location === null) {
        return error(`Failed to get uniform location for "${uniform}".`);
      }
      uniforms[uniform] = location;
    }

    // gen textures
    const textureArray =
      mesh.textures.length < 1
        ? undefined
        : (() => {
            const firstTexture = mesh.textures[0]!;
            const { width, height } = firstTexture;

            const textureArray = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, textureArray);

            const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
            gl.texStorage3D(
              gl.TEXTURE_2D_ARRAY,
              levels,
              gl.RGBA8,
              width,
              height,
              mesh.textures.length,
            );

            for (let i = 0; i < mesh.textures.length; i++) {
              const texture = mesh.textures[i]!;
              if (texture.width !== width || texture.height !== height) {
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

            return textureArray;
          })();

    return ok(
      new ShaderV2(
        program,
        vertexArray,
        vertexBuffer,
        elementBuffer,
        instanceBuffer,
        elementCount,
        uniforms,
        textureArray,
      ),
    );
  }

  use(gl: WebGL2RenderingContext) {
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    if (this.textureArray) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textureArray);
    }
  }

  loadInstanceBuffer(gl: WebGL2RenderingContext, buffer: Uint8Array<ArrayBuffer>) {
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.DYNAMIC_DRAW);
  }

  drawInstances(gl: WebGL2RenderingContext, count: number) {
    gl.drawElementsInstanced(gl.TRIANGLES, this.elementCount, gl.UNSIGNED_SHORT, 0, count);
  }

  destroy(gl: WebGL2RenderingContext) {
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
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("failed to create shader");
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
  if (!ok) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`failed to compile shader: ${log}`);
  }

  return shader;
}
