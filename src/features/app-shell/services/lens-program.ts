import {
  LENS_CORNER_ATTRIBUTE,
  LENS_FRAGMENT_SHADER,
  LENS_UNIFORM_NAMES,
  LENS_VERTEX_SHADER
} from './lens-shader';

import type { LensUniformName } from './lens-shader';

export interface LensProgram {
  readonly uniform_locations: Readonly<
    Record<LensUniformName, WebGLUniformLocation | null>
  >;
}

export interface PendingLensProgram {
  readonly HasLinked: () => boolean;
  readonly Activate: () => LensProgram | null;
  readonly Dispose: () => void;
}

const PARALLEL_COMPILE_EXTENSION = 'KHR_parallel_shader_compile';
const CANVAS_CORNERS = Object.freeze([-1, -1, 1, -1, -1, 1, 1, 1]);
const COORDINATES_PER_CORNER = 2;

export const LENS_CORNER_COUNT = CANVAS_CORNERS.length / COORDINATES_PER_CORNER;

function AttachShader(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  shader_type: number,
  shader_source: string
): boolean {
  const shader = gl.createShader(shader_type);

  if (shader === null) return false;

  gl.shaderSource(shader, shader_source);
  gl.compileShader(shader);
  gl.attachShader(program, shader);
  gl.deleteShader(shader);

  return true;
}

function BindCanvasCorners(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  corner_buffer: WebGLBuffer
) {
  const corner_location = gl.getAttribLocation(program, LENS_CORNER_ATTRIBUTE);

  gl.bindBuffer(gl.ARRAY_BUFFER, corner_buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array(CANVAS_CORNERS),
    gl.STATIC_DRAW
  );
  gl.enableVertexAttribArray(corner_location);
  gl.vertexAttribPointer(
    corner_location,
    COORDINATES_PER_CORNER,
    gl.FLOAT,
    false,
    0,
    0
  );
}

function BindItemsTexture(
  gl: WebGLRenderingContext,
  items_texture: WebGLTexture
) {
  gl.bindTexture(gl.TEXTURE_2D, items_texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
}

export function StartLensProgram(
  gl: WebGLRenderingContext
): PendingLensProgram | null {
  const program = gl.createProgram();
  const corner_buffer = gl.createBuffer();
  const items_texture = gl.createTexture();

  if (program === null || corner_buffer === null || items_texture === null) {
    return null;
  }

  const has_attached_shaders =
    AttachShader(gl, program, gl.VERTEX_SHADER, LENS_VERTEX_SHADER) &&
    AttachShader(gl, program, gl.FRAGMENT_SHADER, LENS_FRAGMENT_SHADER);

  if (!has_attached_shaders) return null;

  const parallel_compile = gl.getExtension(PARALLEL_COMPILE_EXTENSION);

  gl.linkProgram(program);

  const HasLinked = () =>
    parallel_compile === null ||
    gl.isContextLost() ||
    gl.getProgramParameter(program, parallel_compile.COMPLETION_STATUS_KHR) ===
      true;

  const Activate = () => {
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;

    gl.useProgram(program);
    BindCanvasCorners(gl, program, corner_buffer);
    BindItemsTexture(gl, items_texture);

    return {
      uniform_locations: Object.fromEntries(
        LENS_UNIFORM_NAMES.map(uniform_name => [
          uniform_name,
          gl.getUniformLocation(program, uniform_name)
        ])
      ) as LensProgram['uniform_locations']
    };
  };

  const Dispose = () => {
    gl.deleteTexture(items_texture);
    gl.deleteBuffer(corner_buffer);
    gl.deleteProgram(program);
  };

  return { HasLinked, Activate, Dispose };
}
