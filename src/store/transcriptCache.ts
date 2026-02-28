interface CacheEntry {
  transcript: string;
  title: string;
  fetchedAt: number;
}

class TranscriptCache {
  private cache: Map<string, CacheEntry> = new Map();
  private readonly TTL = 24 * 60 * 60 * 1000; // 24 hours

  set(videoId: string, transcript: string, title: string): void {
    this.cache.set(videoId, { transcript, title, fetchedAt: Date.now() });
  }

  get(videoId: string): CacheEntry | null {
    const entry = this.cache.get(videoId);
    if (!entry) return null;
    if (Date.now() - entry.fetchedAt > this.TTL) {
      this.cache.delete(videoId);
      return null;
    }
    return entry;
  }

  has(videoId: string): boolean {
    return this.get(videoId) !== null;
  }
}

export const transcriptCache = new TranscriptCache();
