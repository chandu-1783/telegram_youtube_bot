import axios from "axios";
import { config, SUPPORTED_LANGUAGES, SupportedLang } from "../config";
import { chunkTranscript } from "../utils/youtube";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || config.OPENROUTER_API_KEY;
const OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || config.OPENROUTER_MODEL || "mistralai/mistral-7b-instruct";

const LANGUAGE_NAMES: Record<SupportedLang, string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
  kn: "Kannada (ಕನ್ನಡ)",
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callOpenRouter(prompt: string): Promise<string> {
  if (!OPENROUTER_API_KEY) {
    return "❌ OPENROUTER_API_KEY missing in .env";
  }

  const maxRetries = 3;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await axios.post(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          model: OPENROUTER_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
        },
        {
          headers: {
            Authorization: `Bearer ${OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            // Optional but recommended by OpenRouter:
            "HTTP-Referer": "http://localhost",
            "X-Title": "telegram-yt-summarizer",
          },
          timeout: 60000,
        }
      );

      return res.data?.choices?.[0]?.message?.content?.trim() || "⚠️ Empty response from model.";
    } catch (e: any) {
      const status = e?.response?.status;
      const msg = e?.response?.data ? JSON.stringify(e.response.data) : (e?.message || String(e));

      // retry on rate limit / temporary failure
      if (status === 429 || status === 503) {
        if (attempt === maxRetries) return "⚠️ Rate limit hit. Try again in 20–30 seconds.";
        await sleep(5000 * (attempt + 1));
        continue;
      }

      return `❌ OpenRouter error (${status || "?"}): ${msg}`;
    }
  }

  return "⚠️ OpenRouter failed after retries.";
}

export async function generateSummary(
  transcript: string,
  title: string,
  language: SupportedLang = "en"
): Promise<string> {
  const langName = LANGUAGE_NAMES[language] || "English";
  const isNonEnglish = language !== "en";

  // Token/cost control: chunk only if huge
  const chunks = transcript.length > 25000 ? chunkTranscript(transcript, 16000) : [transcript];

  let contextTranscript = chunks[0];
  if (chunks.length > 1) {
    // summarize first 2 chunks max to reduce calls
    const partials: string[] = [];
    for (let i = 0; i < Math.min(2, chunks.length); i++) {
      partials.push(
        await callOpenRouter(
          `Summarize this transcript segment in 4-6 bullet points.\n\nSegment ${i + 1}:\n${chunks[i]}`
        )
      );
    }
    contextTranscript = partials.join("\n\n");
  }

  const prompt = `You are an expert video content analyst. Generate a structured summary of the YouTube video based on the transcript provided.

${isNonEnglish ? `IMPORTANT: Write the entire response in ${langName}.` : ""}

Return EXACTLY in this format:

🎥 *Video Overview*
[2-3 sentence overview]

📌 *Key Points*
• ...
• ...
• ...
• ...
• ...

⏱ *Important Timestamps*
[3-5 moments: MM:SS - Description]

🧠 *Core Takeaway*
[1-2 sentences]

Video Title: "${title}"

Transcript:
${contextTranscript}`;

  return await callOpenRouter(prompt);
}

export async function answerQuestion(
  question: string,
  transcript: string,
  title: string,
  language: SupportedLang,
  chatHistory: Array<{ role: "user" | "assistant"; content: string }>
): Promise<string> {
  const langName = LANGUAGE_NAMES[language] || "English";
  const isNonEnglish = language !== "en";

  const relevantContext = getRelevantContext(transcript, question);

  const historyText = chatHistory
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const prompt = `You answer questions about a YouTube video using ONLY the transcript.

Video Title: "${title}"

RULES:
1) Use ONLY transcript info
2) If not covered, reply exactly: "This topic is not covered in the video."
3) Be concise
${isNonEnglish ? `4) Respond entirely in ${langName}` : ""}

Transcript Context:
${relevantContext}

${historyText ? `Previous conversation:\n${historyText}\n` : ""}
User question: ${question}`;

  return await callOpenRouter(prompt);
}

function getRelevantContext(transcript: string, question: string, maxChars = 8000): string {
  if (transcript.length <= maxChars) return transcript;

  const keywords = question
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(" ")
    .filter((w) => w.length > 3);

  const segments: string[] = [];
  for (let i = 0; i < transcript.length; i += 600) {
    segments.push(transcript.slice(i, i + 600));
  }

  const scored = segments
    .map((seg) => {
      const lower = seg.toLowerCase();
      const score = keywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0);
      return { seg, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, Math.floor(maxChars / 600)).map((s) => s.seg).join(" ");
}

export function detectLanguageRequest(message: string): SupportedLang | null {
  const lower = message.toLowerCase();
  const languageMap: Record<string, SupportedLang> = {
    hindi: "hi",
    "हिन्दी": "hi",
    "हिंदी": "hi",
    kannada: "kn",
    "ಕನ್ನಡ": "kn",
    english: "en",
  };

  for (const [keyword, lang] of Object.entries(languageMap)) {
    if (lower.includes(keyword)) return lang;
  }
  return null;
}

export { LANGUAGE_NAMES, SUPPORTED_LANGUAGES };