'use client';

export async function withMinDelay<T>(promise: Promise<T>, minMs = 700): Promise<T> {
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
