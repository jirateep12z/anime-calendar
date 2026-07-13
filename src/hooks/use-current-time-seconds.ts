import { useCallback, useSyncExternalStore } from 'react';

const CLOCK_TICK_INTERVAL_MILLISECONDS = 1000;
const MILLISECONDS_PER_SECOND = 1000;

const clock_listeners = new Set<() => void>();
let clock_interval_id: number | null = null;
let cached_time_seconds: number | null = null;

function ReadSystemTimeSeconds(): number {
  return Math.floor(Date.now() / MILLISECONDS_PER_SECOND);
}

function HandleClockTick(): void {
  cached_time_seconds = ReadSystemTimeSeconds();
  clock_listeners.forEach(NotifyListener => NotifyListener());
}

function SubscribeToClock(on_store_change: () => void): () => void {
  clock_listeners.add(on_store_change);

  if (clock_interval_id === null) {
    cached_time_seconds = ReadSystemTimeSeconds();
    clock_interval_id = window.setInterval(
      HandleClockTick,
      CLOCK_TICK_INTERVAL_MILLISECONDS
    );
  }

  return () => {
    clock_listeners.delete(on_store_change);

    if (clock_listeners.size > 0 || clock_interval_id === null) return;

    window.clearInterval(clock_interval_id);
    clock_interval_id = null;
    cached_time_seconds = null;
  };
}

function ReadClockSeconds(): number {
  cached_time_seconds ??= ReadSystemTimeSeconds();

  return cached_time_seconds;
}

function AssertValidPrecision(precision_seconds: number): void {
  if (!Number.isInteger(precision_seconds) || precision_seconds <= 0) {
    throw new RangeError('precision_seconds must be a positive integer');
  }
}

export function UseCurrentTimeSeconds(
  precision_seconds: number,
  server_time_seconds: number
): number;
export function UseCurrentTimeSeconds(
  precision_seconds: number,
  server_time_seconds: null
): number | null;
export function UseCurrentTimeSeconds(
  precision_seconds: number,
  server_time_seconds: number | null
): number | null {
  AssertValidPrecision(precision_seconds);

  const ReadCurrentTimeSeconds = useCallback(() => {
    const clock_seconds = ReadClockSeconds();

    return clock_seconds - (clock_seconds % precision_seconds);
  }, [precision_seconds]);
  const ReadServerTimeSeconds = useCallback(
    () => server_time_seconds,
    [server_time_seconds]
  );

  return useSyncExternalStore(
    SubscribeToClock,
    ReadCurrentTimeSeconds,
    ReadServerTimeSeconds
  );
}
