'use client';

import { CalculateBroadcastStatus } from '@/features/anime-schedule';
import { Cn } from '@/lib/utils';
import { UseCalendarTime } from '../hooks/use-current-time';
import { FormatReleaseDayLabel } from '../services/format-release-day-label';

import type { ScheduleEntry } from '@/features/anime-schedule';

interface UpcomingReleaseQueueRowProps {
  readonly schedule_entry: ScheduleEntry;
  readonly is_selected: boolean;
  readonly is_simultaneous: boolean;
  readonly HandleSelectEntry: (schedule_entry: ScheduleEntry) => void;
}

export function UpcomingReleaseQueueRow({
  schedule_entry,
  is_selected,
  is_simultaneous,
  HandleSelectEntry
}: UpcomingReleaseQueueRowProps) {
  const now_seconds = UseCalendarTime();
  const is_airing =
    CalculateBroadcastStatus(schedule_entry, now_seconds) === 'AIRING';
  const day_label = FormatReleaseDayLabel(
    schedule_entry.airing_date,
    now_seconds
  );
  const simultaneous_label = is_simultaneous ? 'พร้อมกัน' : null;

  return (
    <button
      type="button"
      aria-pressed={is_selected}
      className={Cn(
        'focus-visible:outline-ring grid min-h-[54px] w-full grid-cols-[60px_minmax(0,1fr)_auto] items-center gap-3 px-[15px] py-1.5 text-left text-sm transition-colors focus-visible:outline-3 focus-visible:-outline-offset-3 motion-reduce:transition-none lg:grid-cols-[75px_minmax(0,1fr)_auto] lg:px-6',
        is_selected
          ? 'bg-accent font-semibold shadow-[inset_3px_0_0_var(--primary)]'
          : 'hover:bg-accent/50'
      )}
      onClick={() => HandleSelectEntry(schedule_entry)}
    >
      <span className="sr-only">แสดงในแบนเนอร์</span>
      <span className="flex flex-col">
        <span className="text-base leading-tight font-semibold tabular-nums">
          {schedule_entry.airing_time}
        </span>
        {is_airing ? (
          <span className="text-xs font-medium text-(color:--brand-on-air)">
            กำลังฉาย
          </span>
        ) : (simultaneous_label ?? day_label) !== null ? (
          <span className="text-muted-foreground text-xs">
            {simultaneous_label ?? day_label}
          </span>
        ) : null}
      </span>
      <span className="line-clamp-1 lg:line-clamp-2">
        {schedule_entry.title.primary}
      </span>
      <span className="text-muted-foreground tabular-nums">
        ตอน {schedule_entry.episode_number}
      </span>
    </button>
  );
}
