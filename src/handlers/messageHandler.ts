import TelegramBot from 'node-telegram-bot-api';
import { extractVideoId, fetchTranscript } from '../utils/youtube';
import { generateSummary, answerQuestion, detectLanguageRequest, LANGUAGE_NAMES } from '../services/openaiService';
import { sessionStore } from '../store/sessionStore';
import { SupportedLang, SUPPORTED_LANGUAGES } from '../config';

export async function handleMessage(bot: TelegramBot, msg: TelegramBot.Message): Promise<void> {
  const chatId = msg.chat.id;
  const userId = msg.from?.id || chatId;
  const text = msg.text?.trim();

  if (!text) return;

  // Handle commands
  if (text.startsWith('/')) {
    await handleCommand(bot, msg, userId, chatId, text);
    return;
  }

  // Check if it's a YouTube URL
  const videoId = extractVideoId(text);
  if (videoId) {
    await handleYouTubeUrl(bot, chatId, userId, text, videoId);
    return;
  }

  // Check for language change request
  const requestedLang = detectLanguageRequest(text);
  const session = sessionStore.get(userId);

  if (requestedLang && session) {
    await handleLanguageChange(bot, chatId, userId, requestedLang, session);
    return;
  }

  // Otherwise treat as Q&A question
  if (session) {
    await handleQuestion(bot, chatId, userId, text, session);
  } else {
    await bot.sendMessage(
      chatId,
      '👋 Welcome! Send me a YouTube link and I\'ll summarize it for you.\n\nExample:\nhttps://youtube.com/watch?v=dQw4w9WgXcQ'
    );
  }
}

async function handleCommand(
  bot: TelegramBot,
  msg: TelegramBot.Message,
  userId: number,
  chatId: number,
  text: string
): Promise<void> {
  const [command] = text.split(' ');

  switch (command) {
    case '/start':
      await bot.sendMessage(
        chatId,
        `🤖 *YouTube Summarizer & Q&A Bot*\n\nHello! I can help you:\n📋 Summarize YouTube videos\n❓ Answer questions about the content\n🌐 Respond in multiple languages\n\n*How to use:*\n1. Send any YouTube link\n2. Get a structured summary\n3. Ask follow-up questions\n\n*Commands:*\n/summary - Re-show the current summary\n/deepdive - Get a detailed analysis\n/actionpoints - Extract actionable items\n/language - Change response language\n/reset - Clear current session\n/help - Show this help`,
        { parse_mode: 'Markdown' }
      );
      break;

    case '/help':
      await bot.sendMessage(
        chatId,
        `*Available Commands:*\n\n/summary - Re-show video summary\n/deepdive - Detailed analysis\n/actionpoints - Actionable takeaways\n/language - Change language\n/reset - Start fresh\n\n*Tips:*\n• Ask specific questions about the video\n• Request summaries in Hindi, Kannada, Tamil, Telugu, or Marathi\n• Example: "Explain this in Hindi"`,
        { parse_mode: 'Markdown' }
      );
      break;

    case '/summary': {
      const session = sessionStore.get(userId);
      if (session) {
        await bot.sendMessage(chatId, session.summary, { parse_mode: 'Markdown' });
      } else {
        await bot.sendMessage(chatId, '❌ No active session. Send a YouTube link first!');
      }
      break;
    }

    case '/deepdive': {
      const session = sessionStore.get(userId);
      if (!session) {
        await bot.sendMessage(chatId, '❌ No active session. Send a YouTube link first!');
        return;
      }
      const loadMsg = await bot.sendMessage(chatId, '🔍 Generating deep dive analysis...');
      try {
        const deepDive = await answerQuestion(
          'Provide a comprehensive deep-dive analysis of this video including: main arguments, supporting evidence, potential counterarguments, and broader implications.',
          session.transcript,
          session.title,
          session.language,
          []
        );
        await bot.deleteMessage(chatId, loadMsg.message_id);
        await bot.sendMessage(chatId, `🔍 *Deep Dive Analysis*\n\n${deepDive}`, { parse_mode: 'Markdown' });
      } catch {
        await bot.editMessageText('❌ Failed to generate analysis.', { chat_id: chatId, message_id: loadMsg.message_id });
      }
      break;
    }

    case '/actionpoints': {
      const session = sessionStore.get(userId);
      if (!session) {
        await bot.sendMessage(chatId, '❌ No active session. Send a YouTube link first!');
        return;
      }
      const loadMsg = await bot.sendMessage(chatId, '📋 Extracting action points...');
      try {
        const actions = await answerQuestion(
          'Extract 5-7 specific, actionable items or next steps from this video. Format as a numbered list.',
          session.transcript,
          session.title,
          session.language,
          []
        );
        await bot.deleteMessage(chatId, loadMsg.message_id);
        await bot.sendMessage(chatId, `✅ *Action Points*\n\n${actions}`, { parse_mode: 'Markdown' });
      } catch {
        await bot.editMessageText('❌ Failed to extract action points.', { chat_id: chatId, message_id: loadMsg.message_id });
      }
      break;
    }

    case '/language': {
      const keyboard: TelegramBot.InlineKeyboardMarkup = {
        inline_keyboard: [
          [
            { text: '🇺🇸 English', callback_data: 'lang_en' },
            { text: '🇮🇳 Hindi', callback_data: 'lang_hi' },
          ],
          [
            { text: 'ಕ Kannada', callback_data: 'lang_kn' },
            { text: 'த Tamil', callback_data: 'lang_ta' },
          ],
          [
            { text: 'తె Telugu', callback_data: 'lang_te' },
            { text: 'म Marathi', callback_data: 'lang_mr' },
          ],
        ],
      };
      await bot.sendMessage(chatId, '🌐 Choose your preferred language:', {
        reply_markup: keyboard,
      });
      break;
    }

    case '/reset':
      sessionStore.delete(userId);
      await bot.sendMessage(chatId, '🔄 Session cleared! Send a new YouTube link to get started.');
      break;

    default:
      await bot.sendMessage(chatId, '❓ Unknown command. Use /help to see available commands.');
  }
}

