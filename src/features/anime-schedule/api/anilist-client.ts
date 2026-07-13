import { z } from 'zod';
import type {
  AnimeSeasonPage,
  AnimeSeasonRequest
} from '../types/anime-season-page';
import { IsSupportedAnimeSeasonYear } from '../utils/anime-season';
import { ReadAniListRetryAt } from './anilist-retry-time';

import { ANIME_SEASONS } from '../constants/anime-seasons';
import { SUPPORTED_FORMATS } from '../constants/schedule';
import { AniListCoverImageSchema } from '../validation/anilist-schema';
import { AniListRequestError } from './anilist-errors';

import type {
  AnimeCatalogEntry,
  AnimeMediaStatus
} from '../types/anime-catalog';
import type { AnimeSearchPage, AnimeSearchResult } from '../types/anime-search';
import type { ScheduleRange } from '../types/schedule';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const PAGE_SIZE = 50;
const SEARCH_PAGE_SIZE = 21;
const BOOKMARK_CATALOG_PAGE_SIZE = 50;
const MAX_PAGE_COUNT = 18;
const REQUEST_TIMEOUT_MILLISECONDS = 12_000;
const RETRY_DELAYS_MILLISECONDS = [900, 3_000] as const;

const ANILIST_SCHEDULE_QUERY = `
  query AnimeCalendarSchedule(
    $page: Int!
    $per_page: Int!
    $airing_at_greater: Int!
    $airing_at_lesser: Int!
  ) {
    page: Page(page: $page, perPage: $per_page) {
      page_info: pageInfo {
        current_page: currentPage
        has_next_page: hasNextPage
      }
      airing_schedules: airingSchedules(
        airingAt_greater: $airing_at_greater
        airingAt_lesser: $airing_at_lesser
        sort: TIME
      ) {
        id
        airing_at: airingAt
        episode
        media {
          id
          title { english romaji native }
          description(asHtml: false)
          cover_image: coverImage { large extra_large: extraLarge }
          banner_image: bannerImage
          format
          duration_minutes: duration
          total_episodes: episodes
          is_adult: isAdult
          genres
          average_score: averageScore
          popularity
          site_url: siteUrl
        }
      }
    }
  }
`;

const ANILIST_ANIME_SEARCH_QUERY = `
  query AnimeCatalogSearch(
    $search: String!
    $page: Int!
    $per_page: Int!
  ) {
    page: Page(page: $page, perPage: $per_page) {
      page_info: pageInfo {
        current_page: currentPage
        has_next_page: hasNextPage
        total_results: total
      }
      results: media(
        search: $search
        type: ANIME
        sort: SEARCH_MATCH
      ) {
        id
        title { english romaji native }
        cover_image: coverImage { large extra_large: extraLarge }
        banner_image: bannerImage
        format
        episode_count: episodes
        duration_minutes: duration
        description(asHtml: false)
        genres
        average_score: averageScore
        popularity
        is_adult: isAdult
        anilist_url: siteUrl
      }
    }
  }
`;

const ANILIST_CATALOG_FIELDS = `
  id
  title { english romaji native }
  description(asHtml: false)
  cover_image: coverImage { large extra_large: extraLarge }
  banner_image: bannerImage
  format
  total_episodes: episodes
  duration_minutes: duration
  status
  season
  season_year: seasonYear
  is_adult: isAdult
  genres
  average_score: averageScore
  popularity
  anilist_url: siteUrl
  next_airing_episode: nextAiringEpisode { id airing_at: airingAt episode }
`;

const ANILIST_BOOKMARK_CATALOG_QUERY = `
  query BookmarkCatalog($media_ids: [Int]) {
    page: Page(page: 1, perPage: 50) {
      media(type: ANIME, id_in: $media_ids) {
        ${ANILIST_CATALOG_FIELDS}
      }
    }
  }
`;

const AniListPageSchema = z.object({
  data: z.object({
    page: z.object({
      page_info: z.object({
        current_page: z.number().int().positive(),
        has_next_page: z.boolean()
      }),
      airing_schedules: z.array(z.unknown())
    })
  })
});

