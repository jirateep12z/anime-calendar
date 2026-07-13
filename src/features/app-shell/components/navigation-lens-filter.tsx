import { Fragment } from 'react';

import {
  CreateChannelBendMatrix,
  LENS_COLOR_CHANNELS,
  LENS_DISPLACEMENT_SCALE
} from '../services/lens-refraction';

import type { LensColorChannel } from '../services/lens-refraction';

interface NavigationLensFilterProps {
  readonly filter_id: string;
  readonly map_url: string;
}

const CHANNEL_ISOLATION_MATRIX: Readonly<Record<LensColorChannel, string>> =
  Object.freeze({
    red: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
    green: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
    blue: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'
  });

const EDGE_MARK_TO_ALPHA_MATRIX = '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0';
const EDGE_SMOOTHING_PIXELS = 0.5;

export function NavigationLensFilter({
  filter_id,
  map_url
}: NavigationLensFilterProps) {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter
        id={filter_id}
        x="0"
        y="0"
        width="100%"
        height="100%"
        colorInterpolationFilters="sRGB"
      >
        <feImage href={map_url} preserveAspectRatio="none" result="bend" />
        {LENS_COLOR_CHANNELS.map(channel => (
          <Fragment key={channel}>
            <feColorMatrix
              in="bend"
              type="matrix"
              values={CreateChannelBendMatrix(channel)}
              result={`${channel}-bend`}
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2={`${channel}-bend`}
              scale={LENS_DISPLACEMENT_SCALE}
              xChannelSelector="R"
              yChannelSelector="G"
              result={`${channel}-displaced`}
            />
            <feColorMatrix
              in={`${channel}-displaced`}
              type="matrix"
              values={CHANNEL_ISOLATION_MATRIX[channel]}
              result={`${channel}-channel`}
            />
          </Fragment>
        ))}
        <feBlend
          in="red-channel"
          in2="green-channel"
          mode="screen"
          result="red-green-channel"
        />
        <feBlend
          in="red-green-channel"
          in2="blue-channel"
          mode="screen"
          result="refracted"
        />
        <feGaussianBlur
          in="refracted"
          stdDeviation={EDGE_SMOOTHING_PIXELS}
          result="smoothed"
        />
        <feColorMatrix
          in="bend"
          type="matrix"
          values={EDGE_MARK_TO_ALPHA_MATRIX}
          result="edge-mark"
        />
        <feComposite
          in="smoothed"
          in2="edge-mark"
          operator="in"
          result="smoothed-edge"
        />
        <feMerge>
          <feMergeNode in="refracted" />
          <feMergeNode in="smoothed-edge" />
        </feMerge>
      </filter>
    </svg>
  );
}
