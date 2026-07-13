import { Cn } from '@/lib/utils';
import {
  APP_BOTTOM_NAV_GRID_CLASS_NAME,
  APP_BOTTOM_NAV_ITEM_CLASS_NAME
} from '../constants/app-bottom-nav-layout';
import { APP_NAVIGATION_ITEMS } from '../constants/app-navigation';
import { NavigationItemFace } from './navigation-item-face';

import type { RefCallback, TransitionEvent } from 'react';
import type { NavigationAxis } from '../services/navigation-scrub-rules';

interface NavigationLensProps {
  readonly axis: NavigationAxis;
  readonly active_index: number;
  readonly canvas_ref: RefCallback<HTMLCanvasElement>;
  readonly track_ref: RefCallback<HTMLSpanElement>;
  readonly OnTransitionFinish: (
    transition_event: TransitionEvent<HTMLSpanElement>
  ) => void;
}

const TRACK_PLACEMENT_CLASS_NAMES: Readonly<Record<NavigationAxis, string>> =
  Object.freeze({
    x: 'inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/3)] min-[112.5rem]:hidden',
    y: 'inset-x-1.5 top-1.5 hidden h-[calc((100%-0.75rem)/3)] min-[112.5rem]:block'
  });

export function NavigationLens({
  axis,
  active_index,
  canvas_ref,
  track_ref,
  OnTransitionFinish
}: NavigationLensProps) {
  return (
    <span
      ref={track_ref}
      aria-hidden="true"
      data-axis={axis}
      data-navigation-lens-track
      className={Cn(
        'app-bottom-nav-lens-track absolute rounded-(--app-bottom-nav-item-radius)',
        TRACK_PLACEMENT_CLASS_NAMES[axis]
      )}
      onTransitionCancel={OnTransitionFinish}
      onTransitionEnd={OnTransitionFinish}
    >
      <span data-navigation-lens className="app-bottom-nav-lens">
        <span className="app-bottom-nav-lens-view">
          <span
            data-navigation-lens-scene
            className={Cn(
              'app-bottom-nav-lens-scene',
              APP_BOTTOM_NAV_GRID_CLASS_NAME
            )}
          >
            <span className="app-bottom-nav-lens-bar" />
            {APP_NAVIGATION_ITEMS.map((navigation_item, navigation_index) => (
              <span
                key={navigation_item.href}
                className={Cn(
                  'app-bottom-nav-lens-item text-primary',
                  APP_BOTTOM_NAV_ITEM_CLASS_NAME,
                  navigation_index === active_index && 'font-semibold'
                )}
              >
                <NavigationItemFace navigation_item={navigation_item} />
              </span>
            ))}
          </span>
        </span>
        <canvas
          ref={canvas_ref}
          data-navigation-lens-canvas
          className="app-bottom-nav-lens-canvas"
        />
      </span>
    </span>
  );
}