const AniListAnimeSearchPageSchema = z.object({
  data: z.object({
    page: z.object({
      page_info: z.object({
        current_page: z.number().int().positive(),
        has_next_page: z.boolean(),
        total_results: z.number().int().nonnegative().nullable()
      }),
      results: z.array(
        z.object({
          id: z.number().int().positive(),
          title: z.object({
            english: z.string().nullable(),
            romaji: z.string().nullable(),
            native: z.string().nullable()
          }),
          cover_image: AniListCoverImageSchema.nullable(),
          banner_image: z.string().nullable().optional(),
          format: z.string().nullable(),
          episode_count: z.number().int().positive().nullable(),
          duration_minutes: z.number().int().positive().nullable(),
          description: z.string().nullable(),
          genres: z.array(z.string()),
          average_score: z.number().min(0).max(100).nullable(),
          popularity: z.number().int().nonnegative().nullable(),
          is_adult: z.boolean(),
          anilist_url: z.string().nullable()
        })
      )
    })
  })
});

const AniListBookmarkCatalogSchema = z.object({
  data: z.object({
    page: z.object({
      media: z.array(
        z.object({
          id: z.number().int().positive(),
          title: z.object({
            english: z.string().nullable(),
            romaji: z.string().nullable(),
            native: z.string().nullable()
          }),
          description: z.string().nullable(),
          cover_image: AniListCoverImageSchema.nullable(),
          banner_image: z.string().nullable().optional(),
          format: z.string().nullable(),
          total_episodes: z.number().int().positive().nullable(),
          duration_minutes: z.number().int().positive().nullable(),
          status: z.string().nullable(),
          season: z.enum(ANIME_SEASONS).nullable(),
          season_year: z.number().int().positive().nullable(),
          is_adult: z.boolean(),
          genres: z.array(z.string()),
          average_score: z.number().min(0).max(100).nullable(),
          popularity: z.number().int().nonnegative().nullable(),
          anilist_url: z.string().nullable(),
          next_airing_episode: z
            .object({
              id: z.number().int().positive(),
              airing_at: z.number().int().positive(),
              episode: z.number().int().positive()
            })
            .nullable()
        })
      )
    })
  })
});

const GraphQLErrorResponseSchema = z.object({
  errors: z.array(z.unknown()).min(1)
});

interface AniListRequestBody {
  readonly query: string;
  readonly variables: {
    readonly page: number;
    readonly per_page: number;
    readonly airing_at_greater: number;
    readonly airing_at_lesser: number;
  };
}

interface AniListAnimeSearchRequestBody {
  readonly query: string;
  readonly variables: {
    readonly search: string;
    readonly page: number;
    readonly per_page: number;
  };
}

interface AniListBookmarkCatalogRequestBody {
  readonly query: string;
  readonly variables: {
    readonly media_ids: readonly number[];
  };
}

const ANIME_MEDIA_STATUSES = new Set([
  'RELEASING',
  'FINISHED',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS'
]);

function ThrowIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw signal.reason ?? new DOMException('Request cancelled', 'AbortError');
  }
}

function WaitForRetry(
  delay_milliseconds: number,
  signal: AbortSignal
): Promise<void> {
  ThrowIfAborted(signal);

  return new Promise((resolve, reject) => {
    const HandleAbort = () => {
      clearTimeout(timeout_id);
      reject(
        signal.reason ?? new DOMException('Request cancelled', 'AbortError')
      );
    };
    const timeout_id = setTimeout(() => {
      signal.removeEventListener('abort', HandleAbort);
      resolve();
    }, delay_milliseconds);

    signal.addEventListener('abort', HandleAbort, { once: true });
  });
}

function IsRetryableError(error: unknown): boolean {
  return (
    error instanceof AniListRequestError &&
    (error.error_code === 'NETWORK' || error.error_code === 'SERVER')
  );
}

function CreateRequestBody(
  range: ScheduleRange,
  page: number
): AniListRequestBody {
  return {
    query: ANILIST_SCHEDULE_QUERY,
    variables: {
      page,
      per_page: PAGE_SIZE,
      airing_at_greater: range.range_start - 1,
      airing_at_lesser: range.range_end + 1
    }
  };
}

