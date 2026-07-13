import {
  FormatBangkokDate,
  FormatScheduleTabLabel
} from '@/features/anime-schedule';

const SECONDS_PER_DAY = 86_400;

export function FormatReleaseDayLabel(
  airing_date: string,
  now_seconds: number
): string | null {
  if (airing_date === FormatBangkokDate(now_seconds)) {
    return null;
  }

  if (airing_date === FormatBangkokDate(now_seconds + SECONDS_PER_DAY)) {
    return 'พรุ่งนี้';
  }

  const { weekday_label, date_label } = FormatScheduleTabLabel(airing_date);

  return `${weekday_label} ${date_label}`;
}
