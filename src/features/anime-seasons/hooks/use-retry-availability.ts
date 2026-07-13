'use client';

import { useCallback, useSyncExternalStore } from 'react';

const MAXIMUM_TIMER_DELAY_MILLISECONDS = 2_147_483_647;

function IsRetryDeadlineReached(retry_at_milliseconds: number | null): boolean {
  return retry_at_milliseconds === null || retry_at_milliseconds <= Date.now();
}

export function UseRetryAvailability(
  retry_at_milliseconds: number | null
): boolean {
  const SubscribeToRetryDeadline = useCallback(
    (on_store_change: () => void) => {
      if (retry_at_milliseconds === null) return () => {};

      let timer_id: ReturnType<typeof setTimeout> | null = null;
      const ScheduleDeadlineCheck = () => {
        const remaining_milliseconds = retry_at_milliseconds - Date.now();

        if (remaining_milliseconds <= 0) {
          timer_id = null;
          on_store_change();

          return;
        }

        timer_id = setTimeout(
          ScheduleDeadlineCheck,
          Math.min(remaining_milliseconds, MAXIMUM_TIMER_DELAY_MILLISECONDS)
        );
      };

      ScheduleDeadlineCheck();

      return () => {
        if (timer_id !== null) clearTimeout(timer_id);
      };
    },
    [retry_at_milliseconds]
  );
  const ReadRetryAvailability = useCallback(
    () => IsRetryDeadlineReached(retry_at_milliseconds),
    [retry_at_milliseconds]
  );
  const ReadServerRetryAvailability = useCallback(
    () => retry_at_milliseconds === null,
    [retry_at_milliseconds]
  );

  return useSyncExternalStore(
    SubscribeToRetryDeadline,
    ReadRetryAvailability,
    ReadServerRetryAvailability
  );
}
