'use client';

import { useEffect } from 'react';

import type { NavigationLensPhase } from './use-navigation-scrub';

const LIFTED_LENS_LIFT = 1;
const RESTING_LENS_LIFT = 0;

export function UseLensLiftPainting(
  lens_phase: NavigationLensPhase,
  PaintLens: () => number | null
) {
  useEffect(() => {
    if (lens_phase === 'idle') return;

    const target_lift =
      lens_phase === 'scrubbing' ? LIFTED_LENS_LIFT : RESTING_LENS_LIFT;

    const PaintUntilLifted = () => {
      const painted_lift = PaintLens();

      if (painted_lift === null || painted_lift === target_lift) return;

      frame_id = window.requestAnimationFrame(PaintUntilLifted);
    };

    let frame_id = window.requestAnimationFrame(PaintUntilLifted);

    return () => window.cancelAnimationFrame(frame_id);
  }, [lens_phase, PaintLens]);
}
