import { CalculateLensStretchScales } from './lens-optics';

import type { NavigationAxis } from './navigation-scrub-rules';

export interface LensFrame {
  readonly position_pixels: number;
  readonly stretch_ratio: number;
}

export interface LensFrameWriter {
  readonly WriteFrame: (lens_frame: LensFrame) => void;
  readonly ClearFrame: () => void;
}

interface LensElements {
  readonly track_element: HTMLElement;
  readonly lens_element: HTMLElement;
  readonly scene_element: HTMLElement;
}

const LENS_TRACK_SELECTOR = '[data-navigation-lens-track]';
const LENS_SELECTOR = '[data-navigation-lens]';
const LENS_SCENE_SELECTOR = '[data-navigation-lens-scene]';
const LENS_LIFT_PROPERTY = '--navigation-lens-lift';
const ZERO_LENGTH = '0px';

export function FindLensTrackElement(
  container_element: HTMLElement,
  axis: NavigationAxis
): HTMLElement | null {
  return container_element.querySelector<HTMLElement>(
    `${LENS_TRACK_SELECTOR}[data-axis='${axis}']`
  );
}

function FindLensElements(
  container_element: HTMLElement,
  axis: NavigationAxis
): LensElements | null {
  const track_element = FindLensTrackElement(container_element, axis);

  if (track_element === null) return null;

  const lens_element = track_element.querySelector<HTMLElement>(LENS_SELECTOR);
  const scene_element =
    track_element.querySelector<HTMLElement>(LENS_SCENE_SELECTOR);

  if (lens_element === null || scene_element === null) return null;

  return { track_element, lens_element, scene_element };
}

function FormatAxisPair(
  axis: NavigationAxis,
  main_axis_component: number | string,
  cross_axis_component: number | string
): string {
  return axis === 'x'
    ? `${main_axis_component} ${cross_axis_component}`
    : `${cross_axis_component} ${main_axis_component}`;
}

export function CreateLensFrameWriter(
  container_element: HTMLElement,
  axis: NavigationAxis,
  OnFrameWrite: (lens_frame: LensFrame) => void
): LensFrameWriter {
  let lens_elements: LensElements | null = null;

  const WriteFrame = (lens_frame: LensFrame) => {
    lens_elements ??= FindLensElements(container_element, axis);

    if (lens_elements === null) return;

    const { position_pixels, stretch_ratio } = lens_frame;
    const { track_element, lens_element, scene_element } = lens_elements;
    const { main_axis_scale, cross_axis_scale } =
      CalculateLensStretchScales(stretch_ratio);

    track_element.style.transitionProperty = LENS_LIFT_PROPERTY;
    track_element.style.translate = FormatAxisPair(
      axis,
      `${position_pixels}px`,
      ZERO_LENGTH
    );
    lens_element.style.scale = FormatAxisPair(
      axis,
      main_axis_scale,
      cross_axis_scale
    );
    scene_element.style.translate = FormatAxisPair(
      axis,
      `${-position_pixels / main_axis_scale}px`,
      ZERO_LENGTH
    );
    scene_element.style.scale = FormatAxisPair(
      axis,
      1 / main_axis_scale,
      1 / cross_axis_scale
    );
    OnFrameWrite(lens_frame);
  };

  const ClearFrame = () => {
    if (lens_elements === null) return;

    const { track_element, lens_element, scene_element } = lens_elements;

    track_element.style.transitionProperty = '';
    track_element.style.translate = '';
    lens_element.style.scale = '';
    scene_element.style.translate = '';
    scene_element.style.scale = '';
  };

  return { WriteFrame, ClearFrame };
}