async function ParseResponse(
  response: Response,
  caller_signal: AbortSignal
): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    ThrowIfAborted(caller_signal);

    if (error instanceof SyntaxError) {
      throw new AniListRequestError(
        'INVALID_RESPONSE',
        'AniList response is not valid JSON',
        response.status
      );
    }

    throw new AniListRequestError(
      'NETWORK',
      error instanceof Error
        ? error.message
        : 'AniList response was interrupted'
    );
  }
}

async function RequestPage(
  range: ScheduleRange,
  page: number,
  caller_signal: AbortSignal
): Promise<z.infer<typeof AniListPageSchema>['data']['page']> {
  ThrowIfAborted(caller_signal);
  const timeout_signal = AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS);
  const request_signal = AbortSignal.any([caller_signal, timeout_signal]);
  let response: Response;

  try {
    response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(CreateRequestBody(range, page)),
      signal: request_signal
    });
  } catch (error) {
    ThrowIfAborted(caller_signal);

    throw new AniListRequestError(
      'NETWORK',
      error instanceof Error ? error.message : 'AniList network request failed'
    );
  }

  if (!response.ok) {
    const error_code =
      response.status === 429
        ? 'RATE_LIMIT'
        : response.status >= 500
          ? 'SERVER'
          : 'CLIENT';

    throw new AniListRequestError(
      error_code,
      `AniList HTTP request failed with status ${response.status}`,
      response.status
    );
  }

  const response_body = await ParseResponse(response, caller_signal);

  if (GraphQLErrorResponseSchema.safeParse(response_body).success) {
    throw new AniListRequestError(
      'GRAPHQL',
      'AniList returned GraphQL errors',
      response.status
    );
  }

  const parsed_response = AniListPageSchema.safeParse(response_body);

  if (!parsed_response.success) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'AniList response structure is invalid',
      response.status
    );
  }

  return parsed_response.data.data.page;
}

async function RequestPageWithRetry(
  range: ScheduleRange,
  page: number,
  signal: AbortSignal
): Promise<z.infer<typeof AniListPageSchema>['data']['page']> {
  let retry_index = 0;

  while (true) {
    try {
      return await RequestPage(range, page, signal);
    } catch (error) {
      if (
        !IsRetryableError(error) ||
        retry_index >= RETRY_DELAYS_MILLISECONDS.length
      ) {
        throw error;
      }

      await WaitForRetry(RETRY_DELAYS_MILLISECONDS[retry_index], signal);
      retry_index += 1;
    }
  }
}

function CreateAnimeSearchRequestBody(
  search_query: string,
  page: number
): AniListAnimeSearchRequestBody {
  return {
    query: ANILIST_ANIME_SEARCH_QUERY,
    variables: {
      search: search_query,
      page,
      per_page: SEARCH_PAGE_SIZE
    }
  };
}

async function RequestAnimeSearchPage(
  search_query: string,
  page: number,
  caller_signal: AbortSignal
): Promise<AnimeSearchPage> {
  ThrowIfAborted(caller_signal);
  const timeout_signal = AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS);
  const request_signal = AbortSignal.any([caller_signal, timeout_signal]);
  let response: Response;

  try {
    response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(CreateAnimeSearchRequestBody(search_query, page)),
      signal: request_signal
    });
  } catch (error) {
    ThrowIfAborted(caller_signal);

    throw new AniListRequestError(
      'NETWORK',
      error instanceof Error ? error.message : 'AniList network request failed'
    );
  }

  if (!response.ok) {
    const error_code =
      response.status === 429
        ? 'RATE_LIMIT'
        : response.status >= 500
          ? 'SERVER'
          : 'CLIENT';

    throw new AniListRequestError(
      error_code,
      `AniList HTTP request failed with status ${response.status}`,
      response.status
    );
  }

  const response_body = await ParseResponse(response, caller_signal);

  if (GraphQLErrorResponseSchema.safeParse(response_body).success) {
    throw new AniListRequestError(
      'GRAPHQL',
      'AniList returned GraphQL errors',
      response.status
    );
  }

  const parsed_response = AniListAnimeSearchPageSchema.safeParse(response_body);

  if (!parsed_response.success) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'AniList search response structure is invalid',
      response.status
    );
  }

  const { page: response_page } = parsed_response.data.data;

  if (response_page.page_info.current_page !== page) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'AniList search pagination did not advance as requested'
    );
  }

  const results: readonly AnimeSearchResult[] = response_page.results.map(
    result => ({
      anilist_media_id: result.id,
      title: {
        primary:
          result.title.english ??
          result.title.romaji ??
          result.title.native ??
          `Anime ${result.id}`,
        english: result.title.english,
        romaji: result.title.romaji,
        native: result.title.native
      },
      cover_image_url: result.cover_image?.large ?? null,
      cover_image_large_url: result.cover_image?.extra_large ?? null,
      banner_image_url: result.banner_image ?? null,
      format: result.format,
      episode_count: result.episode_count,
      duration_minutes: result.duration_minutes,
      description: result.description,
      genres: result.genres,
      average_score: result.average_score,
      popularity: result.popularity,
      is_adult: result.is_adult,
      anilist_url: result.anilist_url
    })
  );

  return {
    results: Object.freeze(results),
    has_next_page: response_page.page_info.has_next_page,
    total_results: response_page.page_info.total_results
  };
}

