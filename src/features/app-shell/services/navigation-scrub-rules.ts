export const SCRUB_HOLD_DELAY_MS = 210;
export const SCRUB_MOVE_THRESHOLD_PIXELS = 9;
export const NATIVE_CLICK_SUPPRESSION_WINDOW_MS = 600;
export const SCRUB_OVERSHOOT_LIMIT_PIXELS = 9;

const RUBBER_BAND_COEFFICIENT = 0.55;

const EMPTY_CENTERS_MESSAGE = 'item_center_positions_pixels must not be empty';

export type NavigationAxis = 'x' | 'y';

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface NativeClickSnapshot {
  readonly is_trusted: boolean;
  readonly click_detail: number;
  readonly click_time_stamp_ms: number;
}

function AssertHasCenters(item_center_positions_pixels: readonly number[]) {
  if (item_center_positions_pixels.length === 0) {
    throw new RangeError(EMPTY_CENTERS_MESSAGE);
  }
}

export function FindNearestNavigationIndex(
  pointer_position_pixels: number,
  item_center_positions_pixels: readonly number[]
): number {
  AssertHasCenters(item_center_positions_pixels);

  let nearest_index = 0;
  let nearest_distance_pixels = Number.POSITIVE_INFINITY;

  item_center_positions_pixels.forEach((center_position_pixels, item_index) => {
    const distance_pixels = Math.abs(
      pointer_position_pixels - center_position_pixels
    );

    if (distance_pixels < nearest_distance_pixels) {
      nearest_index = item_index;
      nearest_distance_pixels = distance_pixels;
    }
  });

  return nearest_index;
}

export function ClampToNavigationRange(
  pointer_position_pixels: number,
  item_center_positions_pixels: readonly number[]
): number {
  AssertHasCenters(item_center_positions_pixels);

  const first_center_pixels = item_center_positions_pixels[0];
  const last_center_pixels =
    item_center_positions_pixels[item_center_positions_pixels.length - 1];

  return Math.min(
    Math.max(pointer_position_pixels, first_center_pixels),
    last_center_pixels
  );
}

function CalculateRubberBandDistance(
  overflow_distance_pixels: number,
  limit_pixels: number
): number {
  return (
    limit_pixels *
    (1 -
      1 /
        ((overflow_distance_pixels * RUBBER_BAND_COEFFICIENT) / limit_pixels +
          1))
  );
}

export function ApplyNavigationRubberBand(
  pointer_position_pixels: number,
  item_center_positions_pixels: readonly number[],
  limit_pixels: number = SCRUB_OVERSHOOT_LIMIT_PIXELS
): number {
  const clamped_position_pixels = ClampToNavigationRange(
    pointer_position_pixels,
    item_center_positions_pixels
  );
  const overflow_pixels = pointer_position_pixels - clamped_position_pixels;

  if (overflow_pixels === 0 || limit_pixels <= 0) {
    return clamped_position_pixels;
  }

  return (
    clamped_position_pixels +
    Math.sign(overflow_pixels) *
      CalculateRubberBandDistance(Math.abs(overflow_pixels), limit_pixels)
  );
}

export function HasPassedScrubMoveThreshold(
  start_point: ScreenPoint,
  current_point: ScreenPoint
): boolean {
  const moved_distance_pixels = Math.hypot(
    current_point.x - start_point.x,
    current_point.y - start_point.y
  );

  return moved_distance_pixels >= SCRUB_MOVE_THRESHOLD_PIXELS;
}

export function ShouldSuppressNativeClick(
  click_snapshot: NativeClickSnapshot,
  scrub_release_time_stamp_ms: number | null
): boolean {
  if (scrub_release_time_stamp_ms === null) return false;
  if (!click_snapshot.is_trusted) return false;
  if (click_snapshot.click_detail <= 0) return false;

  const elapsed_since_release_ms =
    click_snapshot.click_time_stamp_ms - scrub_release_time_stamp_ms;

  return (
    elapsed_since_release_ms >= 0 &&
    elapsed_since_release_ms <= NATIVE_CLICK_SUPPRESSION_WINDOW_MS
  );
}
