export type LensColorChannel = 'red' | 'green' | 'blue';

export interface LensShape {
  readonly width_pixels: number;
  readonly height_pixels: number;
  readonly radius_pixels: number;
  readonly filter_area_width_ratio: number;
  readonly filter_area_height_ratio: number;
}

export interface LensRefractionMap {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
}

interface LensEdgeSample {
  readonly depth_pixels: number;
  readonly inward_x: number;
  readonly inward_y: number;
}

export const LENS_COLOR_CHANNELS: readonly LensColorChannel[] = Object.freeze([
  'red',
  'green',
  'blue'
]);
export const LENS_OVERSCAN_PIXELS = 3;
export const LENS_FILTER_AREA_MAIN_RATIO = 5;
export const LENS_FILTER_AREA_CROSS_RATIO = 1.25;

export const RIM_BEND_PIXELS = 6;
export const EDGE_BAND_PIXELS = 12;
export const COLOR_SPREAD_RATIO = 0.8;
export const EDGE_SMOOTHING_PIXELS = 0.5;
export const EDGE_MARK_GAIN = 2;

const CHANNEL_SPREAD_DIRECTION: Readonly<Record<LensColorChannel, number>> =
  Object.freeze({ red: -1, green: 0, blue: 1 });
const MAP_AMPLITUDE_RATIO = 1 / Math.hypot(1, COLOR_SPREAD_RATIO);
const NEUTRAL_LEVEL = 127.5;
const OPAQUE_LEVEL = 255;
const RGBA_CHANNEL_COUNT = 4;

export const LENS_DISPLACEMENT_SCALE =
  (2 * RIM_BEND_PIXELS) / MAP_AMPLITUDE_RATIO;

function CalculateRimProximityRatio(depth_pixels: number): number {
  return 1 - Math.min(Math.max(depth_pixels / EDGE_BAND_PIXELS, 0), 1);
}

export function CalculateLensBendPixels(depth_pixels: number): number {
  return RIM_BEND_PIXELS * CalculateRimProximityRatio(depth_pixels) ** 2;
}

export function CreateChannelBendMatrix(channel: LensColorChannel): string {
  const spread_ratio = COLOR_SPREAD_RATIO * CHANNEL_SPREAD_DIRECTION[channel];
  const neutral_offset = -spread_ratio / 2;

  return [
    [1, spread_ratio, 0, 0, neutral_offset],
    [spread_ratio, 1, 0, 0, neutral_offset],
    [0, 0, 1, 0, 0],
    [0, 0, 0, 1, 0]
  ]
    .flat()
    .join(' ');
}

function ReadLensEdge(
  center_offset_x: number,
  center_offset_y: number,
  lens_shape: LensShape
): LensEdgeSample {
  const half_width = lens_shape.width_pixels / 2;
  const half_height = lens_shape.height_pixels / 2;
  const radius = Math.min(lens_shape.radius_pixels, half_width, half_height);
  const corner_x = Math.abs(center_offset_x) - (half_width - radius);
  const corner_y = Math.abs(center_offset_y) - (half_height - radius);
  const inward_sign_x = center_offset_x > 0 ? -1 : 1;
  const inward_sign_y = center_offset_y > 0 ? -1 : 1;

  if (corner_x > 0 && corner_y > 0) {
    const corner_distance = Math.hypot(corner_x, corner_y);

    return {
      depth_pixels: radius - corner_distance,
      inward_x: (inward_sign_x * corner_x) / corner_distance,
      inward_y: (inward_sign_y * corner_y) / corner_distance
    };
  }

  if (corner_x > corner_y) {
    return {
      depth_pixels: radius - corner_x,
      inward_x: inward_sign_x,
      inward_y: 0
    };
  }

  return {
    depth_pixels: radius - corner_y,
    inward_x: 0,
    inward_y: inward_sign_y
  };
}

function HasLensArea(lens_shape: LensShape): boolean {
  return lens_shape.width_pixels > 0 && lens_shape.height_pixels > 0;
}

export function CreateLensRefractionMap(
  lens_shape: LensShape,
  pixel_ratio: number
): LensRefractionMap | null {
  if (!HasLensArea(lens_shape)) return null;

  const width = Math.round(
    (lens_shape.width_pixels + LENS_OVERSCAN_PIXELS * 2) *
      lens_shape.filter_area_width_ratio *
      pixel_ratio
  );
  const height = Math.round(
    (lens_shape.height_pixels + LENS_OVERSCAN_PIXELS * 2) *
      lens_shape.filter_area_height_ratio *
      pixel_ratio
  );
  const data = new Uint8ClampedArray(width * height * RGBA_CHANNEL_COUNT);

  for (let row = 0; row < height; row += 1) {
    const center_offset_y = (row + 0.5 - height / 2) / pixel_ratio;

    for (let column = 0; column < width; column += 1) {
      const center_offset_x = (column + 0.5 - width / 2) / pixel_ratio;
      const lens_edge = ReadLensEdge(
        center_offset_x,
        center_offset_y,
        lens_shape
      );
      const bend_level =
        (NEUTRAL_LEVEL *
          MAP_AMPLITUDE_RATIO *
          CalculateLensBendPixels(lens_edge.depth_pixels)) /
        RIM_BEND_PIXELS;
      const data_offset = (row * width + column) * RGBA_CHANNEL_COUNT;

      data[data_offset] = NEUTRAL_LEVEL + bend_level * lens_edge.inward_x;
      data[data_offset + 1] = NEUTRAL_LEVEL + bend_level * lens_edge.inward_y;
      data[data_offset + 2] =
        OPAQUE_LEVEL *
        EDGE_MARK_GAIN *
        CalculateRimProximityRatio(lens_edge.depth_pixels);
      data[data_offset + 3] = OPAQUE_LEVEL;
    }
  }

  return { width, height, data };
}
