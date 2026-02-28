import { transcriptCache } from '../store/transcriptCache';

export interface TranscriptResult {
  success: boolean;
  transcript?: string;
  title?: string;
  error?: string;
}

export function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

async function fetchVideoTitle(videoId: string): Promise<string> {
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
    );
    if (response.ok) {
      const data = await response.json() as { title: string };
      return data.title;
    }
  } catch {}
  return 'YouTube Video';
}

// Fetch transcript via youtubetranscript.com (free, no auth)
async function fetchViaYoutubeTranscriptCom(videoId: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://youtubetranscript.com/?server_vid2=${videoId}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json, text/plain, */*',
        },
      }
    );
    if (!res.ok) return null;
    const text = await res.text();

    // Parse the transcript text response
    const matches = [...text.matchAll(/<text[^>]*start="([^"]*)"[^>]*>(.*?)<\/text>/gs)];
    if (matches.length === 0) return null;

    let transcript = '';
    let lastTs = -120;

    for (const match of matches) {
      const secs = Math.floor(parseFloat(match[1]));
      const line = match[2]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/<[^>]*>/g, '')
        .trim();

      if (!line) continue;
      if (secs - lastTs >= 120) {
        transcript += `\n[${formatTimestamp(secs)}] `;
        lastTs = secs;
      }
      transcript += line + ' ';
    }
    return transcript.trim() || null;
  } catch (e) {
    console.error('youtubetranscript.com error:', e);
    return null;
  }
}

// Fetch via google timedtext API directly
async function fetchViaTimedText(videoId: string): Promise<string | null> {
  try {
    // Try direct timedtext endpoint
    const urls = [
      `https://video.google.com/timedtext?lang=en&v=${videoId}`,
      `https://video.google.com/timedtext?lang=en-US&v=${videoId}`,
      `https://video.google.com/timedtext?lang=en-GB&v=${videoId}`,
      `https://video.google.com/timedtext?v=${videoId}&kind=asr&lang=en`,
    ];

    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        });
        if (!res.ok) continue;
        const xml = await res.text();
        if (!xml || xml.length < 50) continue;

        const matches = [...xml.matchAll(/<text start="([^"]*)"[^>]*>(.*?)<\/text>/gs)];
        if (matches.length === 0) continue;

        let transcript = '';
        let lastTs = -120;

        for (const match of matches) {
          const secs = Math.floor(parseFloat(match[1]));
          const line = match[2]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/<[^>]*>/g, '')
            .trim();

          if (!line) continue;
          if (secs - lastTs >= 120) {
            transcript += `\n[${formatTimestamp(secs)}] `;
            lastTs = secs;
          }
          transcript += line + ' ';
        }

        if (transcript.trim()) return transcript.trim();
      } catch {}
    }
    return null;
  } catch (e) {
    console.error('TimedText error:', e);
    return null;
  }
}

// Fetch via downsub.com
async function fetchViaDownsub(videoId: string): Promise<string | null> {
  try {
    const res = await fetch('https://downsub.com/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: `url=https://www.youtube.com/watch?v=${videoId}`,
    });
    if (!res.ok) return null;
    const text = await res.text();

    // Extract transcript data
    const match = text.match(/\"url\":\"(https:\/\/[^\"]*timedtext[^\"]*)\"/);
    if (!match) return null;

    const captionUrl = match[1].replace(/\\/g, '');
    const xmlRes = await fetch(captionUrl);
    if (!xmlRes.ok) return null;
    const xml = await xmlRes.text();

    const matches = [...xml.matchAll(/<text start="([^"]*)"[^>]*>(.*?)<\/text>/gs)];
    if (matches.length === 0) return null;

    let transcript = '';
    let lastTs = -120;
    for (const m of matches) {
      const secs = Math.floor(parseFloat(m[1]));
      const line = m[2].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/<[^>]*>/g, '').trim();
      if (!line) continue;
      if (secs - lastTs >= 120) { transcript += `\n[${formatTimestamp(secs)}] `; lastTs = secs; }
      transcript += line + ' ';
    }
    return transcript.trim() || null;
  } catch (e) {
    console.error('Downsub error:', e);
    return null;
  }
}

export async function fetchTranscript(videoId: string): Promise<TranscriptResult> {
  const cached = transcriptCache.get(videoId);
  if (cached) return { success: true, transcript: cached.transcript, title: cached.title };

  const title = await fetchVideoTitle(videoId);
  console.log(`\n🔍 Fetching transcript for: ${videoId}`);

  const withTimeout = (promise: Promise<string | null>, ms: number, name: string) => {
    console.log(`  Trying ${name}...`);
    return Promise.race([
      promise.then(r => { if (r) console.log(`  ✅ ${name} succeeded!`); return r; }),
      new Promise<null>(resolve => setTimeout(() => { console.log(`  ⏱ ${name} timed out`); resolve(null); }, ms)),
    ]);
  };

  let transcript: string | null = null;

  transcript = await withTimeout(fetchViaTimedText(videoId), 8000, 'Google TimedText');
  if (!transcript) transcript = await withTimeout(fetchViaYoutubeTranscriptCom(videoId), 8000, 'YouTubeTranscript.com');
  if (!transcript) transcript = await withTimeout(fetchViaDownsub(videoId), 8000, 'Downsub');

  if (!transcript) {
    console.log('  ❌ All methods failed');
    return {
      success: false,
      error: '❌ No transcript available.\n\nPlease try a video that has the CC (captions) button visible on YouTube.\n\n✅ Try:\nhttps://youtu.be/arj7oStGLkU',
    };
  }

  transcriptCache.set(videoId, transcript, title);
  return { success: true, transcript, title };
}

export function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function chunkTranscript(transcript: string, maxChars = 12000): string[] {
  if (transcript.length <= maxChars) return [transcript];
  const chunks: string[] = [];
  let start = 0;
  while (start < transcript.length) {
    let end = start + maxChars;
    if (end < transcript.length) {
      const boundary = transcript.lastIndexOf('. ', end);
      if (boundary > start + maxChars * 0.7) end = boundary + 2;
    }
    chunks.push(transcript.slice(start, end));
    start = end;
  }
  return chunks;
}
