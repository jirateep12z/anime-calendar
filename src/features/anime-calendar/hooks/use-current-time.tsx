'use client';

import { createContext, useContext } from 'react';

import type { ReactNode } from 'react';

const CalendarTimeContext = createContext<number | null>(null);

interface CalendarTimeProviderProps {
  readonly now_seconds: number;
  readonly children: ReactNode;
}

export function CalendarTimeProvider({
  now_seconds,
  children
}: CalendarTimeProviderProps) {
  return (
    <CalendarTimeContext.Provider value={now_seconds}>
      {children}
    </CalendarTimeContext.Provider>
  );
}

export function UseCalendarTime(): number {
  const now_seconds = useContext(CalendarTimeContext);

  if (now_seconds === null) {
    throw new Error('UseCalendarTime ต้องถูกใช้ภายใน CalendarTimeProvider');
  }

  return now_seconds;
}
