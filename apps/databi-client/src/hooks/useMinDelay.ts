'use client';

/**
 * Pass-through kept temporarily for compatibility.
 * Artificial post-response sleeps were removed per the Frontend Performance and Fluidity spec (F-15).
 */
export async function withMinDelay<T>(promise: Promise<T>): Promise<T> {
  return promise;
}
