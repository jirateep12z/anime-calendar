import {
  COLOR_SPREAD_RATIO,
  EDGE_BAND_PIXELS,
  EDGE_MARK_GAIN,
  EDGE_SMOOTHING_PIXELS,
  RIM_BEND_PIXELS
} from './lens-refraction';

export const LENS_CORNER_ATTRIBUTE = 'a_corner';

export const LENS_UNIFORM_NAMES = Object.freeze([
  'u_items',
  'u_canvas_size',
  'u_pixel_ratio',
  'u_lens_half_size',
  'u_lens_radius',
  'u_map_stretch',
  'u_lens_center',
  'u_lens_scale',
  'u_scene_size',
  'u_main_axis',
  'u_slot_start',
  'u_slot_size',
  'u_last_slot_index',
  'u_item_shrink',
  'u_nav_radius',
  'u_bar_inset',
  'u_resting_opacity',
  'u_background_color',
  'u_border_color',
  'u_card_color',
  'u_resting_color'
] as const);

export type LensUniformName = (typeof LENS_UNIFORM_NAMES)[number];

function FormatGlslFloat(number_value: number): string {
  return Number.isInteger(number_value)
    ? `${number_value}.0`
    : `${number_value}`;
}

export const LENS_VERTEX_SHADER = `
attribute vec2 ${LENS_CORNER_ATTRIBUTE};

void main() {
  gl_Position = vec4(${LENS_CORNER_ATTRIBUTE}, 0.0, 1.0);
}
`;

