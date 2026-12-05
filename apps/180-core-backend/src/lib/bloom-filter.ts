/**
 * Production-grade, zero-dependency, memory-bounded Bloom Filter.
 * Uses double hashing (FNV-1a 32-bit + Murmur3-style avalanche mix) over a Uint8Array bitset.
 *
 * Guarantees:
 * - 0% false negatives (if `mightContain(x)` is false, `x` is definitely NOT in the set).
 * - Configurable false positive rate `p` (default 0.001 = 0.1%).
 */
export class BloomFilter {
  private readonly bitCount: number;
  private readonly hashCount: number;
  private readonly bits: Uint8Array;
  private readonly expectedItems: number;
  private readonly targetFpr: number;
  private insertedItems = 0;

  constructor(expectedItems = 10_000, falsePositiveRate = 0.001) {
    this.expectedItems = Math.max(100, expectedItems);
    this.targetFpr = Math.min(0.2, Math.max(0.00001, falsePositiveRate));

    // m = - (n * ln(p)) / (ln(2)^2)
    const rawBits = Math.ceil(
      -(this.expectedItems * Math.log(this.targetFpr)) / (Math.LN2 * Math.LN2)
    );
    this.bitCount = Math.max(64, rawBits);

    // k = (m / n) * ln(2)
    this.hashCount = Math.max(
      1,
      Math.min(16, Math.round((this.bitCount / this.expectedItems) * Math.LN2))
    );

    this.bits = new Uint8Array(Math.ceil(this.bitCount / 8));
  }

  /**
   * FNV-1a 32-bit hash returning an unsigned 32-bit integer.
   */
  private fnv1a(input: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  /**
   * Secondary independent 32-bit hash (DJB2 + Murmur3 finalizer) for double hashing.
   */
  private secondaryHash(input: string): number {
    let h = 5381;
    for (let i = 0; i < input.length; i++) {
      h = (Math.imul(h, 33) ^ input.charCodeAt(i)) >>> 0;
    }
    // Murmur3 fmix32 avalanche
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) | 1; // ensure odd step to stay coprime with power-like sizes
  }

  /**
   * Inserts a key into the Bloom Filter.
   */
  add(key: string): void {
    if (!key) return;
    const h1 = this.fnv1a(key);
    const h2 = this.secondaryHash(key);

    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      const byteIndex = bitIndex >>> 3;
      const bitMask = 1 << (bitIndex & 7);
      this.bits[byteIndex] |= bitMask;
    }
    this.insertedItems++;
  }

  /**
   * Checks whether a key might be in the set.
   * - `false`: Guaranteed NOT in the set (safe to skip DB query).
   * - `true`: Probably in the set (verify with DB/cache).
   */
  mightContain(key: string): boolean {
    if (!key) return false;
    const h1 = this.fnv1a(key);
    const h2 = this.secondaryHash(key);

    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      const byteIndex = bitIndex >>> 3;
      const bitMask = 1 << (bitIndex & 7);
      if ((this.bits[byteIndex] & bitMask) === 0) {
        return false;
      }
    }
    return true;
  }

  clear(): void {
    this.bits.fill(0);
    this.insertedItems = 0;
  }

  getStats() {
    return {
      expectedItems: this.expectedItems,
      insertedItems: this.insertedItems,
      bitCount: this.bitCount,
      hashCount: this.hashCount,
      memoryBytes: this.bits.byteLength,
      targetFpr: this.targetFpr,
    };
  }
}
