'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { CalculateLensStretchScales } from '../services/lens-optics';
import {
  ApplyNavigationRubberBand,
  FindNearestNavigationIndex,
  HasPassedScrubMoveThreshold,
  SCRUB_HOLD_DELAY_MS,
  ShouldSuppressNativeClick
} from '../services/navigation-scrub-rules';
import { UseLensSpringFollower } from './use-lens-spring-follower';

import type {
  MouseEvent,
  PointerEvent,
  RefObject,
  TransitionEvent
} from 'react';
import type { ScreenPoint } from '../services/navigation-scrub-rules';
import type { LensFrameWriter } from './use-lens-spring-follower';

export type NavigationLensPhase = 'idle' | 'scrubbing' | 'settling';

export type NavigationAxis = 'x' | 'y';

interface UseNavigationScrubOptions {
  readonly active_index: number;
  readonly current_pathname: string;
}

interface PendingSelection {
  readonly index: number;
  readonly source_pathname: string;
}

interface ScrubGesture {
  readonly pointer_id: number;
  readonly container_element: HTMLDivElement;
  readonly item_elements: readonly HTMLAnchorElement[];
  readonly item_center_positions_pixels: readonly number[];
  readonly axis: NavigationAxis;
  readonly container_start_pixels: number;
  readonly start_point: ScreenPoint;
  readonly latest_point: ScreenPoint;
  readonly is_scrubbing: boolean;
}