async function RequestAnimeSearchPageWithRetry(
  search_query: string,
  page: number,
  signal: AbortSignal
): Promise<AnimeSearchPage> {
  let retry_index = 0;

  while (true) {
    try {
      return await RequestAnimeSearchPage(search_query, page, signal);
    } catch (error) {
      if (
        !IsRetryableError(error) ||
        retry_index >= RETRY_DELAYS_MILLISECONDS.length
      ) {
        throw error;
      }

      await WaitForRetry(RETRY_DELAYS_MILLISECONDS[retry_index], signal);
      retry_index += 1;
    }
  }
}

export async function FetchAniListSchedule(
  range: ScheduleRange,
  signal: AbortSignal
): Promise<readonly unknown[]> {
  const raw_schedules: unknown[] = [];
  let requested_page = 1;

  while (requested_page <= MAX_PAGE_COUNT) {
    const page = await RequestPageWithRetry(range, requested_page, signal);

    if (page.page_info.current_page !== requested_page) {
      throw new AniListRequestError(
        'INVALID_RESPONSE',
        'AniList pagination did not advance as requested'
      );
    }

    raw_schedules.push(...page.airing_schedules);

    if (!page.page_info.has_next_page) {
      return Object.freeze(raw_schedules);
    }

    requested_page += 1;
  }

  throw new AniListRequestError(
    'PAGINATION_LIMIT',
    `AniList exceeded the maximum page count of ${MAX_PAGE_COUNT}`
  );
}

export function FetchAniListAnimeSearch(
  search_query: string,
  signal: AbortSignal
): Promise<AnimeSearchPage> {
  return RequestAnimeSearchPageWithRetry(search_query.trim(), 1, signal);
}

function CreateBookmarkCatalogRequestBody(
  anilist_media_ids: readonly number[]
): AniListBookmarkCatalogRequestBody {
  return {
    query: ANILIST_BOOKMARK_CATALOG_QUERY,
    variables: { media_ids: anilist_media_ids }
  };
}

function ParseAnimeMediaStatus(media_status: string | null): AnimeMediaStatus {
  return media_status !== null && ANIME_MEDIA_STATUSES.has(media_status)
    ? (media_status as Exclude<AnimeMediaStatus, null>)
    : null;
}

