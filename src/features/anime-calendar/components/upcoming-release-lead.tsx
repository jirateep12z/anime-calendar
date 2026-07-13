'use client';

import {
  CalculateBroadcastStatus,
  FormatBangkokTime,
  FormatCompactScheduleCountdown
} from '@/features/anime-schedule';
import {
  AnimeArtBackdrop,
  AnimeArtScrim
} from '@/features/anime-schedule/client';
import { Cn } from '@/lib/utils';
import { UseCalendarTime } from '../hooks/use-current-time';
import { FormatReleaseDayLabel } from '../services/format-release-day-label';

import type { ScheduleEntry } from '@/features/anime-schedule';

const ENTRY_FADE_CLASS_NAME =
  'animate-in fade-in-0 duration-300 motion-reduce:animate-none';

interface UpcomingReleaseSummaryProps {
  readonly schedule_entry: ScheduleEntry;
  readonly is_airing: boolean;
  readonly now_seconds: number;
  readonly className?: string;
}

function UpcomingReleaseSummary({
  schedule_entry,
  is_airing,
  now_seconds,
  className
}: UpcomingReleaseSummaryProps) {
  const day_label = is_airing
    ? null
    : FormatReleaseDayLabel(schedule_entry.airing_date, now_seconds);

  return (
    <span
      className={Cn(
        'flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6',
        className
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span className="line-clamp-2 text-2xl leading-tight font-bold tracking-tight text-balance lg:text-4xl lg:leading-tight">
          {schedule_entry.title.primary}
        </span>
        <span className="text-foreground/90 mt-[3px] text-sm tabular-nums lg:text-base">
          ตอน {schedule_entry.episode_number},{' '}
          {day_label !== null ? `${day_label} ` : null}
          {FormatBangkokTime(schedule_entry.airing_at)} ถึง{' '}
          {FormatBangkokTime(schedule_entry.ends_at)} น.
        </span>
      </span>
      <span className="flex shrink-0 flex-col sm:text-right">
        <span className="text-foreground/90 text-sm">
          {is_airing ? (
            <>
              <span className="font-semibold">
                <span
                  className="on-air-dot mr-1.5 inline-block size-[9px]"
                  aria-hidden="true"
                />
                กำลังฉาย
              </span>{' '}
              จบในอีก
            </>
          ) : (
            'เริ่มในอีก'
          )}
        </span>
        <span className="text-xl leading-tight font-bold tabular-nums lg:text-2xl lg:leading-tight">
          {FormatCompactScheduleCountdown(schedule_entry, now_seconds)}
        </span>
      </span>
    </span>
  );
}

interface UpcomingReleaseLeadProps {
  readonly schedule_entry: ScheduleEntry;
  readonly is_entry_animated: boolean;
  readonly HandleOpenEntry: (schedule_entry: ScheduleEntry) => void;
}

export function UpcomingReleaseLead({
  schedule_entry,
  is_entry_animated,
  HandleOpenEntry
}: UpcomingReleaseLeadProps) {
  const now_seconds = UseCalendarTime();
  const is_airing =
    CalculateBroadcastStatus(schedule_entry, now_seconds) === 'AIRING';
  const aired_percentage =
    ((now_seconds - schedule_entry.airing_at) /
      (schedule_entry.ends_at - schedule_entry.airing_at)) *
    100;

  return (
    <button
      type="button"
      className="brand-screen focus-visible:outline-ring relative isolate flex min-h-[240px] w-full min-w-0 items-end overflow-hidden text-left focus-visible:outline-3 focus-visible:-outline-offset-3 lg:min-h-[270px]"
      onClick={() => HandleOpenEntry(schedule_entry)}
    >
      <AnimeArtBackdrop
        key={`backdrop-${schedule_entry.anilist_schedule_id}`}
        banner_image_url={schedule_entry.banner_image_url}
        cover_image_large_url={schedule_entry.cover_image_large_url}
        cover_image_url={schedule_entry.cover_image_url}
        className={is_entry_animated ? ENTRY_FADE_CLASS_NAME : undefined}
      />
      <span className="sr-only">เปิดรายละเอียด</span>
      <span className="relative w-full min-w-0 p-[15px] lg:p-6">
        <AnimeArtScrim />
        <UpcomingReleaseSummary
          key={`summary-${schedule_entry.anilist_schedule_id}`}
          schedule_entry={schedule_entry}
          is_airing={is_airing}
          now_seconds={now_seconds}
          className={
            is_entry_animated
              ? Cn(ENTRY_FADE_CLASS_NAME, 'slide-in-from-right-4')
              : undefined
          }
        />
      </span>
      {is_airing ? (
        <span
          className="bg-secondary absolute inset-x-0 bottom-0 h-[3px]"
          aria-hidden="true"
        >
          <span
            className="block h-full bg-(--brand-on-air)"
            style={{ width: `${aired_percentage}%` }}
          />
        </span>
      ) : null}
    </button>
  );
}
