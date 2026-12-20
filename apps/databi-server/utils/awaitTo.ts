export async function to<T>(p: Promise<T>): Promise<[Error | null, T | null]> {
  try {
    const res = await p;
    return [null, res];
  } catch (err) {
    return [err as Error, null];
  }
}

export default to;


