interface ClockAnchor {
  trustedTime: number;
  monotonicTime: number;
}

let clockAnchor: ClockAnchor | null = null;

export function updateTrustedClock(
  trustedTime: number,
  requestStartedAt: number,
  responseReceivedAt: number,
): boolean {
  if (
    !Number.isFinite(trustedTime) ||
    !Number.isFinite(requestStartedAt) ||
    !Number.isFinite(responseReceivedAt) ||
    responseReceivedAt < requestStartedAt
  ) {
    return false;
  }

  clockAnchor = {
    trustedTime: trustedTime + (responseReceivedAt - requestStartedAt) / 2,
    monotonicTime: responseReceivedAt,
  };
  return true;
}

export function getTrustedTime(monotonicNow = performance.now()): number | null {
  if (!clockAnchor || !Number.isFinite(monotonicNow) || monotonicNow < clockAnchor.monotonicTime) {
    return null;
  }

  return clockAnchor.trustedTime + (monotonicNow - clockAnchor.monotonicTime);
}

export function clearTrustedClock(): void {
  clockAnchor = null;
}
