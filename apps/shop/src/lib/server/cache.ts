/** Short in-memory cache with one request in flight per key. Keeps OPS calls far below its request limit. */
export function cached<T>(ttlMs: number, load: () => Promise<T>, now: () => number = Date.now) {
  let value: T | undefined;
  let until = 0;
  let pending: Promise<T> | null = null;
  const get = async (): Promise<T> => {
    if (value !== undefined && now() < until) return value;
    const mine = (pending ??= load()
      .then((v) => {
        if (pending === mine) {
          value = v;
          until = now() + ttlMs;
        }
        return v;
      })
      .finally(() => {
        if (pending === mine) pending = null;
      }));
    return mine;
  };
  /** Next read goes to OPS again. */
  get.drop = () => {
    until = 0;
    pending = null;
  };
  return get;
}
