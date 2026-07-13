'use client';

import { Button } from '@/components/ui/button';

import type { CSSProperties } from 'react';

interface AppLoadingAnimationProps {
  readonly is_delayed: boolean;
}

const LOADING_DOT_INDEXES = [0, 1, 2] as const;

function HandleReloadPage() {
  window.location.reload();
}

export function AppLoadingAnimation({ is_delayed }: AppLoadingAnimationProps) {
  return (
    <div className="app-loading-content flex flex-col items-center gap-6">
      <div
        className="flex flex-col items-center gap-6"
        role="status"
        aria-live="polite"
        aria-label="กำลังโหลด"
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          {LOADING_DOT_INDEXES.map(dot_index => (
            <span
              key={dot_index}
              style={{ '--loading-dot-index': dot_index } as CSSProperties}
              className="app-loading-dot bg-primary size-4 rounded-full"
            />
          ))}
        </div>
        <p className="app-loading-label text-foreground text-lg font-medium">
          กำลังโหลด
          {LOADING_DOT_INDEXES.map(dot_index => (
            <span
              key={dot_index}
              style={{ '--loading-dot-index': dot_index } as CSSProperties}
              className="app-loading-label-dot"
              aria-hidden="true"
            >
              .
            </span>
          ))}
        </p>
        {is_delayed && (
          <p className="text-muted-foreground max-w-sm text-center text-sm">
            การโหลดใช้เวลานานกว่าปกติ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง
          </p>
        )}
      </div>
      {is_delayed && (
        <Button type="button" onClick={HandleReloadPage}>
          โหลดหน้าใหม่
        </Button>
      )}
    </div>
  );
}