async function RequestCatalogResponse(
  request_body: {
    readonly query: string;
    readonly variables: Readonly<Record<string, unknown>>;
  },
  caller_signal: AbortSignal
): Promise<{ readonly body: unknown; readonly http_status: number }> {
  ThrowIfAborted(caller_signal);
  const request_signal = AbortSignal.any([
    caller_signal,
    AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS)
  ]);
  let response: Response;

  try {
    response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request_body),
      signal: request_signal
    });
  } catch (error) {
    ThrowIfAborted(caller_signal);

    throw new AniListRequestError(
      'NETWORK',
      error instanceof Error ? error.message : 'AniList network request failed'
    );
  }

  if (!response.ok) {
    const error_code =
      response.status === 429
        ? 'RATE_LIMIT'
        : response.status >= 500
          ? 'SERVER'
          : 'CLIENT';

    throw new AniListRequestError(
      error_code,
      `AniList HTTP request failed with status ${response.status}`,
      response.status,
      response.status === 429
        ? ReadAniListRetryAt(response.headers.get('retry-after'))
        : null
    );
  }

  const response_body = await ParseResponse(response, caller_signal);

  if (GraphQLErrorResponseSchema.safeParse(response_body).success) {
    throw new AniListRequestError(
      'GRAPHQL',
      'AniList returned GraphQL errors',
      response.status
    );
  }

  return { body: response_body, http_status: response.status };
}

function ParseCatalogEntries(
  response_body: unknown,
  http_status: number
): readonly AnimeCatalogEntry[] {
  const parsed_response = AniListBookmarkCatalogSchema.safeParse(response_body);

  if (!parsed_response.success) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'AniList bookmark catalog response structure is invalid',
      http_status
    );
  }

  const updated_at = Date.now();

  return Object.freeze(
    parsed_response.data.data.page.media.map(media =>
      Object.freeze({
        anilist_media_id: media.id,
        title: Object.freeze({
          primary:
            media.title.english ??
            media.title.romaji ??
            media.title.native ??
            `Anime ${media.id}`,
          english: media.title.english,
          romaji: media.title.romaji,
          native: media.title.native
        }),
        description: media.description,
        cover_image_url: media.cover_image?.large ?? null,
        cover_image_large_url: media.cover_image?.extra_large ?? null,
        banner_image_url: media.banner_image ?? null,
        format: media.format,
        total_episodes: media.total_episodes,
        duration_minutes: media.duration_minutes,
        media_status: ParseAnimeMediaStatus(media.status),
        season: media.season,
        season_year: media.season_year,
        is_adult: media.is_adult,
        genres: Object.freeze(media.genres),
        average_score: media.average_score,
        popularity: media.popularity,
        anilist_url: media.anilist_url,
        latest_schedule_entry: null,
        updated_at
      })
    )
  );
}

async function RequestBookmarkCatalog(
  anilist_media_ids: readonly number[],
  caller_signal: AbortSignal
): Promise<readonly AnimeCatalogEntry[]> {
  const response = await RequestCatalogResponse(
    CreateBookmarkCatalogRequestBody(anilist_media_ids),
    caller_signal
  );

  return ParseCatalogEntries(response.body, response.http_status);
}

export async function FetchAniListMediaCatalog(
  anilist_media_ids: readonly number[],
  signal: AbortSignal
): Promise<readonly AnimeCatalogEntry[]> {
  if (
    anilist_media_ids.length === 0 ||
    anilist_media_ids.length > BOOKMARK_CATALOG_PAGE_SIZE ||
    anilist_media_ids.some(
      anilist_media_id =>
        !Number.isSafeInteger(anilist_media_id) || anilist_media_id <= 0
    )
  ) {
    throw new RangeError(
      'AniList media IDs must contain 1 to 50 positive IDs.'
    );
  }

  let retry_index = 0;

  while (true) {
    try {
      return await RequestBookmarkCatalog(anilist_media_ids, signal);
    } catch (error) {
      if (
        !IsRetryableError(error) ||
        retry_index >= RETRY_DELAYS_MILLISECONDS.length
      ) {
        throw error;
      }

      await WaitForRetry(RETRY_DELAYS_MILLISECONDS[retry_index], signal);
      retry_index += 1;
    }
  }
}

const SEASON_PAGE_SIZE = 24;

const ANILIST_SEASON_QUERY = `
  query AnimeSeasonCatalog(
    $season: MediaSeason!, $season_year: Int!,
    $page: Int!, $per_page: Int!, $is_adult: Boolean,
    $formats: [MediaFormat!]!, $status: MediaStatus
  ) {
    page: Page(page: $page, perPage: $per_page) {
      page_info: pageInfo {
        current_page: currentPage
        has_next_page: hasNextPage
      }
      media(
        type: ANIME, season: $season, seasonYear: $season_year,
        format_in: $formats, sort: POPULARITY_DESC, isAdult: $is_adult,
        status: $status
      ) {
        ${ANILIST_CATALOG_FIELDS}
      }
    }
  }
`;

