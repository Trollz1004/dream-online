/** How long a download may go without a single new byte before its stand-in steps in. */
export const STALL_MS = 20_000;

/**
 * Calls `onStall` once if `ms` pass without a `touch()`. A slow download that keeps moving is never cut off:
 * only silence counts. After `stop()` it never calls.
 */
export function watchForStall(onStall: () => void, ms = STALL_MS): { touch: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isOver = false;
  const stop = () => {
    isOver = true;
    clearTimeout(timer);
  };
  const touch = () => {
    if (isOver) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      stop();
      onStall();
    }, ms);
  };
  touch();
  return { touch, stop };
}

/**
 * Runs a download and rejects if it goes silent. Whatever arrives after that is dropped, so a late model can never
 * appear beside its stand-in.
 */
export function unlessStalled<T>(download: (onProgress: () => void) => Promise<T>, what: string, ms = STALL_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const watch = watchForStall(() => reject(new Error(`${what} stopped arriving`)), ms);
    download(watch.touch).then(resolve, reject).finally(watch.stop);
  });
}
