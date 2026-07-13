'use client';

import { useCallback, useId, useRef, useState } from 'react';

import { NAVIGATION_LENS_EXPANSION_PIXELS } from '../constants/app-bottom-nav-layout';
import {
  CreateLensRefractionMap,
  LENS_FILTER_AREA_CROSS_RATIO,
  LENS_FILTER_AREA_MAIN_RATIO
} from '../services/lens-refraction';

import type { RefCallback } from 'react';
import type { LensShape } from '../services/lens-refraction';

export interface LensRefraction {
  readonly filter_id: string;
  readonly map_url: string;
}

export interface LensRefractionObserver {
  readonly lens_refraction: LensRefraction | null;
  readonly ObserveLensTrack: RefCallback<HTMLSpanElement>;
}

const REFRACTION_MAP_PIXEL_RATIO = 2;
const VERTICAL_AXIS = 'y';

function CreateLensShape(
  track_element: HTMLSpanElement,
  track_size: ResizeObserverSize
): LensShape {
  const track_radius_pixels = parseFloat(
    getComputedStyle(track_element).borderTopLeftRadius
  );
  const is_vertical_axis = track_element.dataset.axis === VERTICAL_AXIS;

  return {
    width_pixels:
      Math.round(track_size.inlineSize) + NAVIGATION_LENS_EXPANSION_PIXELS * 2,
    height_pixels:
      Math.round(track_size.blockSize) + NAVIGATION_LENS_EXPANSION_PIXELS * 2,
    radius_pixels: track_radius_pixels + NAVIGATION_LENS_EXPANSION_PIXELS,
    filter_area_width_ratio: is_vertical_axis
      ? LENS_FILTER_AREA_CROSS_RATIO
      : LENS_FILTER_AREA_MAIN_RATIO,
    filter_area_height_ratio: is_vertical_axis
      ? LENS_FILTER_AREA_MAIN_RATIO
      : LENS_FILTER_AREA_CROSS_RATIO
  };
}

function CreateShapeKey(lens_shape: LensShape): string {
  return [
    lens_shape.width_pixels,
    lens_shape.height_pixels,
    Math.round(lens_shape.radius_pixels),
    lens_shape.filter_area_width_ratio,
    lens_shape.filter_area_height_ratio
  ].join('x');
}

function CreateLensRefractionMapUrl(lens_shape: LensShape): string | null {
  const refraction_map = CreateLensRefractionMap(
    lens_shape,
    REFRACTION_MAP_PIXEL_RATIO
  );

  if (refraction_map === null) return null;

  const canvas = document.createElement('canvas');

  canvas.width = refraction_map.width;
  canvas.height = refraction_map.height;

  const context = canvas.getContext('2d');

  if (context === null) return null;

  context.putImageData(
    new ImageData(
      refraction_map.data,
      refraction_map.width,
      refraction_map.height
    ),
    0,
    0
  );

  return canvas.toDataURL();
}

export function UseLensRefraction(is_enabled: boolean): LensRefractionObserver {
  const filter_base_id = useId();
  const shape_key_ref = useRef<string | null>(null);
  const [lens_refraction, set_lens_refraction] =
    useState<LensRefraction | null>(null);

  const ObserveLensTrack = useCallback(
    (track_element: HTMLSpanElement | null) => {
      if (track_element === null || !is_enabled) return;

      const resize_observer = new ResizeObserver(([track_entry]) => {
        const [track_size] = track_entry.borderBoxSize;
        const is_track_hidden =
          track_size.inlineSize === 0 || track_size.blockSize === 0;

        if (is_track_hidden) return;

        const lens_shape = CreateLensShape(track_element, track_size);
        const shape_key = CreateShapeKey(lens_shape);

        if (shape_key_ref.current === shape_key) return;

        const map_url = CreateLensRefractionMapUrl(lens_shape);

        shape_key_ref.current = shape_key;
        set_lens_refraction(
          map_url === null
            ? null
            : { filter_id: `${filter_base_id}-${shape_key}`, map_url }
        );
      });

      resize_observer.observe(track_element);

      return () => resize_observer.disconnect();
    },
    [filter_base_id, is_enabled]
  );

  return {
    lens_refraction: is_enabled ? lens_refraction : null,
    ObserveLensTrack
  };
}
