'use client';

import './app-bottom-nav.css';

import Link from 'next/link';
import { useState } from 'react';

import { AppLoadingLinkStatus } from '@/features/app-loading';
import { Cn } from '@/lib/utils';
import {
  APP_BOTTOM_NAV_BOTTOM_OFFSET,
  APP_BOTTOM_NAV_GRID_CLASS_NAME,
  APP_BOTTOM_NAV_ITEM_CLASS_NAME,
  NAVIGATION_LENS_EXPANSION_PIXELS
} from '../constants/app-bottom-nav-layout';
import { APP_NAVIGATION_ITEMS } from '../constants/app-navigation';
import { UseLayoutChangeTransitionSuppression } from '../hooks/use-layout-change-transition-suppression';
import { UseLensLiftPainting } from '../hooks/use-lens-lift-painting';
import { UseLensPainter } from '../hooks/use-lens-painter';
import { UseLensRefraction } from '../hooks/use-lens-refraction';
import { UseNavigationScrub } from '../hooks/use-navigation-scrub';
import { UseNormalizedPathname } from '../hooks/use-normalized-pathname';
import { UseScrollHidden } from '../hooks/use-scroll-hidden';
import {
  LENS_FILTER_AREA_CROSS_RATIO,
  LENS_FILTER_AREA_MAIN_RATIO,
  LENS_OVERSCAN_PIXELS
} from '../services/lens-refraction';
import { NavigationItemFace } from './navigation-item-face';
import { NavigationLens } from './navigation-lens';
import { NavigationLensFilter } from './navigation-lens-filter';

import type { CSSProperties, FocusEvent, PointerEvent } from 'react';

const SIDE_RAIL_MEDIA_QUERY = '(min-width: 112.5rem)';
const NAVIGATION_STYLE = Object.freeze({
  '--app-bottom-nav-offset': APP_BOTTOM_NAV_BOTTOM_OFFSET,
  '--navigation-lens-area-cross-ratio': LENS_FILTER_AREA_CROSS_RATIO,
  '--navigation-lens-area-main-ratio': LENS_FILTER_AREA_MAIN_RATIO,
  '--navigation-lens-expansion': `${NAVIGATION_LENS_EXPANSION_PIXELS}px`,
  '--navigation-lens-overscan': `${LENS_OVERSCAN_PIXELS}px`
}) as CSSProperties;
const NO_NAVIGATION_INDEX = -1;
const MOUSE_POINTER_TYPE = 'mouse';

interface NavigationItemToneState {
  readonly is_lens_lifted: boolean;
  readonly is_selected: boolean;
  readonly is_highlighted: boolean;
}

function ReadNavigationItemToneClassName(
  item_tone_state: NavigationItemToneState
): string {
  if (item_tone_state.is_lens_lifted) return 'text-muted-foreground';
  if (item_tone_state.is_selected) return 'text-primary';
  if (item_tone_state.is_highlighted) return 'text-foreground';

  return 'text-muted-foreground';
}

