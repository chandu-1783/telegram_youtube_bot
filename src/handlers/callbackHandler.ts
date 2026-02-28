import TelegramBot from 'node-telegram-bot-api';
import { sessionStore } from '../store/sessionStore';
import { generateSummary, LANGUAGE_NAMES } from '../services/openaiService';
import { SupportedLang, SUPPORTED_LANGUAGES } from '../config';

export async function handleCallbackQuery(
  bot: TelegramBot,
  query: TelegramBot.CallbackQuery
): Promise<void> {
  const data = query.data;
  const chatId = query.message?.chat.id;
  const userId = query.from.id;

  if (!data || !chatId) return;

  await bot.answerCallbackQuery(query.id);

  if (data.startsWith('lang_')) {
    const lang = data.replace('lang_', '') as SupportedLang;

    if (!Object.keys(SUPPORTED_LANGUAGES).includes(lang)) {
      await bot.sendMessage(chatId, '❌ Unsupported language.');
      return;
    }

    const session = sessionStore.get(userId);
    const langName = LANGUAGE_NAMES[lang];

    if (!session) {
      sessionStore.set(userId === chatId ? userId : userId, {
        videoId: '',
        title: '',
        transcript: '',
        summary: '',
        language: lang,
        lastActive: Date.now(),
        chatHistory: [],
      });
      await bot.sendMessage(chatId, `✅ Language set to ${langName}. Now send a YouTube link!`);
      return;
    }

    if (session.language === lang) {
      await bot.sendMessage(chatId, `ℹ️ Already using ${langName}.`);
      return;
    }

    const loadMsg = await bot.sendMessage(chatId, `🌐 Switching to ${langName}...`);

    try {
      const newSummary = await generateSummary(session.transcript, session.title, lang);
      sessionStore.update(userId, { language: lang, summary: newSummary });

      await bot.deleteMessage(chatId, loadMsg.message_id);
      await bot.sendMessage(chatId, newSummary, { parse_mode: 'Markdown' });
      await bot.sendMessage(chatId, `✅ Switched to ${langName}! Future responses will be in ${langName}.`);
    } catch {
      await bot.editMessageText(`❌ Failed to switch language. Try again.`, {
        chat_id: chatId,
        message_id: loadMsg.message_id,
      });
    }
  }
}
