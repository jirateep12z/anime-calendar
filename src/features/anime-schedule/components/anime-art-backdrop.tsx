'use client';

import './anime-art-backdrop.css';

import Image from 'next/image';
import { useState } from 'react';

import { Cn } from '@/lib/utils';

interface AnimeArtBackdropProps {
  readonly banner_image_url: string | null | undefined;
  readonly cover_image_large_url: string | null | undefined;
  readonly cover_image_url: string | null;
  readonly className?: string;
}

export function AnimeArtBackdrop({
  banner_image_url,
  cover_image_large_url,
  cover_image_url,
  className
}: AnimeArtBackdropProps) {
  const [failed_image_urls, SetFailedImageUrls] = useState<readonly string[]>(
    []
  );
  const image_url = [
    banner_image_url,
    cover_image_large_url,
    cover_image_url
  ].find(
    candidate_url =>
      typeof candidate_url === 'string' &&
      !failed_image_urls.includes(candidate_url)
  );

  if (typeof image_url !== 'string') {
    return null;
  }

  const is_banner = image_url === banner_image_url;

  function HandleImageError(failed_image_url: string) {
    SetFailedImageUrls(current_urls => [...current_urls, failed_image_url]);
  }

  return (
    <span
      className={Cn(
        'pointer-events-none absolute inset-y-0 right-0 -z-10 w-full',
        !is_banner && 'anime-art-cover-fade sm:w-3/5',
        className
      )}
      aria-hidden="true"
    >
      <Image
        key={image_url}
        alt=""
        src={image_url}
        fill
        sizes={is_banner ? '1200px' : '600px'}
        quality={75}
        loading="eager"
        className={Cn(
          'object-cover',
          is_banner ? 'object-[76%_center]' : 'object-[center_22%]'
        )}
        onError={() => HandleImageError(image_url)}
      />
    </span>
  );
}

export function AnimeArtScrim() {
  return (
    <span
      className="anime-art-scrim absolute inset-x-0 -top-[120px] bottom-0 -z-10"
      aria-hidden="true"
    />
  );
}
