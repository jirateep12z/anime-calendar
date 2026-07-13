import { CalendarClient } from '@/features/anime-calendar/client';
import { CreateBangkokScheduleRange } from '@/features/anime-schedule';
import { ReadSharedSchedule } from '@/features/anime-schedule/server';
import { SITE_ORIGIN } from '@/lib/site-metadata';

import type { ScheduleInitialData } from '@/features/anime-schedule';
import type { Metadata } from 'next';
import { connection } from 'next/server';

export const metadata: Metadata = {
  title: 'Anime Calendar | ตารางอนิเมะ',
  description: 'ตารางออกอากาศอนิเมะ 7 วันตามเวลาไทย',
  alternates: {
    canonical: '/calendar/'
  },
  openGraph: {
    title: 'Anime Calendar | ตารางอนิเมะ',
    description: 'ตารางออกอากาศอนิเมะ 7 วันตามเวลาไทย',
    type: 'website',
    locale: 'th_TH',
    siteName: 'Anime Calendar',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Anime Calendar upcoming release'
      }
    ]
  }
};

const WEBSITE_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Anime Calendar',
  description: 'ตารางออกอากาศอนิเมะ 7 วันตามเวลาไทย',
  url: SITE_ORIGIN.toString(),
  inLanguage: 'th-TH'
} as const;

async function ReadInitialScheduleData(
  now: Date
): Promise<ScheduleInitialData | null> {
  try {
    return await ReadSharedSchedule(CreateBangkokScheduleRange(now));
  } catch {
    return null;
  }
}

export default async function CalendarPage() {
  await connection();
  const now = new Date();
  const initial_schedule_data = await ReadInitialScheduleData(now);
  const initial_now_seconds =
    initial_schedule_data === null ? 0 : Math.floor(now.getTime() / 1000);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(WEBSITE_STRUCTURED_DATA)
        }}
      />
      <CalendarClient
        initial_schedule_data={initial_schedule_data}
        initial_now_seconds={initial_now_seconds}
      />
    </>
  );
}
