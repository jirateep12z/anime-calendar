import type { NextRequest, NextResponse } from 'next/server';

import {
  AnimeSeasonQuerySchema,
  type AnimeSeasonPage
} from '@/features/anime-schedule';
import { ReadSharedSeasonPage } from '@/features/anime-schedule/server';
import { CreateApiError, CreateApiSuccess } from '@/lib/api/server';

import type { ApiFailure, ApiSuccess } from '@/types/api';

export const maxDuration = 60;

export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiSuccess<AnimeSeasonPage> | ApiFailure>> {
  const parse_result = AnimeSeasonQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );

  if (!parse_result.success) {
    return CreateApiError('INVALID_REQUEST', 'ตัวเลือกปีหรือฤดูกาลไม่ถูกต้อง', 400);
  }

  try {
    const season_result = await ReadSharedSeasonPage(parse_result.data);

    return season_result.status === 'RATE_LIMITED'
      ? CreateApiError(
          'RATE_LIMITED',
          'มีคำขอข้อมูลอนิเมะมากเกินไป กรุณารอสักครู่แล้วลองใหม่',
          429
        )
      : CreateApiSuccess(season_result.season_page);
  } catch {
    return CreateApiError(
      'SERVICE_UNAVAILABLE',
      'ยังไม่สามารถโหลดรายการอนิเมะได้ กรุณาลองใหม่',
      503
    );
  }
}
