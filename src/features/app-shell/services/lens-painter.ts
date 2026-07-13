import { NAVIGATION_LENS_EXPANSION_PIXELS } from '../constants/app-bottom-nav-layout';
import { CalculateLensStretchScales } from './lens-optics';
import { LENS_CORNER_COUNT, StartLensProgram } from './lens-program';
import { LENS_OVERSCAN_PIXELS } from './lens-refraction';
import { CreateLensScene, HasPaintableIcons } from './lens-scene';

import type { LensFrame } from './lens-frame-writer';
import type { LensProgram } from './lens-program';
import type { LensScene, LensSize } from './lens-scene';
import type { NavigationAxis } from './navigation-scrub-rules';

export interface LensPainter {
  readonly LoadScene: () => boolean;
  readonly MoveLens: (lens_frame: LensFrame) => void;
  readonly PaintLens: () => number;
}

const LENS_LIFT_PROPERTY = '--navigation-lens-lift';
const CONTEXT_OPTIONS: Readonly<WebGLContextAttributes> = Object.freeze({
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false
});
const RESTING_LENS_FRAME: LensFrame = Object.freeze({
  position_pixels: 0,
  stretch_ratio: 0
});

function CalculateLensAreaSize(track_size: LensSize, lift: number): LensSize {
  const area_margin =
    2 * (NAVIGATION_LENS_EXPANSION_PIXELS * lift + LENS_OVERSCAN_PIXELS);

  return {
    width: track_size.width + area_margin,
    height: track_size.height + area_margin
  };
}

function ResizeLensCanvas(
  canvas: HTMLCanvasElement,
  lens_scene: LensScene,
  pixel_ratio: number
) {
  const canvas_size = CalculateLensAreaSize(lens_scene.track_size, 1);
  const pixel_width = Math.ceil(canvas_size.width * pixel_ratio);
  const pixel_height = Math.ceil(canvas_size.height * pixel_ratio);

  if (canvas.width !== pixel_width) canvas.width = pixel_width;
  if (canvas.height !== pixel_height) canvas.height = pixel_height;

  canvas.style.width = `${pixel_width / pixel_ratio}px`;
  canvas.style.height = `${pixel_height / pixel_ratio}px`;
}

function WriteSceneUniforms(
  gl: WebGLRenderingContext,
  uniform_locations: LensProgram['uniform_locations'],
  lens_scene: LensScene,
  pixel_ratio: number
) {
  const { scene_size, track_size, track_radius } = lens_scene;
  const expansion = NAVIGATION_LENS_EXPANSION_PIXELS;
  const is_horizontal = lens_scene.axis === 'x';

  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  gl.uniform1i(uniform_locations.u_items, 0);
  gl.uniform1f(uniform_locations.u_pixel_ratio, pixel_ratio);
  gl.uniform2f(
    uniform_locations.u_canvas_size,
    gl.canvas.width / pixel_ratio,
    gl.canvas.height / pixel_ratio
  );
  gl.uniform2f(
    uniform_locations.u_lens_half_size,
    track_size.width / 2 + expansion,
    track_size.height / 2 + expansion
  );
  gl.uniform1f(uniform_locations.u_lens_radius, track_radius + expansion);
  gl.uniform2f(
    uniform_locations.u_scene_size,
    scene_size.width,
    scene_size.height
  );
  gl.uniform2f(
    uniform_locations.u_main_axis,
    is_horizontal ? 1 : 0,
    is_horizontal ? 0 : 1
  );
  gl.uniform1f(uniform_locations.u_slot_start, lens_scene.slot_start);
  gl.uniform1f(uniform_locations.u_slot_size, lens_scene.slot_size);
  gl.uniform1f(uniform_locations.u_last_slot_index, lens_scene.slot_count - 1);
  gl.uniform1f(uniform_locations.u_nav_radius, lens_scene.nav_radius);
  gl.uniform3f(
    uniform_locations.u_background_color,
    ...lens_scene.background_color
  );
  gl.uniform3f(uniform_locations.u_border_color, ...lens_scene.border_color);
  gl.uniform3f(uniform_locations.u_card_color, ...lens_scene.card_color);
  gl.uniform3f(uniform_locations.u_resting_color, ...lens_scene.resting_color);
}

