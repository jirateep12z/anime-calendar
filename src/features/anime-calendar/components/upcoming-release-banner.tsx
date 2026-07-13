'use client';

import { CalendarClockIcon } from 'lucide-react';
import { useState } from 'react';

import { Cn } from '@/lib/utils';
import { UpcomingReleaseLead } from './upcoming-release-lead';
import { UpcomingReleaseQueueRow } from './upcoming-release-queue-row';

import type { ScheduleEntry } from '@/features/anime-schedule';

interface UpcomingReleaseBannerProps {
  readonly schedule_entries: readonly ScheduleEntry[];
  readonly HandleOpenEntry: (schedule_entry: ScheduleEntry) => void;
}

export function UpcomingReleaseBanner({
  schedule_entries,
  HandleOpenEntry
}: UpcomingReleaseBannerProps) {
  const [selected_schedule_id, SetSelectedScheduleId] = useState<number | null>(
    null
  );
  const [next_entry] = schedule_entries;

  if (next_entry === undefined) {
    return (
      <section
        aria-labelledby="upcoming-release-title"
        className="brand-screen rounded-xl border p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <CalendarClockIcon
            className="text-muted-foreground size-5"
            aria-hidden="true"
          />
          <div>
            <h2 id="upcoming-release-title" className="font-semibold">
              กำลังรอออกอากาศ
            </h2>
            <p className="text-muted-foreground text-sm">
              ยังไม่มีรายการที่กำลังจะออกอากาศ
            </p>
          </div>
        </div>
      </section>
    );
  }

  const lead_entry =
    schedule_entries.find(
      schedule_entry =>
        schedule_entry.anilist_schedule_id === selected_schedule_id
    ) ?? next_entry;
  const has_queue = schedule_entries.length > 1;

  function HandleSelectEntry(schedule_entry: ScheduleEntry) {
    if (schedule_entry.anilist_schedule_id === lead_entry.anilist_schedule_id) {
      return;
    }

    SetSelectedScheduleId(schedule_entry.anilist_schedule_id);
  }

  return (
    <section
      aria-labelledby="upcoming-release-title"
      data-testid="upcoming-release-banner"
      className={Cn(
        'bg-card text-card-foreground relative grid overflow-hidden rounded-xl border',
        has_queue && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'
      )}
    >
      <h2 id="upcoming-release-title" className="sr-only">
        คิวออกอากาศ
      </h2>
      <UpcomingReleaseLead
        schedule_entry={lead_entry}
        is_entry_animated={selected_schedule_id !== null}
        HandleOpenEntry={HandleOpenEntry}
      />
      {has_queue ? (
        <ul className="grid auto-rows-fr divide-y border-t lg:border-t-0 lg:border-l">
          {schedule_entries.map(schedule_entry => (
            <li key={schedule_entry.anilist_schedule_id} className="grid">
              <UpcomingReleaseQueueRow
                schedule_entry={schedule_entry}
                is_selected={
                  schedule_entry.anilist_schedule_id ===
                  lead_entry.anilist_schedule_id
                }
                is_simultaneous={
                  schedule_entry !== next_entry &&
                  schedule_entry.airing_at === next_entry.airing_at
                }
                HandleSelectEntry={HandleSelectEntry}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
