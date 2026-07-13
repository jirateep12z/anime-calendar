export interface LensSpringState {
  readonly position_pixels: number;
  readonly velocity_pixels_per_second: number;
}

const LENS_SPRING_RESPONSE_MS = 200;
const LENS_SPRING_DAMPING_RATIO = 0.75;
const MILLISECONDS_PER_SECOND = 1000;
const ANGULAR_FREQUENCY_PER_SECOND =
  (2 * Math.PI * MILLISECONDS_PER_SECOND) / LENS_SPRING_RESPONSE_MS;
const STIFFNESS_PER_SECOND_SQUARED = ANGULAR_FREQUENCY_PER_SECOND ** 2;
const DAMPING_PER_SECOND =
  2 * LENS_SPRING_DAMPING_RATIO * ANGULAR_FREQUENCY_PER_SECOND;
const INTEGRATION_STEP_MS = 4;
const REST_DISTANCE_PIXELS = 0.25;
const REST_SPEED_PIXELS_PER_SECOND = 4;

export function CreateLensSpringState(
  position_pixels: number
): LensSpringState {
  return { position_pixels, velocity_pixels_per_second: 0 };
}

function StepLensSpring(
  spring_state: LensSpringState,
  target_position_pixels: number,
  step_ms: number
): LensSpringState {
  const step_seconds = step_ms / MILLISECONDS_PER_SECOND;
  const acceleration_pixels_per_second_squared =
    -STIFFNESS_PER_SECOND_SQUARED *
      (spring_state.position_pixels - target_position_pixels) -
    DAMPING_PER_SECOND * spring_state.velocity_pixels_per_second;
  const velocity_pixels_per_second =
    spring_state.velocity_pixels_per_second +
    acceleration_pixels_per_second_squared * step_seconds;
  const position_pixels =
    spring_state.position_pixels + velocity_pixels_per_second * step_seconds;

  return { position_pixels, velocity_pixels_per_second };
}

export function AdvanceLensSpring(
  spring_state: LensSpringState,
  target_position_pixels: number,
  elapsed_ms: number
): LensSpringState {
  if (!Number.isFinite(elapsed_ms) || elapsed_ms <= 0) return spring_state;

  let advanced_state = spring_state;
  let remaining_ms = elapsed_ms;

  while (remaining_ms > 0) {
    const step_ms = Math.min(INTEGRATION_STEP_MS, remaining_ms);

    advanced_state = StepLensSpring(
      advanced_state,
      target_position_pixels,
      step_ms
    );
    remaining_ms -= step_ms;
  }

  const has_settled =
    Math.abs(advanced_state.position_pixels - target_position_pixels) <=
      REST_DISTANCE_PIXELS &&
    Math.abs(advanced_state.velocity_pixels_per_second) <=
      REST_SPEED_PIXELS_PER_SECOND;

  if (has_settled) return CreateLensSpringState(target_position_pixels);

  return advanced_state;
}

export function IsLensSpringAtRest(
  spring_state: LensSpringState,
  target_position_pixels: number
): boolean {
  return (
    spring_state.position_pixels === target_position_pixels &&
    spring_state.velocity_pixels_per_second === 0
  );
}
