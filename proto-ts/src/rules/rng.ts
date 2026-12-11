/** Seeded RNG (mulberry32). Same seed, same rolls, on every machine. */
export class Rng {
  private state: number;
  readonly log: string[] = [];

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [1, sides]. */
  die(sides: number): number {
    return 1 + Math.floor(this.next() * sides);
  }

  d20(): number {
    return this.die(20);
  }

  /** Percentile roll, 1..100. */
  d100(): number {
    return this.die(100);
  }

  getState(): number {
    return this.state;
  }
}
