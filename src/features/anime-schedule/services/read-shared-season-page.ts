import 'server-only';

import { cacheLife as SetCacheLife } from 'next/cache';

import { FetchAniListSeasonPage } from '../api/anilist-client';
import { AniListRequestError } from '../api/anilist-errors';

import type {
  AnimeSeasonPage,
  AnimeSeasonRequest
} from '../types/anime-season-page';

type SharedSeasonPageResult =
  | { readonly status: 'SUCCEEDED'; readonly season_page: AnimeSeasonPage }
  | { readonly status: 'RATE_LIMITED' };

const UNCACHED_LIFETIME = { stale: 0, revalidate: 0, expire: 0 };
const SEASON_FETCH_TIMEOUT_MILLISECONDS = 45_000;

export async function ReadSharedSeasonPage(
  request: AnimeSeasonRequest
): Promise<SharedSeasonPageResult> {
  'use cache: remote';

  try {
    const season_page = await FetchAniListSeasonPage(
      request,
      AbortSignal.timeout(SEASON_FETCH_TIMEOUT_MILLISECONDS)
    );

    SetCacheLife('hours');

    return { status: 'SUCCEEDED', season_page };
  } catch (error) {
    if (
      error instanceof AniListRequestError &&
      error.error_code === 'RATE_LIMIT'
    ) {
      SetCacheLife(UNCACHED_LIFETIME);

      return { status: 'RATE_LIMITED' };
    }

    throw error;
  }
}