export function AppBottomNav() {
  const normalized_pathname = UseNormalizedPathname();
  const is_scroll_hidden = UseScrollHidden();
  const navigation_ref = UseLayoutChangeTransitionSuppression<HTMLElement>(
    SIDE_RAIL_MEDIA_QUERY
  );
  const {
    painter_status,
    has_loaded_scene,
    LoadLensScene,
    MoveLens,
    ObserveLensCanvas,
    PaintLens
  } = UseLensPainter();
  const { lens_refraction, ObserveLensTrack } = UseLensRefraction(
    painter_status === 'unavailable'
  );
  const [highlighted_index, set_highlighted_index] = useState<number | null>(
    null
  );
  const active_index = APP_NAVIGATION_ITEMS.findIndex(
    navigation_item => navigation_item.href === normalized_pathname
  );
  const navigation_scrub = UseNavigationScrub({
    active_index,
    current_pathname: normalized_pathname,
    OnLensFrameWrite: MoveLens,
    OnScrubStart: LoadLensScene
  });

  UseLensLiftPainting(navigation_scrub.lens_phase, PaintLens);

  const is_lens_lifted = navigation_scrub.lens_phase === 'scrubbing';
  const selected_index = navigation_scrub.selected_index ?? active_index;
  const indicator_index =
    navigation_scrub.selected_index ?? highlighted_index ?? active_index;
  const is_indicator_visible = indicator_index !== NO_NAVIGATION_INDEX;

  const HandleNavigationBlur = (focus_event: FocusEvent<HTMLDivElement>) => {
    if (focus_event.currentTarget.contains(focus_event.relatedTarget)) return;

    set_highlighted_index(null);
  };

  const HandleNavigationPointerEnter = (
    navigation_index: number,
    pointer_event: PointerEvent<HTMLAnchorElement>
  ) => {
    if (pointer_event.pointerType !== MOUSE_POINTER_TYPE) return;

    set_highlighted_index(navigation_index);
  };

  return (
    <nav
      ref={navigation_ref}
      aria-label="เมนูหลัก"
      data-scroll-hidden={is_scroll_hidden}
      style={NAVIGATION_STYLE}
      className="app-bottom-nav fixed right-[calc(1rem+var(--removed-body-scroll-bar-size,0px))] bottom-(--app-bottom-nav-offset) left-4 z-40 mx-auto max-w-md rounded-(--app-bottom-nav-radius) border border-transparent transition-[transform] duration-300 ease-out data-[layout-changing=true]:transition-none motion-reduce:transition-none max-[112.5rem]:data-[scroll-hidden=true]:not-focus-within:[transform:translateY(calc(100%+var(--app-bottom-nav-offset)))] min-[112.5rem]:top-1/2 min-[112.5rem]:right-[calc(1rem+env(safe-area-inset-right)+var(--removed-body-scroll-bar-size,0px))] min-[112.5rem]:bottom-auto min-[112.5rem]:left-auto min-[112.5rem]:mx-0 min-[112.5rem]:-translate-y-1/2 min-[112.5rem]:data-[scroll-hidden=true]:not-focus-within:[transform:translateX(calc(100%+1rem+env(safe-area-inset-right)+var(--removed-body-scroll-bar-size,0px)))]"
    >
      <span
        aria-hidden="true"
        className="bg-background/90 pointer-events-none absolute -inset-px rounded-[inherit] border backdrop-blur"
      />
      <div
        data-lens-phase={navigation_scrub.lens_phase}
        data-lens-renderer={has_loaded_scene ? 'webgl' : 'svg'}
        className={Cn(
          '@container relative touch-none select-none [-webkit-touch-callout:none]',
          APP_BOTTOM_NAV_GRID_CLASS_NAME
        )}
        style={
          {
            '--navigation-indicator-index': indicator_index,
            '--navigation-lens-filter':
              lens_refraction === null
                ? 'none'
                : `url("#${lens_refraction.filter_id}")`
          } as CSSProperties
        }
        onBlur={HandleNavigationBlur}
        onClickCapture={navigation_scrub.HandleClickCapture}
        onContextMenu={navigation_scrub.HandleContextMenu}
        onLostPointerCapture={navigation_scrub.HandleLostPointerCapture}
        onPointerCancel={navigation_scrub.HandlePointerCancel}
        onPointerDown={navigation_scrub.HandlePointerDown}
        onPointerLeave={() => set_highlighted_index(null)}
        onPointerMove={navigation_scrub.HandlePointerMove}
        onPointerUp={navigation_scrub.HandlePointerUp}
      >
        {lens_refraction !== null && (
          <NavigationLensFilter
            key={lens_refraction.filter_id}
            filter_id={lens_refraction.filter_id}
            map_url={lens_refraction.map_url}
          />
        )}
        {is_indicator_visible && (
          <>
            <NavigationLens
              axis="x"
              active_index={active_index}
              canvas_ref={ObserveLensCanvas}
              track_ref={ObserveLensTrack}
              OnTransitionFinish={navigation_scrub.HandleLensTransitionFinish}
            />
            <NavigationLens
              axis="y"
              active_index={active_index}
              canvas_ref={ObserveLensCanvas}
              track_ref={ObserveLensTrack}
              OnTransitionFinish={navigation_scrub.HandleLensTransitionFinish}
            />
          </>
        )}
        {APP_NAVIGATION_ITEMS.map((navigation_item, navigation_index) => {
          const is_active = navigation_index === active_index;
          const is_highlighted = navigation_index === indicator_index;

          return (
            <Link
              key={navigation_item.href}
              href={navigation_item.href}
              prefetch={false}
              draggable={false}
              aria-current={is_active ? 'page' : undefined}
              data-navigation-item
              data-highlighted={is_highlighted}
              className={Cn(
                'focus-visible:ring-ring/50 relative rounded-(--app-bottom-nav-item-radius) outline-none focus-visible:ring-3 focus-visible:ring-inset',
                APP_BOTTOM_NAV_ITEM_CLASS_NAME,
                is_active && 'font-semibold',
                ReadNavigationItemToneClassName({
                  is_lens_lifted,
                  is_selected: navigation_index === selected_index,
                  is_highlighted
                })
              )}
              onFocus={() => set_highlighted_index(navigation_index)}
              onPointerEnter={pointer_event =>
                HandleNavigationPointerEnter(navigation_index, pointer_event)
              }
            >
              <AppLoadingLinkStatus />
              <NavigationItemFace navigation_item={navigation_item} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
