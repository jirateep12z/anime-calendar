'use client';

import { useCallback, useEffect, useRef } from 'react';

import { CalculateLensStretchTarget } from '../services/lens-optics';
import {
  AdvanceLensSpring,
  CreateLensSpringState,
  IsLensSpringAtRest,
  LENS_POSITION_SPRING,
  LENS_SETTLE_POSITION_SPRING,
  LENS_SETTLE_STRETCH_SPRING,
  LENS_STRETCH_SPRING
} from '../services/lens-spring';

import type { RefObject } from 'react';
import type { LensFrame, LensFrameWriter } from '../services/lens-frame-writer';
import type { LensSpringState } from '../services/lens-spring';

interface LensFollow {
  readonly position_spring: LensSpringState;
  readonly stretch_spring: LensSpringState;
  readonly target_position_pixels: number;
  readonly previous_frame_time_ms: number;
  readonly is_motion_reduced: boolean;
  readonly is_settling: boolean;
  readonly frame_writer: LensFrameWriter;
}

export interface LensSpringFollower {
  readonly FollowTarget: (target_position_pixels: number) => void;
  readonly StartFollow: (
    start_position_pixels: number,
    frame_writer: LensFrameWriter
  ) => void;
  readonly SettleFollow: (settle_position_pixels: number) => void;
  readonly StopFollow: () => void;
}

const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';
const RESTING_STRETCH_RATIO = 0;

function CreateRestingLensFrame(position_pixels: number): LensFrame {
  return { position_pixels, stretch_ratio: RESTING_STRETCH_RATIO };
}

function CancelFollowFrame(frame_id_ref: RefObject<number | null>) {
  if (frame_id_ref.current === null) return;

  window.cancelAnimationFrame(frame_id_ref.current);
  frame_id_ref.current = null;
}

function AdvanceLensFollow(follow: LensFollow, frame_time_ms: number) {
  const elapsed_ms = frame_time_ms - follow.previous_frame_time_ms;
  const position_spring = AdvanceLensSpring(
    follow.position_spring,
    follow.target_position_pixels,
    elapsed_ms,
    follow.is_settling ? LENS_SETTLE_POSITION_SPRING : LENS_POSITION_SPRING
  );
  const stretch_target_ratio = follow.is_settling
    ? RESTING_STRETCH_RATIO
    : CalculateLensStretchTarget(position_spring.velocity_per_second);
  const stretch_spring = AdvanceLensSpring(
    follow.stretch_spring,
    stretch_target_ratio,
    elapsed_ms,
    follow.is_settling ? LENS_SETTLE_STRETCH_SPRING : LENS_STRETCH_SPRING
  );
  const is_at_rest =
    IsLensSpringAtRest(position_spring, follow.target_position_pixels) &&
    IsLensSpringAtRest(stretch_spring, RESTING_STRETCH_RATIO);

  return {
    advanced_follow: {
      ...follow,
      position_spring,
      stretch_spring,
      previous_frame_time_ms: frame_time_ms
    },
    is_at_rest
  };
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

    const { advanced_follow, is_at_rest } = AdvanceLensFollow(
      follow,
      frame_time_ms
    );

    if (is_at_rest && follow.is_settling) {
      follow_ref.current = null;
      follow.frame_writer.ClearFrame();

      return;
    }

    follow_ref.current = advanced_follow;
    follow.frame_writer.WriteFrame({
      position_pixels: advanced_follow.position_spring.value,
      stretch_ratio: advanced_follow.stretch_spring.value
    });

    if (is_at_rest) return;

    RequestFollowFrame(follow_ref, frame_id_ref);
  });
}

export function UseLensSpringFollower(): LensSpringFollower {
  const follow_ref = useRef<LensFollow | null>(null);
  const frame_id_ref = useRef<number | null>(null);

  const StopFollow = useCallback(() => {
    CancelFollowFrame(frame_id_ref);
    follow_ref.current?.frame_writer.ClearFrame();
    follow_ref.current = null;
  }, []);

  const StartFollow = useCallback(
    (start_position_pixels: number, frame_writer: LensFrameWriter) => {
      CancelFollowFrame(frame_id_ref);
      follow_ref.current = {
        position_spring: CreateLensSpringState(start_position_pixels),
        stretch_spring: CreateLensSpringState(RESTING_STRETCH_RATIO),
        target_position_pixels: start_position_pixels,
        previous_frame_time_ms: performance.now(),
        is_motion_reduced: window.matchMedia(REDUCED_MOTION_MEDIA_QUERY)
          .matches,
        is_settling: false,
        frame_writer
      };
      frame_writer.WriteFrame(CreateRestingLensFrame(start_position_pixels));
    },
    []
  );

  const FollowTarget = useCallback((target_position_pixels: number) => {
    const follow = follow_ref.current;

    if (follow === null) return;

    if (follow.is_motion_reduced) {
      follow_ref.current = {
        ...follow,
        position_spring: CreateLensSpringState(target_position_pixels),
        stretch_spring: CreateLensSpringState(RESTING_STRETCH_RATIO),
        target_position_pixels
      };
      follow.frame_writer.WriteFrame(
        CreateRestingLensFrame(target_position_pixels)
      );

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

  const SettleFollow = useCallback(
    (settle_position_pixels: number) => {
      const follow = follow_ref.current;

      if (follow === null) return;

      if (follow.is_motion_reduced) {
        StopFollow();

        return;
      }

      follow_ref.current = {
        ...follow,
        position_spring: CreateLensSpringState(follow.position_spring.value),
        stretch_spring: CreateLensSpringState(follow.stretch_spring.value),
        is_settling: true
      };
      FollowTarget(settle_position_pixels);
    },
    [FollowTarget, StopFollow]
  );

  useEffect(() => StopFollow, [StopFollow]);

  return { FollowTarget, StartFollow, SettleFollow, StopFollow };
}
