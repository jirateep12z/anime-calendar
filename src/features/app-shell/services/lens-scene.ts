import type { NavigationAxis } from './navigation-scrub-rules';

export type LensColor = readonly [red: number, green: number, blue: number];

export interface LensSize {
  readonly width: number;
  readonly height: number;
}

export interface LensScene {
  readonly axis: NavigationAxis;
  readonly items_canvas: HTMLCanvasElement;
  readonly scene_size: LensSize;
  readonly track_size: LensSize;
  readonly track_radius: number;
  readonly nav_radius: number;
  readonly slot_start: number;
  readonly slot_size: number;
  readonly slot_count: number;
  readonly magnification: number;
  readonly bar_edge_inset: number;
  readonly background_color: LensColor;
  readonly border_color: LensColor;
  readonly card_color: LensColor;
  readonly resting_color: LensColor;
}

interface SceneElements {
  readonly container_element: HTMLElement;
  readonly nav_element: HTMLElement;
  readonly lens_element: HTMLElement;
  readonly view_element: HTMLElement;
  readonly bar_element: HTMLElement;
  readonly item_elements: readonly HTMLElement[];
}

interface ItemPart {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const LENS_SELECTOR = '.app-bottom-nav-lens';
const LENS_VIEW_SELECTOR = '.app-bottom-nav-lens-view';
const LENS_BAR_SELECTOR = '.app-bottom-nav-lens-bar';
const LENS_ITEM_SELECTOR = '.app-bottom-nav-lens-item';
const MAGNIFICATION_PROPERTY = '--navigation-lens-magnification';
const EDGE_INSET_PROPERTY = '--navigation-lens-edge-inset';
const COLOR_CHANNEL_MAXIMUM = 255;

function FindSceneElements(track_element: HTMLElement): SceneElements | null {
  const container_element = track_element.parentElement;
  const nav_element = track_element.closest('nav');
  const lens_element = track_element.querySelector<HTMLElement>(LENS_SELECTOR);
  const view_element =
    track_element.querySelector<HTMLElement>(LENS_VIEW_SELECTOR);
  const bar_element =
    track_element.querySelector<HTMLElement>(LENS_BAR_SELECTOR);
  const item_elements = Array.from(
    track_element.querySelectorAll<HTMLElement>(LENS_ITEM_SELECTOR)
  );

  if (
    container_element === null ||
    nav_element === null ||
    lens_element === null ||
    view_element === null ||
    bar_element === null ||
    item_elements.length === 0
  ) {
    return null;
  }

  return {
    container_element,
    nav_element,
    lens_element,
    view_element,
    bar_element,
    item_elements
  };
}

function ReadCssNumber(style: CSSStyleDeclaration, property: string): number {
  return parseFloat(style.getPropertyValue(property));
}

function CreateColorReader(): ((css_colors: string[]) => LensColor) | null {
  const canvas = document.createElement('canvas');

  canvas.width = 1;
  canvas.height = 1;

  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (context === null) return null;

  return css_colors => {
    css_colors.forEach(css_color => {
      context.fillStyle = css_color;
      context.fillRect(0, 0, 1, 1);
    });

    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;

    return [
      red / COLOR_CHANNEL_MAXIMUM,
      green / COLOR_CHANNEL_MAXIMUM,
      blue / COLOR_CHANNEL_MAXIMUM
    ];
  };
}

function CreateIconShapePath(shape_element: Element): Path2D | null {
  const ReadNumber = (attribute_name: string) =>
    Number(shape_element.getAttribute(attribute_name) ?? 0);

  switch (shape_element.tagName) {
    case 'path':
      return new Path2D(shape_element.getAttribute('d') ?? '');

    case 'circle': {
      const circle_path = new Path2D();

      circle_path.arc(
        ReadNumber('cx'),
        ReadNumber('cy'),
        ReadNumber('r'),
        0,
        Math.PI * 2
      );

      return circle_path;
    }

    case 'rect': {
      const rect_path = new Path2D();

      rect_path.roundRect(
        ReadNumber('x'),
        ReadNumber('y'),
        ReadNumber('width'),
        ReadNumber('height'),
        ReadNumber('rx')
      );

      return rect_path;
    }

    default:
      return null;
  }
}

export function HasPaintableIcons(track_element: HTMLElement): boolean {
  const shape_elements = Array.from(
    track_element.querySelectorAll(`${LENS_ITEM_SELECTOR} svg > *`)
  );

  return shape_elements.every(
    shape_element => CreateIconShapePath(shape_element) !== null
  );
}

function DrawIcon(
  context: CanvasRenderingContext2D,
  icon_element: SVGSVGElement,
  icon_part: ItemPart
) {
  context.save();
  context.translate(icon_part.left, icon_part.top);
  context.scale(
    icon_part.width / icon_element.viewBox.baseVal.width,
    icon_part.height / icon_element.viewBox.baseVal.height
  );
  context.lineWidth = parseFloat(getComputedStyle(icon_element).strokeWidth);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  Array.from(icon_element.children).forEach(shape_element => {
    const shape_path = CreateIconShapePath(shape_element);

    if (shape_path !== null) context.stroke(shape_path);
  });

  context.restore();
}

function DrawLabel(
  context: CanvasRenderingContext2D,
  label_element: HTMLElement,
  label_part: ItemPart
) {
  const label_style = getComputedStyle(label_element);
  const label_text = label_element.textContent ?? '';

  context.font = `${label_style.fontStyle} ${label_style.fontWeight} ${label_style.fontSize} ${label_style.fontFamily}`;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';

  const text_metrics = context.measureText(label_text);
  const ascent = Math.round(text_metrics.fontBoundingBoxAscent);
  const descent = Math.round(text_metrics.fontBoundingBoxDescent);
  const baseline =
    label_part.top +
    Math.floor((label_part.height - ascent - descent) / 2) +
    ascent;

  context.fillText(label_text, label_part.left, baseline);
}

function DrawItem(
  context: CanvasRenderingContext2D,
  item_element: HTMLElement,
  item_scale: number
) {
  const item_rect = item_element.getBoundingClientRect();
  const item_center_x = item_rect.left + item_rect.width / 2;
  const item_center_y = item_rect.top + item_rect.height / 2;
  const item_color = getComputedStyle(item_element).color;

  const ReadItemPart = (part_element: Element): ItemPart => {
    const part_rect = part_element.getBoundingClientRect();

    return {
      left: (part_rect.left - item_center_x) / item_scale,
      top: (part_rect.top - item_center_y) / item_scale,
      width: part_rect.width / item_scale,
      height: part_rect.height / item_scale
    };
  };

  context.fillStyle = item_color;
  context.strokeStyle = item_color;

  Array.from(item_element.children).forEach(part_element => {
    if (part_element instanceof SVGSVGElement) {
      DrawIcon(context, part_element, ReadItemPart(part_element));
    } else if (part_element instanceof HTMLElement) {
      DrawLabel(context, part_element, ReadItemPart(part_element));
    }
  });
}

export function CreateLensScene(
  track_element: HTMLElement,
  axis: NavigationAxis,
  pixel_ratio: number
): LensScene | null {
  const scene_elements = FindSceneElements(track_element);
  const ReadColor = CreateColorReader();
  const items_canvas = document.createElement('canvas');
  const items_context = items_canvas.getContext('2d');

  if (scene_elements === null || ReadColor === null || items_context === null) {
    return null;
  }

  const {
    container_element,
    nav_element,
    lens_element,
    view_element,
    bar_element,
    item_elements
  } = scene_elements;
  const container_rect = container_element.getBoundingClientRect();
  const track_rect = track_element.getBoundingClientRect();
  const track_style = getComputedStyle(track_element);
  const bar_style = getComputedStyle(bar_element);
  const background_css_color = getComputedStyle(view_element).backgroundColor;
  const magnification = ReadCssNumber(track_style, MAGNIFICATION_PROPERTY);
  const is_horizontal = axis === 'x';
  const slot_count = item_elements.length;
  const slot_size = is_horizontal ? track_rect.width : track_rect.height;
  const scene_length = is_horizontal
    ? container_rect.width
    : container_rect.height;
  const slot_start = (scene_length - slot_size * slot_count) / 2;

  items_canvas.width = Math.round(container_rect.width * pixel_ratio);
  items_canvas.height = Math.round(container_rect.height * pixel_ratio);

  item_elements.forEach((item_element, item_index) => {
    const item_rect = item_element.getBoundingClientRect();
    const rendered_slot_size = is_horizontal
      ? item_rect.width
      : item_rect.height;
    const slot_center = slot_start + (item_index + 0.5) * slot_size;

    items_context.setTransform(
      items_canvas.width / container_rect.width,
      0,
      0,
      items_canvas.height / container_rect.height,
      0,
      0
    );
    items_context.translate(
      is_horizontal ? slot_center : container_rect.width / 2,
      is_horizontal ? container_rect.height / 2 : slot_center
    );
    items_context.scale(1 + magnification, 1 + magnification);
    DrawItem(items_context, item_element, rendered_slot_size / slot_size);
  });

  return {
    axis,
    items_canvas,
    scene_size: {
      width: container_rect.width,
      height: container_rect.height
    },
    track_size: { width: track_rect.width, height: track_rect.height },
    track_radius: parseFloat(track_style.borderTopLeftRadius),
    nav_radius: parseFloat(getComputedStyle(nav_element).borderTopLeftRadius),
    slot_start,
    slot_size,
    slot_count,
    magnification,
    bar_edge_inset: ReadCssNumber(track_style, EDGE_INSET_PROPERTY),
    background_color: ReadColor([background_css_color]),
    border_color: ReadColor([
      background_css_color,
      bar_style.backgroundColor,
      bar_style.borderTopColor
    ]),
    card_color: ReadColor([background_css_color, bar_style.backgroundColor]),
    resting_color: ReadColor([
      background_css_color,
      getComputedStyle(lens_element).backgroundColor
    ])
  };
}