export interface NavigationScrub {
  readonly lens_phase: NavigationLensPhase;
  readonly selected_index: number | null;
  readonly HandleClickCapture: (
    click_event: MouseEvent<HTMLDivElement>
  ) => void;
  readonly HandleContextMenu: (
    context_menu_event: MouseEvent<HTMLDivElement>
  ) => void;
  readonly HandleLensTransitionFinish: (
    transition_event: TransitionEvent<HTMLSpanElement>
  ) => void;
  readonly HandleLostPointerCapture: (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => void;
  readonly HandlePointerCancel: (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => void;
  readonly HandlePointerDown: (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => void;
  readonly HandlePointerMove: (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => void;
  readonly HandlePointerUp: (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => void;
}

const NAVIGATION_ITEM_SELECTOR = 'a[data-navigation-item]';
const NAVIGATION_LENS_TRACK_SELECTOR = '[data-navigation-lens-track]';
const SCRUB_OFFSET_PROPERTY = '--navigation-scrub-offset';
const SCRUB_MAIN_SCALE_PROPERTY = '--navigation-scrub-main-scale';
const SCRUB_CROSS_SCALE_PROPERTY = '--navigation-scrub-cross-scale';
const PRIMARY_POINTER_BUTTON = 0;
const LENS_TRACK_TRANSITION_PROPERTY = '--navigation-lens-lift';
const NOT_FOUND_ERROR_NAME = 'NotFoundError';

function ReadPointerPoint(
  pointer_event: PointerEvent<HTMLDivElement>
): ScreenPoint {
  return { x: pointer_event.clientX, y: pointer_event.clientY };
}

function HasModifierKey(pointer_event: PointerEvent<HTMLDivElement>): boolean {
  return (
    pointer_event.ctrlKey ||
    pointer_event.metaKey ||
    pointer_event.shiftKey ||
    pointer_event.altKey
  );
}

function ReadAxisPosition(gesture: ScrubGesture, point: ScreenPoint): number {
  const screen_position_pixels = gesture.axis === 'x' ? point.x : point.y;

  return screen_position_pixels - gesture.container_start_pixels;
}

function ReadAxisCenter(rect: DOMRect, axis: NavigationAxis): number {
  return axis === 'x' ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
}

function ReadScrubOffset(gesture: ScrubGesture): number {
  const lens_center_pixels = ApplyNavigationRubberBand(
    ReadAxisPosition(gesture, gesture.latest_point),
    gesture.item_center_positions_pixels
  );

  return lens_center_pixels - gesture.item_center_positions_pixels[0];
}

function ReadRenderedLensOffset(gesture: ScrubGesture): number | null {
  const track_element = gesture.container_element.querySelector(
    `${NAVIGATION_LENS_TRACK_SELECTOR}[data-axis='${gesture.axis}']`
  );

  if (track_element === null) return null;

  const track_center_pixels = ReadAxisCenter(
    track_element.getBoundingClientRect(),
    gesture.axis
  );

  return (
    track_center_pixels -
    gesture.container_start_pixels -
    gesture.item_center_positions_pixels[0]
  );
}

function CreateScrubFrameWriter(gesture: ScrubGesture): LensFrameWriter {
  const container_style = gesture.container_element.style;

  return lens_frame => {
    const stretch_scales = CalculateLensStretchScales(lens_frame.stretch_ratio);

    container_style.setProperty(
      SCRUB_OFFSET_PROPERTY,
      `${lens_frame.position_pixels}px`
    );
    container_style.setProperty(
      SCRUB_MAIN_SCALE_PROPERTY,
      String(stretch_scales.main_axis_scale)
    );
    container_style.setProperty(
      SCRUB_CROSS_SCALE_PROPERTY,
      String(stretch_scales.cross_axis_scale)
    );
  };
}

function CreateScrubGesture(
  pointer_event: PointerEvent<HTMLDivElement>
): ScrubGesture | null {
  const container_element = pointer_event.currentTarget;
  const item_elements = Array.from(
    container_element.querySelectorAll<HTMLAnchorElement>(
      NAVIGATION_ITEM_SELECTOR
    )
  );

  if (item_elements.length === 0) return null;

  const container_rect = container_element.getBoundingClientRect();
  const axis: NavigationAxis =
    container_rect.width >= container_rect.height ? 'x' : 'y';
  const container_start_pixels =
    axis === 'x' ? container_rect.left : container_rect.top;
  const item_center_positions_pixels = item_elements.map(
    item_element =>
      ReadAxisCenter(item_element.getBoundingClientRect(), axis) -
      container_start_pixels
  );
  const start_point = ReadPointerPoint(pointer_event);

  return {
    pointer_id: pointer_event.pointerId,
    container_element,
    item_elements,
    item_center_positions_pixels,
    axis,
    container_start_pixels,
    start_point,
    latest_point: start_point,
    is_scrubbing: false
  };
}

function ClearHoldTimer(hold_timer_id_ref: RefObject<number | null>) {
  if (hold_timer_id_ref.current === null) return;

  window.clearTimeout(hold_timer_id_ref.current);
  hold_timer_id_ref.current = null;
}

function IsNotFoundError(capture_error: unknown): boolean {
  return (
    capture_error instanceof DOMException &&
    capture_error.name === NOT_FOUND_ERROR_NAME
  );
}

export function UseNavigationScrub(
  options: UseNavigationScrubOptions
): NavigationScrub {
  const { active_index, current_pathname } = options;
  const gesture_ref = useRef<ScrubGesture | null>(null);
  const hold_timer_id_ref = useRef<number | null>(null);
  const release_time_stamp_ms_ref = useRef<number | null>(null);
  const [lens_phase, set_lens_phase] = useState<NavigationLensPhase>('idle');
  const [scrub_index, set_scrub_index] = useState<number | null>(null);
  const [pending_selection, set_pending_selection] =
    useState<PendingSelection | null>(null);
  const { FollowTarget, StartFollow, StopFollow } = UseLensSpringFollower();

  if (
    pending_selection !== null &&
    pending_selection.source_pathname !== current_pathname
  ) {
    set_pending_selection(null);
    set_lens_phase('idle');
  }

  const CancelGesture = useCallback(() => {
    const was_scrubbing = gesture_ref.current?.is_scrubbing === true;

    ClearHoldTimer(hold_timer_id_ref);
    StopFollow();
    gesture_ref.current = null;
    set_scrub_index(null);

    if (was_scrubbing) {
      set_lens_phase('settling');
    }
  }, [StopFollow]);

  useEffect(() => {
    const HandleWindowPointerUp = (pointer_event: globalThis.PointerEvent) => {
      if (gesture_ref.current?.pointer_id !== pointer_event.pointerId) return;

      CancelGesture();
    };

    window.addEventListener('blur', CancelGesture);
    window.addEventListener('pointerup', HandleWindowPointerUp);

    return () => {
      window.removeEventListener('blur', CancelGesture);
      window.removeEventListener('pointerup', HandleWindowPointerUp);
      ClearHoldTimer(hold_timer_id_ref);
    };
  }, [CancelGesture]);

  const ReadMatchingGesture = (
    pointer_event: PointerEvent<HTMLDivElement>
  ): ScrubGesture | null => {
    const gesture = gesture_ref.current;

    if (gesture === null || gesture.pointer_id !== pointer_event.pointerId) {
      return null;
    }

    return gesture;
  };

  const ApplyScrubPosition = (gesture: ScrubGesture) => {
    FollowTarget(ReadScrubOffset(gesture));
    set_scrub_index(
      FindNearestNavigationIndex(
        ReadAxisPosition(gesture, gesture.latest_point),
        gesture.item_center_positions_pixels
      )
    );
  };

  const BeginScrub = () => {
    const gesture = gesture_ref.current;

    if (gesture === null || gesture.is_scrubbing) return;

    ClearHoldTimer(hold_timer_id_ref);

    try {
      gesture.container_element.setPointerCapture(gesture.pointer_id);
    } catch (capture_error) {
      if (!IsNotFoundError(capture_error)) throw capture_error;

      CancelGesture();

      return;
    }

    const scrubbing_gesture: ScrubGesture = { ...gesture, is_scrubbing: true };

    gesture_ref.current = scrubbing_gesture;
    StartFollow(
      ReadRenderedLensOffset(scrubbing_gesture) ??
        ReadScrubOffset(scrubbing_gesture),
      CreateScrubFrameWriter(scrubbing_gesture)
    );
    ApplyScrubPosition(scrubbing_gesture);
    set_lens_phase('scrubbing');
  };

  const HandlePointerDown = (pointer_event: PointerEvent<HTMLDivElement>) => {
    if (!pointer_event.isPrimary) return;
    if (pointer_event.button !== PRIMARY_POINTER_BUTTON) return;
    if (HasModifierKey(pointer_event)) return;

    CancelGesture();
    release_time_stamp_ms_ref.current = null;
    set_lens_phase('idle');
    set_pending_selection(null);

    const gesture = CreateScrubGesture(pointer_event);

    if (gesture === null) return;

    gesture_ref.current = gesture;
    hold_timer_id_ref.current = window.setTimeout(
      BeginScrub,
      SCRUB_HOLD_DELAY_MS
    );
  };

  const HandlePointerMove = (pointer_event: PointerEvent<HTMLDivElement>) => {
    const gesture = ReadMatchingGesture(pointer_event);

    if (gesture === null) return;

    const moved_gesture: ScrubGesture = {
      ...gesture,
      latest_point: ReadPointerPoint(pointer_event)
    };

    gesture_ref.current = moved_gesture;

    if (moved_gesture.is_scrubbing) {
      ApplyScrubPosition(moved_gesture);

      return;
    }

    if (
      HasPassedScrubMoveThreshold(
        moved_gesture.start_point,
        moved_gesture.latest_point
      )
    ) {
      BeginScrub();
    }
  };

  const HandlePointerUp = (pointer_event: PointerEvent<HTMLDivElement>) => {
    if (pointer_event.button !== PRIMARY_POINTER_BUTTON) return;

    const gesture = ReadMatchingGesture(pointer_event);

    if (gesture === null) return;

    if (!gesture.is_scrubbing) {
      CancelGesture();

      return;
    }

    const target_index = FindNearestNavigationIndex(
      ReadAxisPosition(gesture, ReadPointerPoint(pointer_event)),
      gesture.item_center_positions_pixels
    );

    release_time_stamp_ms_ref.current = pointer_event.timeStamp;
    CancelGesture();

    if (target_index === active_index) {
      set_pending_selection(null);

      return;
    }

    set_pending_selection({
      index: target_index,
      source_pathname: current_pathname
    });
    gesture.item_elements[target_index].click();
  };

  const HandleClickCapture = (click_event: MouseEvent<HTMLDivElement>) => {
    const should_suppress_click = ShouldSuppressNativeClick(
      {
        is_trusted: click_event.nativeEvent.isTrusted,
        click_detail: click_event.detail,
        click_time_stamp_ms: click_event.timeStamp
      },
      release_time_stamp_ms_ref.current
    );

    if (!should_suppress_click) return;

    click_event.preventDefault();
    click_event.stopPropagation();
    release_time_stamp_ms_ref.current = null;
  };

  const HandlePointerCancel = (pointer_event: PointerEvent<HTMLDivElement>) => {
    if (ReadMatchingGesture(pointer_event) === null) return;

    CancelGesture();
  };

  const HandleLostPointerCapture = (
    pointer_event: PointerEvent<HTMLDivElement>
  ) => {
    if (pointer_event.target !== pointer_event.currentTarget) return;

    HandlePointerCancel(pointer_event);
  };

  const HandleContextMenu = (
    context_menu_event: MouseEvent<HTMLDivElement>
  ) => {
    if (gesture_ref.current === null) return;

    context_menu_event.preventDefault();
  };

  const HandleLensTransitionFinish = (
    transition_event: TransitionEvent<HTMLSpanElement>
  ) => {
    if (transition_event.target !== transition_event.currentTarget) return;
    if (transition_event.propertyName !== LENS_TRACK_TRANSITION_PROPERTY) {
      return;
    }

    set_lens_phase(current_phase =>
      current_phase === 'settling' ? 'idle' : current_phase
    );
  };

  return {
    lens_phase,
    selected_index:
      lens_phase === 'scrubbing'
        ? scrub_index
        : (pending_selection?.index ?? null),
    HandleClickCapture,
    HandleContextMenu,
    HandleLensTransitionFinish,
    HandleLostPointerCapture,
    HandlePointerCancel,
    HandlePointerDown,
    HandlePointerMove,
    HandlePointerUp
  };
}
