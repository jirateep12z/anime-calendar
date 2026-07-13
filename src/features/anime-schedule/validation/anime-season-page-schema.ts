import { z } from 'zod';

import {
  ANIME_SEASONS,
  MAXIMUM_ANIME_SEASON_YEAR,
  MINIMUM_ANIME_SEASON_YEAR
} from '../constants/anime-seasons';
import { ScheduleEntrySchema } from './schedule-entry-schema';

const AnimeCatalogEntrySchema = z.object({
  anilist_media_id: z.number().int().positive(),
  title: z.object({
    primary: z.string(),
    english: z.string().nullable(),
    romaji: z.string().nullable(),
    native: z.string().nullable()
  }),
  description: z.string().nullable(),
  cover_image_url: z.string().nullable(),
  cover_image_large_url: z.string().nullable(),
  banner_image_url: z.string().nullable(),
  format: z.string().nullable(),
  total_episodes: z.number().nullable(),
  duration_minutes: z.number().nullable(),
  media_status: z
    .enum(['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'CANCELLED', 'HIATUS'])
    .nullable(),
  season: z.enum(ANIME_SEASONS).nullable(),
  season_year: z.number().nullable(),
  is_adult: z.boolean(),
  genres: z.array(z.string()),
  average_score: z.number().nullable(),
  popularity: z.number().nullable(),
  anilist_url: z.string().nullable(),
  latest_schedule_entry: ScheduleEntrySchema.nullable(),
  updated_at: z.number()
});

export const AnimeSeasonPageSchema = z.object({
  entries: z.array(AnimeCatalogEntrySchema),
  current_page: z.number().int().positive(),
  has_next_page: z.boolean()
});

export const AnimeSeasonQuerySchema = z.strictObject({
  season_year: z.coerce
    .number()
    .int()
    .min(MINIMUM_ANIME_SEASON_YEAR)
    .max(MAXIMUM_ANIME_SEASON_YEAR),
  season: z.enum(ANIME_SEASONS),
  page: z.coerce.number().int().positive(),
  is_adult_content_visible: z
    .enum(['true', 'false'])
    .transform(visibility => visibility === 'true'),
  media_status: z.literal('FINISHED').optional()
});
