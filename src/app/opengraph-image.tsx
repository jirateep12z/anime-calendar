import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

import { CalculateBroadcastStatus } from '@/features/anime-schedule';
import { FetchUpcomingScheduleEntry } from '@/features/anime-schedule/server';

import type { ScheduleEntry } from '@/features/anime-schedule';

export const alt = 'Anime Calendar upcoming release';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const FALLBACK_IMAGE_DATA_URI = `data:image/png;base64,${readFileSync(
  join(process.cwd(), 'public/anime-mascot.png')
).toString('base64')}`;
const MAX_COVER_IMAGE_BYTES = 6_000_000;

interface BackgroundArt {
  readonly data_uri: string;
  readonly is_banner: boolean;
}

function IsSafeImageUrl(image_url: string | null): image_url is string {
  if (image_url === null) {
    return false;
  }

  try {
    const parsed_url = new URL(image_url);

    return parsed_url.protocol === 'https:' || parsed_url.protocol === 'http:';
  } catch {
    return false;
  }
}

async function FetchImageDataUri(
  image_url: string | null
): Promise<string | null> {
  if (!IsSafeImageUrl(image_url)) {
    return null;
  }

  try {
    const response = await fetch(image_url, {
      signal: AbortSignal.timeout(9_000)
    });
    const content_type = response.headers.get('content-type')?.split(';')[0];
    const content_length = Number(response.headers.get('content-length') ?? 0);

    if (
      !response.ok ||
      content_type?.startsWith('image/') !== true ||
      (content_length > 0 && content_length > MAX_COVER_IMAGE_BYTES)
    ) {
      return null;
    }

    const image_buffer = Buffer.from(await response.arrayBuffer());

    if (image_buffer.byteLength > MAX_COVER_IMAGE_BYTES) {
      return null;
    }

    return `data:${content_type};base64,${image_buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

async function FetchBackgroundArt(
  schedule_entry: ScheduleEntry | null
): Promise<BackgroundArt> {
  const [banner_data_uri, large_cover_data_uri, cover_data_uri] =
    await Promise.all([
      FetchImageDataUri(schedule_entry?.banner_image_url ?? null),
      FetchImageDataUri(schedule_entry?.cover_image_large_url ?? null),
      FetchImageDataUri(schedule_entry?.cover_image_url ?? null)
    ]);

  if (banner_data_uri !== null) {
    return { data_uri: banner_data_uri, is_banner: true };
  }

  return {
    data_uri: large_cover_data_uri ?? cover_data_uri ?? FALLBACK_IMAGE_DATA_URI,
    is_banner: false
  };
}

const MAX_TITLE_LENGTH = 90;
const LONG_TITLE_LENGTH = 60;

function CreateEpisodeLabel(schedule_entry: ScheduleEntry | null): string {
  if (schedule_entry === null) {
    return 'ANIME BROADCAST SCHEDULE';
  }

  return `EP ${schedule_entry.episode_number} · ${schedule_entry.airing_time} (GMT+7)`;
}

function TruncateTitle(title: string): string {
  if (title.length <= MAX_TITLE_LENGTH) {
    return title;
  }

  return `${title.slice(0, MAX_TITLE_LENGTH).trimEnd()}…`;
}

const EASED_FADE_SEGMENT_COUNT = 6;

interface EasedFadeOptions {
  readonly angle_degrees: number;
  readonly start_percent: number;
  readonly end_percent: number;
  readonly start_alpha: number;
  readonly end_alpha: number;
}

function CreateEasedFade({
  angle_degrees,
  start_percent,
  end_percent,
  start_alpha,
  end_alpha
}: EasedFadeOptions): string {
  const color_stops = Array.from(
    { length: EASED_FADE_SEGMENT_COUNT + 1 },
    (_, stop_index) => {
      const progress = stop_index / EASED_FADE_SEGMENT_COUNT;
      const eased_progress = progress * progress * (3 - 2 * progress);
      const alpha = start_alpha + (end_alpha - start_alpha) * eased_progress;
      const stop_percent =
        start_percent + (end_percent - start_percent) * progress;

      return `rgba(10,10,10,${alpha.toFixed(3)}) ${stop_percent.toFixed(2)}%`;
    }
  );

  return `linear-gradient(${angle_degrees}deg, ${color_stops.join(', ')})`;
}

const BANNER_BOTTOM_FADE = CreateEasedFade({
  angle_degrees: 180,
  start_percent: 20,
  end_percent: 100,
  start_alpha: 0,
  end_alpha: 1
});
const POSTER_LEFT_FADE = CreateEasedFade({
  angle_degrees: 90,
  start_percent: 0,
  end_percent: 55,
  start_alpha: 1,
  end_alpha: 0
});
const POSTER_BOTTOM_FADE = CreateEasedFade({
  angle_degrees: 180,
  start_percent: 25,
  end_percent: 100,
  start_alpha: 0,
  end_alpha: 0.9
});

function BannerArt({ data_uri }: Pick<BackgroundArt, 'data_uri'>) {
  return (
    <div
      style={{
        display: 'flex',
        height: '390px',
        left: 0,
        position: 'absolute',
        top: 0,
        width: '1200px'
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse cannot render next/image */}
      <img
        alt=""
        src={data_uri}
        style={{
          height: '390px',
          objectFit: 'cover',
          objectPosition: '76% center',
          width: '1200px'
        }}
      />
      <div
        style={{
          background: BANNER_BOTTOM_FADE,
          height: '390px',
          left: 0,
          position: 'absolute',
          top: 0,
          width: '1200px'
        }}
      />
    </div>
  );
}

function PosterArt({ data_uri }: Pick<BackgroundArt, 'data_uri'>) {
  return (
    <div
      style={{
        display: 'flex',
        height: '630px',
        position: 'absolute',
        right: 0,
        top: 0,
        width: '720px'
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse cannot render next/image */}
      <img
        alt=""
        src={data_uri}
        style={{
          height: '630px',
          objectFit: 'cover',
          objectPosition: 'center 22%',
          width: '720px'
        }}
      />
      <div
        style={{
          background: POSTER_LEFT_FADE,
          height: '630px',
          left: 0,
          position: 'absolute',
          top: 0,
          width: '720px'
        }}
      />
      <div
        style={{
          background: POSTER_BOTTOM_FADE,
          height: '630px',
          left: 0,
          position: 'absolute',
          top: 0,
          width: '720px'
        }}
      />
    </div>
  );
}

export default async function OpenGraphImage() {
  const now = new Date();
  let upcoming_schedule_entry: ScheduleEntry | null = null;

  try {
    upcoming_schedule_entry = await FetchUpcomingScheduleEntry(
      now,
      AbortSignal.timeout(12_000)
    );
  } catch {
    upcoming_schedule_entry = null;
  }

  const background_art = await FetchBackgroundArt(upcoming_schedule_entry);
  const title = TruncateTitle(
    upcoming_schedule_entry?.title.primary ?? 'Anime Calendar'
  );
  const episode_label = CreateEpisodeLabel(upcoming_schedule_entry);
  const is_airing =
    upcoming_schedule_entry !== null &&
    CalculateBroadcastStatus(
      upcoming_schedule_entry,
      Math.floor(now.getTime() / 1000)
    ) === 'AIRING';

  return new ImageResponse(
    <div
      style={{
        backgroundColor: '#0a0a0a',
        color: '#fafafa',
        display: 'flex',
        height: '100%',
        position: 'relative',
        width: '100%'
      }}
    >
      {background_art.is_banner ? (
        <BannerArt data_uri={background_art.data_uri} />
      ) : (
        <PosterArt data_uri={background_art.data_uri} />
      )}
      <div
        style={{
          bottom: '63px',
          display: 'flex',
          flexDirection: 'column',
          left: '63px',
          position: 'absolute',
          width: background_art.is_banner ? '1074px' : '720px'
        }}
      >
        {upcoming_schedule_entry !== null ? (
          <div
            style={{
              alignItems: 'center',
              color: '#00c950',
              display: 'flex',
              fontSize: 27,
              fontWeight: 700,
              gap: '12px',
              letterSpacing: '3px'
            }}
          >
            {is_airing ? (
              <div
                style={{
                  backgroundColor: '#00c950',
                  borderRadius: '9999px',
                  height: '12px',
                  width: '12px'
                }}
              />
            ) : null}
            <div>{is_airing ? 'ON AIR' : 'NEXT UP'}</div>
          </div>
        ) : null}
        <div
          style={{
            fontSize: title.length > LONG_TITLE_LENGTH ? 48 : 60,
            fontWeight: 800,
            lineHeight: 1.1,
            marginTop: 18
          }}
        >
          {title}
        </div>
        <div style={{ color: '#d4d4d4', fontSize: 30, marginTop: 18 }}>
          {episode_label}
        </div>
      </div>
      <div
        style={{
          alignItems: 'center',
          bottom: '63px',
          display: 'flex',
          gap: '15px',
          position: 'absolute',
          right: '63px'
        }}
      >
        <div
          style={{
            backgroundColor: '#00c950',
            borderRadius: '9999px',
            height: '15px',
            width: '15px'
          }}
        />
        <div style={{ fontSize: 30, fontWeight: 700 }}>Anime Calendar</div>
      </div>
    </div>,
    { ...size }
  );
}
