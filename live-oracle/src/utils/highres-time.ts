const baseDateMs = Date.now();
const baseHrNs = process.hrtime.bigint();

export const scheduleAt = (timestamp: number, callback: () => void) => {
  const now = Date.now();
  const delay = timestamp - now;

  if (delay <= 0) {
    callback();
    return;
  }

  if (delay > 1000) {
    // For long delays, rely on setTimeout first
    setTimeout(() => scheduleAt(timestamp, callback), delay - 1000);
  } else {
    // Last 1s window: spin a high-resolution timer
    const target = BigInt(timestamp) * 1000000n; // ns
    const start = process.hrtime.bigint();
    const diff = target - (BigInt(now) * 1000000n);

    setTimeout(() => {
      // Wait precisely until target using a micro loop
      while (process.hrtime.bigint() < target) {}
      callback();
    }, Number(diff / 1000000n) - 1); // Wake up ~1ms early
  }
}

export function highResNowMs(): number {
  const diffNs = process.hrtime.bigint() - baseHrNs;
  const diffMs = Number(diffNs) / 1e6;
  return baseDateMs + diffMs;
}

export function highResNowDate(): Date {
  return new Date(highResNowMs());
}