'use client';

import { useEffect, useState } from 'react';
import { BUSINESS_TZ } from '@/lib/dates';

function read(): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number);
  return (parts[0] % 24) * 60 + parts[1];
}

/** Minutes since midnight where the business is, refreshed each minute. */
export function useNowMinutes(): number {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setNow(read()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
