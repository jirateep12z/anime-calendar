import { CalculateBroadcastStatus } from './schedule-time';

import type { ScheduleEntry } from '../types/schedule';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;

function FormatCountdownDuration(duration_seconds: number): string {
  const safe_duration_seconds = Math.max(0, Math.floor(duration_seconds));
  const days = Math.floor(safe_duration_seconds / 86_400);
  const hours = Math.floor((safe_duration_seconds % 86_400) / 3_600);
  const minutes = Math.floor((safe_duration_seconds % 3_600) / 60);
  const seconds = safe_duration_seconds % 60;

  return (
    [
      days > 0 ? `${days} วัน` : null,
      hours > 0 ? `${hours} ชั่วโมง` : null,
      minutes > 0 ? `${minutes} นาที` : null,
      seconds > 0 ? `${seconds} วินาที` : null
    ]
      .filter(
        (duration_part): duration_part is string => duration_part !== null
      )
      .join(' ') || 'น้อยกว่า 1 วินาที'
  );
}

export function FormatScheduleCountdownDuration(
  schedule_entry: Pick<ScheduleEntry, 'airing_at' | 'ends_at'>,
  now_seconds: number
): string {
  const broadcast_status = CalculateBroadcastStatus(
    schedule_entry,
    now_seconds
  );

  if (broadcast_status === 'UPCOMING') {
    return FormatCountdownDuration(schedule_entry.airing_at - now_seconds);
  }

  if (broadcast_status === 'AIRING') {
    return FormatCountdownDuration(schedule_entry.ends_at - now_seconds);
  }

  return 'ออกอากาศแล้ว';
}

export function FormatCompactScheduleCountdown(
  schedule_entry: Pick<ScheduleEntry, 'airing_at' | 'ends_at'>,
  now_seconds: number
): string {
  const broadcast_status = CalculateBroadcastStatus(
    schedule_entry,
    now_seconds
  );

  if (broadcast_status === 'AIRED') {
    return 'ออกอากาศแล้ว';
  }

  const target_seconds =
    broadcast_status === 'UPCOMING'
      ? schedule_entry.airing_at
      : schedule_entry.ends_at;
  const remaining_seconds = target_seconds - now_seconds;

  return FormatCountdownDuration(
    remaining_seconds >= SECONDS_PER_HOUR
      ? remaining_seconds - (remaining_seconds % SECONDS_PER_MINUTE)
      : remaining_seconds
  );
}

export function FormatScheduleCountdown(
  schedule_entry: Pick<ScheduleEntry, 'airing_at' | 'ends_at'>,
  now_seconds: number
): string {
  const broadcast_status = CalculateBroadcastStatus(
    schedule_entry,
    now_seconds
  );

  if (broadcast_status === 'UPCOMING') {
    return `เริ่มในอีก ${FormatCountdownDuration(schedule_entry.airing_at - now_seconds)}`;
  }

  if (broadcast_status === 'AIRING') {
    return `จบในอีก ${FormatCountdownDuration(schedule_entry.ends_at - now_seconds)}`;
  }

  return 'ออกอากาศแล้ว';
}