function WriteFrameUniforms(
  gl: WebGLRenderingContext,
  uniform_locations: LensProgram['uniform_locations'],
  lens_scene: LensScene,
  lens_frame: LensFrame,
  lift: number
) {
  const { scene_size, track_size, magnification } = lens_scene;
  const { main_axis_scale, cross_axis_scale } = CalculateLensStretchScales(
    lens_frame.stretch_ratio
  );
  const main_center =
    lens_scene.slot_start +
    lens_scene.slot_size / 2 +
    lens_frame.position_pixels;
  const lifted_area = CalculateLensAreaSize(track_size, lift);
  const full_area = CalculateLensAreaSize(track_size, 1);

  if (lens_scene.axis === 'x') {
    gl.uniform2f(
      uniform_locations.u_lens_center,
      main_center,
      scene_size.height / 2
    );
    gl.uniform2f(
      uniform_locations.u_lens_scale,
      main_axis_scale,
      cross_axis_scale
    );
  } else {
    gl.uniform2f(
      uniform_locations.u_lens_center,
      scene_size.width / 2,
      main_center
    );
    gl.uniform2f(
      uniform_locations.u_lens_scale,
      cross_axis_scale,
      main_axis_scale
    );
  }

  gl.uniform2f(
    uniform_locations.u_map_stretch,
    lifted_area.width / full_area.width,
    lifted_area.height / full_area.height
  );
  gl.uniform1f(
    uniform_locations.u_item_shrink,
    (1 + magnification) / (1 + magnification * lift)
  );
  gl.uniform1f(uniform_locations.u_bar_inset, lens_scene.bar_edge_inset * lift);
  gl.uniform1f(
    uniform_locations.u_resting_opacity,
    Math.min(Math.max(1 - lift, 0), 1)
  );
}

function CreateLensPainter(
  gl: WebGLRenderingContext,
  lens_program: LensProgram,
  canvas: HTMLCanvasElement,
  track_element: HTMLElement,
  axis: NavigationAxis
): LensPainter {
  const { uniform_locations } = lens_program;
  const track_style = getComputedStyle(track_element);
  let lens_scene: LensScene | null = null;
  let latest_lens_frame = RESTING_LENS_FRAME;

  const LoadScene = () => {
    const pixel_ratio = window.devicePixelRatio;

    lens_scene = CreateLensScene(track_element, axis, pixel_ratio);

    if (lens_scene === null) return false;

    ResizeLensCanvas(canvas, lens_scene, pixel_ratio);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      lens_scene.items_canvas
    );
    WriteSceneUniforms(gl, uniform_locations, lens_scene, pixel_ratio);

    return true;
  };

  const PaintLens = () => {
    const lift = parseFloat(track_style.getPropertyValue(LENS_LIFT_PROPERTY));

    if (lens_scene === null) return lift;

    WriteFrameUniforms(
      gl,
      uniform_locations,
      lens_scene,
      latest_lens_frame,
      lift
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, LENS_CORNER_COUNT);

    return lift;
  };

  const MoveLens = (lens_frame: LensFrame) => {
    latest_lens_frame = lens_frame;
    PaintLens();
  };

  return { LoadScene, MoveLens, PaintLens };
}

export function RequestLensPainter(
  canvas: HTMLCanvasElement,
  track_element: HTMLElement,
  axis: NavigationAxis,
  OnSettle: (lens_painter: LensPainter | null) => void
): () => void {
  const gl = HasPaintableIcons(track_element)
    ? canvas.getContext('webgl', CONTEXT_OPTIONS)
    : null;
  const pending_program =
    gl === null || gl.isContextLost() ? null : StartLensProgram(gl);

  if (gl === null || pending_program === null) {
    OnSettle(null);

    return () => {};
  }

  let frame_id: number | null = null;

  const SettleWhenLinked = () => {
    if (!pending_program.HasLinked()) {
      frame_id = window.requestAnimationFrame(SettleWhenLinked);

      return;
    }

    frame_id = null;

    const lens_program = pending_program.Activate();

    OnSettle(
      lens_program === null
        ? null
        : CreateLensPainter(gl, lens_program, canvas, track_element, axis)
    );
  };

  SettleWhenLinked();

  return () => {
    if (frame_id !== null) window.cancelAnimationFrame(frame_id);

    pending_program.Dispose();
  };
}
