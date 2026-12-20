'use client';

import { TIMING } from '@/config/timing';

export async function withMinDelay<T>(
  promise: Promise<T>,
  minMs = TIMING.MIN_ACTION_DELAY_MS
): Promise<T> {
  const start = Date.now();
  try {
    const result = await promise;
    const elapsed = Date.now() - start;
    if (elapsed < minMs) await new Promise((r) => setTimeout(r, minMs - elapsed));
    return result;
  } catch (err) {
    const elapsed = Date.now() - start;
    if (elapsed < minMs) await new Promise((r) => setTimeout(r, minMs - elapsed));
    throw err;
  }
}
