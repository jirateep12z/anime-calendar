'use client';

import { useCallback, useRef, useState } from 'react';

import { RequestLensPainter } from '../services/lens-painter';

import type { RefCallback } from 'react';
import type { LensFrame } from '../services/lens-frame-writer';
import type { LensPainter } from '../services/lens-painter';

export type LensPainterStatus = 'pending' | 'ready' | 'unavailable';

export interface LensPainterControls {
  readonly painter_status: LensPainterStatus;
  readonly has_loaded_scene: boolean;
  readonly LoadLensScene: () => void;
  readonly MoveLens: (lens_frame: LensFrame) => void;
  readonly ObserveLensCanvas: RefCallback<HTMLCanvasElement>;
  readonly PaintLens: () => number | null;
}

const LENS_TRACK_SELECTOR = '[data-navigation-lens-track]';
const VERTICAL_AXIS = 'y';
const CONTEXT_LOST_EVENT = 'webglcontextlost';
const CONTEXT_RESTORED_EVENT = 'webglcontextrestored';

export function UseLensPainter(): LensPainterControls {
  const painter_ref = useRef<LensPainter | null>(null);
  const painter_canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const [painter_status, set_painter_status] =
    useState<LensPainterStatus>('pending');
  const [has_loaded_scene, set_has_loaded_scene] = useState(false);

  const ObserveLensCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    const track_element = canvas?.closest<HTMLElement>(LENS_TRACK_SELECTOR);

    if (!canvas || !track_element) return;

    let DisposePainter: (() => void) | null = null;

    const ReleasePainter = () => {
      if (DisposePainter === null) return;

      DisposePainter();
      DisposePainter = null;

      if (painter_canvas_ref.current !== canvas) return;

      painter_ref.current = null;
      painter_canvas_ref.current = null;
      set_has_loaded_scene(false);
    };

    const AttachPainter = () => {
      ReleasePainter();
      DisposePainter = RequestLensPainter(
        canvas,
        track_element,
        track_element.dataset.axis === VERTICAL_AXIS ? 'y' : 'x',
        lens_painter => {
          painter_ref.current = lens_painter;
          painter_canvas_ref.current = canvas;
          set_painter_status(lens_painter === null ? 'unavailable' : 'ready');
        }
      );
    };

    const HandleContextLost = (context_event: Event) => {
      context_event.preventDefault();
      ReleasePainter();
      set_painter_status('unavailable');
    };

    const resize_observer = new ResizeObserver(([track_entry]) => {
      const [track_size] = track_entry.borderBoxSize;
      const is_track_hidden =
        track_size.inlineSize === 0 || track_size.blockSize === 0;

      if (is_track_hidden) {
        ReleasePainter();

        return;
      }

      if (DisposePainter === null) AttachPainter();
    });

    canvas.addEventListener(CONTEXT_LOST_EVENT, HandleContextLost);
    canvas.addEventListener(CONTEXT_RESTORED_EVENT, AttachPainter);
    resize_observer.observe(track_element);

    return () => {
      resize_observer.disconnect();
      canvas.removeEventListener(CONTEXT_LOST_EVENT, HandleContextLost);
      canvas.removeEventListener(CONTEXT_RESTORED_EVENT, AttachPainter);
      ReleasePainter();
    };
  }, []);

  const LoadLensScene = useCallback(
    () => set_has_loaded_scene(painter_ref.current?.LoadScene() ?? false),
    []
  );

  const MoveLens = useCallback(
    (lens_frame: LensFrame) => painter_ref.current?.MoveLens(lens_frame),
    []
  );

  const PaintLens = useCallback(
    () => painter_ref.current?.PaintLens() ?? null,
    []
  );

  return {
    painter_status,
    has_loaded_scene,
    LoadLensScene,
    MoveLens,
    ObserveLensCanvas,
    PaintLens
  };
}
