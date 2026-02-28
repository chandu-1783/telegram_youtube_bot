import TelegramBot from 'node-telegram-bot-api';
import { handleMessage } from './handlers/messageHandler';
import { handleCallbackQuery } from './handlers/callbackHandler';
import { config } from './config';
import dotenv from "dotenv";
dotenv.config();

const bot = new TelegramBot(config.TELEGRAM_BOT_TOKEN, { polling: true });

console.log('🤖 Telegram YouTube Summarizer Bot started...');

bot.on('message', async (msg) => {
  await handleMessage(bot, msg);
});

bot.on('callback_query', async (query) => {
  await handleCallbackQuery(bot, query);
});

bot.on('polling_error', (error) => {
  console.error('Polling error:', error.message);
});

export { bot };
