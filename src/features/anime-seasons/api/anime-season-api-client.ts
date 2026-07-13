'use client';

import {
  AnimeSeasonPageSchema,
  type AnimeSeasonPage,
  type AnimeSeasonRequest
} from '@/features/anime-schedule';
import { FetchAniListSeasonPage } from '@/features/anime-schedule/client';
import { ApiClientError, RequestApi } from '@/lib/api/client';

function CreateSeasonPageUrl(request: AnimeSeasonRequest): string {
  const search_params = new URLSearchParams({
    season_year: String(request.season_year),
    season: request.season,
    page: String(request.page),
    is_adult_content_visible: String(request.is_adult_content_visible)
  });

  if (request.media_status !== undefined) {
    search_params.set('media_status', request.media_status);
  }

  return `/api/anime-seasons?${search_params}`;
}

export async function FetchSeasonPage(
  request: AnimeSeasonRequest,
  signal: AbortSignal
): Promise<AnimeSeasonPage> {
  try {
    return await RequestApi(
      CreateSeasonPageUrl(request),
      AnimeSeasonPageSchema,
      { signal }
    );
  } catch (error) {
    const is_shared_quota_exhausted =
      error instanceof ApiClientError && error.error_code === 'RATE_LIMITED';

    if (!is_shared_quota_exhausted) {
      throw error;
    }

    return await FetchAniListSeasonPage(request, signal);
  }
}
