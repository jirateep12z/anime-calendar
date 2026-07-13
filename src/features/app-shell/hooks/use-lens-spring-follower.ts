'use client';

import { useCallback, useEffect, useRef } from 'react';

import {
  AdvanceLensSpring,
  CreateLensSpringState,
  IsLensSpringAtRest
} from '../services/lens-spring';

import type { RefObject } from 'react';
import type { LensSpringState } from '../services/lens-spring';

export type LensPositionWriter = (position_pixels: number) => void;

interface LensFollow {
  readonly spring_state: LensSpringState;
  readonly target_position_pixels: number;
  readonly previous_frame_time_ms: number;
  readonly is_motion_reduced: boolean;
  readonly WritePosition: LensPositionWriter;
}

export interface LensSpringFollower {
  readonly FollowTarget: (target_position_pixels: number) => void;
  readonly StartFollow: (
    start_position_pixels: number,
    WritePosition: LensPositionWriter
  ) => void;
  readonly StopFollow: () => void;
}

const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';

function CancelFollowFrame(frame_id_ref: RefObject<number | null>) {
  if (frame_id_ref.current === null) return;

  window.cancelAnimationFrame(frame_id_ref.current);
  frame_id_ref.current = null;
}

function RequestFollowFrame(
  follow_ref: RefObject<LensFollow | null>,
  frame_id_ref: RefObject<number | null>
) {
  if (frame_id_ref.current !== null) return;

  frame_id_ref.current = window.requestAnimationFrame(frame_time_ms => {
    frame_id_ref.current = null;

    const follow = follow_ref.current;

    if (follow === null) return;

    const spring_state = AdvanceLensSpring(
      follow.spring_state,
      follow.target_position_pixels,
      frame_time_ms - follow.previous_frame_time_ms
    );

    follow_ref.current = {
      ...follow,
      spring_state,
      previous_frame_time_ms: frame_time_ms
    };
    follow.WritePosition(spring_state.position_pixels);

    if (IsLensSpringAtRest(spring_state, follow.target_position_pixels)) return;

    RequestFollowFrame(follow_ref, frame_id_ref);
  });
}

export function UseLensSpringFollower(): LensSpringFollower {
  const follow_ref = useRef<LensFollow | null>(null);
  const frame_id_ref = useRef<number | null>(null);

  const StopFollow = useCallback(() => {
    CancelFollowFrame(frame_id_ref);
    follow_ref.current = null;
  }, []);

  const StartFollow = useCallback(
    (start_position_pixels: number, WritePosition: LensPositionWriter) => {
      CancelFollowFrame(frame_id_ref);
      follow_ref.current = {
        spring_state: CreateLensSpringState(start_position_pixels),
        target_position_pixels: start_position_pixels,
        previous_frame_time_ms: performance.now(),
        is_motion_reduced: window.matchMedia(REDUCED_MOTION_MEDIA_QUERY)
          .matches,
        WritePosition
      };
      WritePosition(start_position_pixels);
    },
    []
  );

  const FollowTarget = useCallback((target_position_pixels: number) => {
    const follow = follow_ref.current;

    if (follow === null) return;

    if (follow.is_motion_reduced) {
      follow_ref.current = {
        ...follow,
        spring_state: CreateLensSpringState(target_position_pixels),
        target_position_pixels
      };
      follow.WritePosition(target_position_pixels);

      return;
    }

    const is_frame_pending = frame_id_ref.current !== null;

    follow_ref.current = {
      ...follow,
      target_position_pixels,
      previous_frame_time_ms: is_frame_pending
        ? follow.previous_frame_time_ms
        : performance.now()
    };
    RequestFollowFrame(follow_ref, frame_id_ref);
  }, []);

  useEffect(() => StopFollow, [StopFollow]);

  return { FollowTarget, StartFollow, StopFollow };
}
