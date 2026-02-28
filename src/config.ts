import dotenv from "dotenv";
dotenv.config();

export const config = {
  // ✅ Telegram Bot
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "",

  // ✅ OpenRouter (AI)
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || "",
  OPENROUTER_MODEL:
    process.env.OPENROUTER_MODEL || "mistralai/mistral-7b-instruct",

  // ✅ App configs
  MAX_TRANSCRIPT_LENGTH: 12000,
  SESSION_TTL: 60 * 60 * 1000, // 1 hour
};

export const SUPPORTED_LANGUAGES = {
  en: "English",
  hi: "Hindi",
  kn: "Kannada",
};

export type SupportedLang = keyof typeof SUPPORTED_LANGUAGES;