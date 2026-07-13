'use client';

import './app-loading.css';

import { useEffect, useRef, useState } from 'react';

import { Cn } from '@/lib/utils';
import {
  APP_LOADING_DELAY_NOTICE_MS,
  APP_LOADING_MINIMUM_DURATION_MS
} from '../constants/app-loading';
import { UseAppLoadingState } from '../hooks/use-app-loading-state';
import { GetAppLoadingTime } from '../services/app-loading-clock';
import { MarkAppLoadingDelayed } from '../services/app-loading-store';
import { AppLoadingAnimation } from './app-loading-animation';
import { AppLoadingRouteFinisher } from './app-loading-route-finisher';

import type { CSSProperties, ReactNode } from 'react';

interface AppLoadingBoundaryProps {
  readonly children: ReactNode;
}

const APP_LOADING_OVERLAY_STYLE = {
  '--app-loading-minimum-duration': `${APP_LOADING_MINIMUM_DURATION_MS}ms`
} as CSSProperties;

export function AppLoadingBoundary({ children }: AppLoadingBoundaryProps) {
  const loading_state = UseAppLoadingState();
  const mounted_at_ref = useRef(GetAppLoadingTime());
  const [is_overlay_visible, set_is_overlay_visible] = useState(true);

  if (loading_state.is_loading && !is_overlay_visible) {
    set_is_overlay_visible(true);
  }

  useEffect(() => {
    if (loading_state.is_loading) return;

    const loading_started_at =
      loading_state.started_at ?? mounted_at_ref.current;
    const elapsed_time = GetAppLoadingTime() - loading_started_at;
    const remaining_duration = Math.max(
      0,
      APP_LOADING_MINIMUM_DURATION_MS - elapsed_time
    );
    const finish_timer_id = window.setTimeout(() => {
      set_is_overlay_visible(false);
    }, remaining_duration);

    return () => window.clearTimeout(finish_timer_id);
  }, [loading_state]);

  useEffect(() => {
    if (!loading_state.is_loading) return;

    const delay_notice_timer_id = window.setTimeout(() => {
      MarkAppLoadingDelayed();
    }, APP_LOADING_DELAY_NOTICE_MS);

    return () => window.clearTimeout(delay_notice_timer_id);
  }, [loading_state.is_loading]);

  return (
    <>
      <AppLoadingRouteFinisher />
      <div
        data-loading={is_overlay_visible}
        style={APP_LOADING_OVERLAY_STYLE}
        className="app-loading-overlay bg-background fixed inset-0 z-[9999] flex items-center justify-center"
        aria-hidden={is_overlay_visible ? undefined : true}
        inert={is_overlay_visible ? undefined : true}
      >
        <AppLoadingAnimation is_delayed={loading_state.is_delayed} />
      </div>
      <div
        className={Cn(is_overlay_visible ? 'hidden' : 'contents')}
        aria-hidden={is_overlay_visible ? true : undefined}
      >
        {children}
      </div>
    </>
  );
}