async function handleYouTubeUrl(
  bot: TelegramBot,
  chatId: number,
  userId: number,
  url: string,
  videoId: string
): Promise<void> {
  const loadingMsg = await bot.sendMessage(chatId, '⏳ Fetching transcript... This may take a moment.');

  try {
    const result = await fetchTranscript(videoId);

    if (!result.success || !result.transcript) {
      await bot.editMessageText(
        `❌ ${result.error || 'Failed to fetch transcript.'}`,
        { chat_id: chatId, message_id: loadingMsg.message_id }
      );
      return;
    }

    await bot.editMessageText('🧠 Generating summary...', {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
    });

    const existingSession = sessionStore.get(userId);
    const language: SupportedLang = existingSession?.language || 'en';

    const summary = await generateSummary(result.transcript, result.title!, language);

    // Store session
    sessionStore.set(userId, {
      videoId,
      title: result.title!,
      transcript: result.transcript,
      summary,
      language,
      lastActive: Date.now(),
      chatHistory: [],
    });

    await bot.deleteMessage(chatId, loadingMsg.message_id);

    // Send summary with follow-up options
    await bot.sendMessage(chatId, summary, { parse_mode: 'Markdown' });
    await bot.sendMessage(
      chatId,
      `💬 *Ask me anything about this video!*\n\nYou can also:\n• /deepdive - Detailed analysis\n• /actionpoints - Action items\n• /language - Change language\n\nOr ask in a different language: _"Summarize in Hindi"_`,
      { parse_mode: 'Markdown' }
    );
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Unknown error';
    await bot.editMessageText(`❌ Error: ${errMsg}`, {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
    });
  }
}

async function handleQuestion(
  bot: TelegramBot,
  chatId: number,
  userId: number,
  question: string,
  session: ReturnType<typeof sessionStore.get>
): Promise<void> {
  if (!session) return;

  const typingAction = bot.sendChatAction(chatId, 'typing');
  
  try {
    await typingAction;
    
    const answer = await answerQuestion(
      question,
      session.transcript,
      session.title,
      session.language,
      session.chatHistory
    );

    // Store in chat history
    sessionStore.addMessage(userId, 'user', question);
    sessionStore.addMessage(userId, 'assistant', answer);

    await bot.sendMessage(chatId, answer, { parse_mode: 'Markdown' });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Unknown error';
    await bot.sendMessage(chatId, `❌ Error answering question: ${errMsg}`);
  }
}

async function handleLanguageChange(
  bot: TelegramBot,
  chatId: number,
  userId: number,
  lang: SupportedLang,
  session: ReturnType<typeof sessionStore.get>
): Promise<void> {
  if (!session) return;

  sessionStore.update(userId, { language: lang });

  const langName = LANGUAGE_NAMES[lang];
  const loadMsg = await bot.sendMessage(chatId, `🌐 Generating summary in ${langName}...`);

  try {
    const newSummary = await generateSummary(session.transcript, session.title, lang);
    sessionStore.update(userId, { summary: newSummary, language: lang });

    await bot.deleteMessage(chatId, loadMsg.message_id);
    await bot.sendMessage(chatId, newSummary, { parse_mode: 'Markdown' });
    await bot.sendMessage(chatId, `✅ Language changed to ${langName}. Future answers will also be in ${langName}.`);
  } catch {
    await bot.editMessageText('❌ Failed to regenerate summary in the selected language.', {
      chat_id: chatId,
      message_id: loadMsg.message_id,
    });
  }
}
