import 'server-only';

import { cacheLife as SetCacheLife } from 'next/cache';

import { FetchAniListSchedule } from '../api/anilist-client';
import { TransformAniListSchedules } from './transform-schedule';

import type { ScheduleInitialData, ScheduleRange } from '../types/schedule';

const SHARED_SCHEDULE_LIFETIME = {
  stale: 6 * 60,
  revalidate: 6 * 60,
  expire: 60 * 60
};
const SCHEDULE_FETCH_TIMEOUT_MILLISECONDS = 12_000;

export async function ReadSharedSchedule(
  range: ScheduleRange
): Promise<ScheduleInitialData> {
  'use cache: remote';
  SetCacheLife(SHARED_SCHEDULE_LIFETIME);

  const raw_schedules = await FetchAniListSchedule(
    range,
    AbortSignal.timeout(SCHEDULE_FETCH_TIMEOUT_MILLISECONDS)
  );

  return {
    range_start_date: range.range_start_date,
    schedule_entries: TransformAniListSchedules(raw_schedules),
    cached_at: Date.now()
  };
}