const AniListSeasonPageInfoSchema = z.object({
  data: z.object({
    page: z.object({
      page_info: z.object({
        current_page: z.number().int().positive(),
        has_next_page: z.boolean()
      })
    })
  })
});

function NormalizeSeasonImageUrl(
  candidate: string | null | undefined,
  image_directory: 'cover' | 'banner'
): string | null {
  if (candidate === null || candidate === undefined) return null;

  try {
    const image_url = new URL(candidate);

    return image_url.protocol === 'https:' &&
      image_url.hostname === 's4.anilist.co' &&
      image_url.port === '' &&
      image_url.username === '' &&
      image_url.password === '' &&
      image_url.pathname.startsWith(
        `/file/anilistcdn/media/anime/${image_directory}/`
      )
      ? image_url.toString()
      : null;
  } catch {
    return null;
  }
}

async function RequestSeasonPage(
  request: AnimeSeasonRequest,
  signal: AbortSignal
): Promise<AnimeSeasonPage> {
  const response = await RequestCatalogResponse(
    {
      query: ANILIST_SEASON_QUERY,
      variables: {
        season: request.season,
        season_year: request.season_year,
        page: request.page,
        per_page: SEASON_PAGE_SIZE,
        formats: SUPPORTED_FORMATS,
        ...(request.is_adult_content_visible ? {} : { is_adult: false }),
        ...(request.media_status === undefined
          ? {}
          : { status: request.media_status })
      }
    },
    signal
  );
  const parsed_info = AniListSeasonPageInfoSchema.safeParse(response.body);

  if (
    !parsed_info.success ||
    parsed_info.data.data.page.page_info.current_page !== request.page
  ) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'Season page information is invalid.',
      response.http_status
    );
  }

  const entries = ParseCatalogEntries(response.body, response.http_status);

  if (
    entries.some(
      entry =>
        !SUPPORTED_FORMATS.some(format => format === entry.format) ||
        entry.season !== request.season ||
        entry.season_year !== request.season_year ||
        (request.media_status !== undefined &&
          entry.media_status !== request.media_status)
    )
  ) {
    throw new AniListRequestError(
      'INVALID_RESPONSE',
      'Season entries do not match the request.',
      response.http_status
    );
  }

  ThrowIfAborted(signal);

  return Object.freeze({
    entries: Object.freeze(
      entries.map(entry =>
        Object.freeze({
          ...entry,
          cover_image_url: NormalizeSeasonImageUrl(
            entry.cover_image_url,
            'cover'
          ),
          cover_image_large_url: NormalizeSeasonImageUrl(
            entry.cover_image_large_url,
            'cover'
          ),
          banner_image_url: NormalizeSeasonImageUrl(
            entry.banner_image_url,
            'banner'
          )
        })
      )
    ),
    ...parsed_info.data.data.page.page_info
  });
}

export async function FetchAniListSeasonPage(
  request: AnimeSeasonRequest,
  signal: AbortSignal
): Promise<AnimeSeasonPage> {
  if (
    !IsSupportedAnimeSeasonYear(request.season_year) ||
    !ANIME_SEASONS.includes(request.season) ||
    !Number.isSafeInteger(request.page) ||
    request.page <= 0 ||
    typeof request.is_adult_content_visible !== 'boolean' ||
    (request.media_status !== undefined && request.media_status !== 'FINISHED')
  ) {
    throw new RangeError('Season request parameters are invalid.');
  }

  let retry_index = 0;

  while (true) {
    try {
      return await RequestSeasonPage(request, signal);
    } catch (error) {
      ThrowIfAborted(signal);

      if (
        !IsRetryableError(error) ||
        retry_index >= RETRY_DELAYS_MILLISECONDS.length
      )
        throw error;

      await WaitForRetry(RETRY_DELAYS_MILLISECONDS[retry_index], signal);
      retry_index += 1;
    }
  }
}
