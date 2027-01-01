export class Admission {
  private readonly times: number[] = [];
  private oldest = 0;

  admit(now: number): boolean {
    if (this.times.length < 100) {
      this.times.push(now);
      return true;
    }
    if (now - this.times[this.oldest]! < 1000) return false;
    this.times[this.oldest] = now;
    this.oldest = (this.oldest + 1) % this.times.length;
    return true;
  }
}

export type DispatchResult = { body: string; cookie?: string; status?: 429 | 503 };

export function limited(): DispatchResult {
  return { status: 429, body: '{"error":"rate_limit"}' };
}
