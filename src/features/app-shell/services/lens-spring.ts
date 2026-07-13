export interface LensSpringState {
  readonly value: number;
  readonly velocity_per_second: number;
}

export interface LensSpringConfig {
  readonly response_ms: number;
  readonly damping_ratio: number;
  readonly rest_distance: number;
  readonly rest_speed_per_second: number;
}

export const LENS_POSITION_SPRING: LensSpringConfig = Object.freeze({
  response_ms: 200,
  damping_ratio: 0.75,
  rest_distance: 0.25,
  rest_speed_per_second: 4
});

export const LENS_STRETCH_SPRING: LensSpringConfig = Object.freeze({
  response_ms: 600,
  damping_ratio: 0.48,
  rest_distance: 0.005,
  rest_speed_per_second: 0.05
});

const LENS_SETTLE_RESPONSE_MS = 300;
const LENS_SETTLE_DAMPING_RATIO = 0.65;

export const LENS_SETTLE_POSITION_SPRING: LensSpringConfig = Object.freeze({
  ...LENS_POSITION_SPRING,
  response_ms: LENS_SETTLE_RESPONSE_MS,
  damping_ratio: LENS_SETTLE_DAMPING_RATIO
});

export const LENS_SETTLE_STRETCH_SPRING: LensSpringConfig = Object.freeze({
  ...LENS_STRETCH_SPRING,
  response_ms: LENS_SETTLE_RESPONSE_MS,
  damping_ratio: LENS_SETTLE_DAMPING_RATIO
});

const MILLISECONDS_PER_SECOND = 1000;
const INTEGRATION_STEP_MS = 4;

export function CreateLensSpringState(value: number): LensSpringState {
  return { value, velocity_per_second: 0 };
}

function StepLensSpring(
  spring_state: LensSpringState,
  target_value: number,
  step_ms: number,
  spring_config: LensSpringConfig
): LensSpringState {
  const angular_frequency_per_second =
    (2 * Math.PI * MILLISECONDS_PER_SECOND) / spring_config.response_ms;
  const stiffness_per_second_squared = angular_frequency_per_second ** 2;
  const damping_per_second =
    2 * spring_config.damping_ratio * angular_frequency_per_second;
  const step_seconds = step_ms / MILLISECONDS_PER_SECOND;
  const acceleration_per_second_squared =
    -stiffness_per_second_squared * (spring_state.value - target_value) -
    damping_per_second * spring_state.velocity_per_second;
  const velocity_per_second =
    spring_state.velocity_per_second +
    acceleration_per_second_squared * step_seconds;
  const value = spring_state.value + velocity_per_second * step_seconds;

  return { value, velocity_per_second };
}

export function AdvanceLensSpring(
  spring_state: LensSpringState,
  target_value: number,
  elapsed_ms: number,
  spring_config: LensSpringConfig
): LensSpringState {
  if (!Number.isFinite(elapsed_ms) || elapsed_ms <= 0) return spring_state;

  let advanced_state = spring_state;
  let remaining_ms = elapsed_ms;

  while (remaining_ms > 0) {
    const step_ms = Math.min(INTEGRATION_STEP_MS, remaining_ms);

    advanced_state = StepLensSpring(
      advanced_state,
      target_value,
      step_ms,
      spring_config
    );
    remaining_ms -= step_ms;
  }

  const has_settled =
    Math.abs(advanced_state.value - target_value) <=
      spring_config.rest_distance &&
    Math.abs(advanced_state.velocity_per_second) <=
      spring_config.rest_speed_per_second;

  if (has_settled) return CreateLensSpringState(target_value);

  return advanced_state;
}

export function IsLensSpringAtRest(
  spring_state: LensSpringState,
  target_value: number
): boolean {
  return (
    spring_state.value === target_value &&
    spring_state.velocity_per_second === 0
  );
}