export const LENS_FRAGMENT_SHADER = `
precision highp float;

const float RIM_BEND = ${FormatGlslFloat(RIM_BEND_PIXELS)};
const float EDGE_BAND = ${FormatGlslFloat(EDGE_BAND_PIXELS)};
const float COLOR_SPREAD = ${FormatGlslFloat(COLOR_SPREAD_RATIO)};
const float EDGE_MARK_GAIN = ${FormatGlslFloat(EDGE_MARK_GAIN)};
const float BLUR_NODE_DISTANCE = ${FormatGlslFloat(Math.sqrt(3) * EDGE_SMOOTHING_PIXELS)};
const float BLUR_CENTER_WEIGHT = ${FormatGlslFloat(2 / 3)};
const float BLUR_SIDE_WEIGHT = ${FormatGlslFloat(1 / 6)};
const float BORDER_WIDTH = 1.0;

uniform sampler2D u_items;
uniform vec2 u_canvas_size;
uniform float u_pixel_ratio;
uniform vec2 u_lens_half_size;
uniform float u_lens_radius;
uniform vec2 u_map_stretch;
uniform vec2 u_lens_center;
uniform vec2 u_lens_scale;
uniform vec2 u_scene_size;
uniform vec2 u_main_axis;
uniform float u_slot_start;
uniform float u_slot_size;
uniform float u_last_slot_index;
uniform float u_item_shrink;
uniform float u_nav_radius;
uniform float u_bar_inset;
uniform float u_resting_opacity;
uniform vec3 u_background_color;
uniform vec3 u_border_color;
uniform vec3 u_card_color;
uniform vec3 u_resting_color;

float ReadBoxCoverage(vec2 scene_point, float inset, float radius) {
  vec2 half_size = u_scene_size * 0.5 - inset;
  float corner_radius = min(radius, min(half_size.x, half_size.y));
  vec2 corner = abs(scene_point - u_scene_size * 0.5) - half_size + corner_radius;
  float distance_outside =
    length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - corner_radius;

  return clamp(0.5 - distance_outside * u_pixel_ratio, 0.0, 1.0);
}

vec4 ReadItems(vec2 scene_point) {
  float main_position = dot(scene_point, u_main_axis);
  float slot_index = clamp(
    floor((main_position - u_slot_start) / u_slot_size),
    0.0,
    u_last_slot_index
  );
  vec2 item_center =
    u_main_axis * (u_slot_start + (slot_index + 0.5) * u_slot_size) +
    (1.0 - u_main_axis) * u_scene_size * 0.5;
  vec2 item_point = item_center + (scene_point - item_center) * u_item_shrink;

  return texture2D(u_items, item_point / u_scene_size);
}

vec3 ReadScene(vec2 lens_point) {
  vec2 scene_point = u_lens_center + lens_point * u_lens_scale;
  float bar_radius = u_nav_radius - u_bar_inset;
  float inner_inset = u_bar_inset;
  float outer_inset = u_bar_inset - BORDER_WIDTH;
  vec3 scene_color = mix(
    u_background_color,
    u_border_color,
    ReadBoxCoverage(scene_point, outer_inset, bar_radius)
  );

  scene_color = mix(
    scene_color,
    u_card_color,
    ReadBoxCoverage(scene_point, inner_inset, bar_radius - BORDER_WIDTH)
  );
  scene_color = mix(
    scene_color,
    u_resting_color,
    ReadBoxCoverage(scene_point, inner_inset, bar_radius) * u_resting_opacity
  );

  vec4 item_color = ReadItems(scene_point);

  return scene_color * (1.0 - item_color.a) + item_color.rgb;
}

vec3 ReadLensEdge(vec2 lens_point) {
  vec2 map_point = lens_point / u_map_stretch;
  float radius = min(u_lens_radius, min(u_lens_half_size.x, u_lens_half_size.y));
  vec2 corner = abs(map_point) - (u_lens_half_size - radius);
  vec2 inward_sign = vec2(
    map_point.x > 0.0 ? -1.0 : 1.0,
    map_point.y > 0.0 ? -1.0 : 1.0
  );

  if (corner.x > 0.0 && corner.y > 0.0) {
    float corner_distance = length(corner);

    return vec3(inward_sign * corner / corner_distance, radius - corner_distance);
  }

  if (corner.x > corner.y) return vec3(inward_sign.x, 0.0, radius - corner.x);

  return vec3(0.0, inward_sign.y, radius - corner.y);
}

float ReadRimProximity(float depth) {
  return 1.0 - clamp(depth / EDGE_BAND, 0.0, 1.0);
}

vec3 ReadRefracted(vec2 lens_point) {
  vec3 lens_edge = ReadLensEdge(lens_point);
  float rim_proximity = ReadRimProximity(lens_edge.z);
  vec2 bend = lens_edge.xy * RIM_BEND * rim_proximity * rim_proximity;
  vec2 color_spread = bend.yx * COLOR_SPREAD;

  return vec3(
    ReadScene(lens_point + bend - color_spread).r,
    ReadScene(lens_point + bend).g,
    ReadScene(lens_point + bend + color_spread).b
  );
}

vec3 ReadSmoothed(vec2 lens_point) {
  vec3 smoothed_color = vec3(0.0);

  for (int row = -1; row <= 1; row += 1) {
    for (int column = -1; column <= 1; column += 1) {
      float row_weight = row == 0 ? BLUR_CENTER_WEIGHT : BLUR_SIDE_WEIGHT;
      float column_weight = column == 0 ? BLUR_CENTER_WEIGHT : BLUR_SIDE_WEIGHT;
      vec2 node_offset = vec2(float(column), float(row)) * BLUR_NODE_DISTANCE;

      smoothed_color +=
        ReadRefracted(lens_point + node_offset) * row_weight * column_weight;
    }
  }

  return smoothed_color;
}

void main() {
  vec2 lens_point =
    (gl_FragCoord.xy / u_pixel_ratio - u_canvas_size * 0.5) * vec2(1.0, -1.0);
  vec3 lens_color = ReadRefracted(lens_point);
  float edge_opacity = min(
    ReadRimProximity(ReadLensEdge(lens_point).z) * EDGE_MARK_GAIN,
    1.0
  );

  if (edge_opacity > 0.0) {
    lens_color = mix(lens_color, ReadSmoothed(lens_point), edge_opacity);
  }

  gl_FragColor = vec4(lens_color, 1.0);
}
`;
