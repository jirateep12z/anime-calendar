const FULL_STRETCH_SPEED_PIXELS_PER_SECOND = 1000;
const MAX_STRETCH_RATIO = 1.1;
const STRETCH_MAIN_AXIS_GROWTH = 0.18;
const STRETCH_CROSS_AXIS_SHRINKAGE = 0.29;
const REBOUND_MAIN_AXIS_SHRINKAGE = 0.16;
const REBOUND_CROSS_AXIS_GROWTH = 0.18;
const REBOUND_SATURATION_RATIO = 0.05;

export interface LensStretchScales {
  readonly main_axis_scale: number;
  readonly cross_axis_scale: number;
}

const RESTING_STRETCH_SCALES: LensStretchScales = Object.freeze({
  main_axis_scale: 1,
  cross_axis_scale: 1
});

export function CalculateLensStretchScales(
  stretch_ratio: number
): LensStretchScales {
  if (!Number.isFinite(stretch_ratio)) return RESTING_STRETCH_SCALES;

  if (stretch_ratio < 0) {
    const rebound_ratio = Math.tanh(-stretch_ratio / REBOUND_SATURATION_RATIO);

    return {
      main_axis_scale: 1 - REBOUND_MAIN_AXIS_SHRINKAGE * rebound_ratio,
      cross_axis_scale: 1 + REBOUND_CROSS_AXIS_GROWTH * rebound_ratio
    };
  }

  const limited_stretch_ratio = Math.min(stretch_ratio, MAX_STRETCH_RATIO);

  return {
    main_axis_scale: 1 + STRETCH_MAIN_AXIS_GROWTH * limited_stretch_ratio,
    cross_axis_scale: 1 - STRETCH_CROSS_AXIS_SHRINKAGE * limited_stretch_ratio
  };
}

export function CalculateLensStretchTarget(
  velocity_pixels_per_second: number
): number {
  if (!Number.isFinite(velocity_pixels_per_second)) return 0;

  return Math.min(
    Math.abs(velocity_pixels_per_second) / FULL_STRETCH_SPEED_PIXELS_PER_SECOND,
    1
  );
}
