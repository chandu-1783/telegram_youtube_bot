# 🤖 Telegram YouTube Summarizer & Q&A Bot

A smart Telegram bot that acts as your personal AI research assistant for YouTube. Send any YouTube link and get instant structured summaries, ask follow-up questions, and consume content in your preferred Indian language.

---

## ✨ Features

- **🎥 Instant Summaries** — Structured summaries with key points, timestamps, and core takeaways
- **❓ Contextual Q&A** — Ask multiple follow-up questions grounded in the video transcript
- **🌐 Multi-language Support** — English + Hindi, Kannada, Tamil, Telugu, Marathi
- **⚡ Smart Caching** — Transcripts cached for 24h to avoid redundant API calls
- **🔄 Session Management** — Per-user context with 1-hour TTL
- **🛡️ Error Handling** — Graceful handling of invalid URLs, missing transcripts, rate limits

---

## 📸 Screenshots

### Summary Output
```
🎥 Video Overview
A comprehensive tutorial on building REST APIs with Node.js and TypeScript...

📌 Key Points
• TypeScript adds type safety to Node.js projects
• Express is the most popular web framework for Node.js
• Proper error handling is critical for production APIs
• Database connections should use connection pooling
• API versioning helps maintain backwards compatibility

⏱ Important Timestamps
0:45 - Introduction to REST API concepts
3:20 - Setting up TypeScript with Node.js
8:15 - Creating the first endpoint
15:30 - Adding middleware and validation
22:00 - Connecting to a database

🧠 Core Takeaway
Building production-ready APIs requires careful attention to error handling, 
type safety, and scalable architecture patterns.

💡 Who Should Watch This?
Backend developers looking to modernize their Node.js workflow with TypeScript.
```

### Q&A Interaction
```
User: What did they say about middleware?
Bot: At 15:30, the video explains that middleware functions are the backbone 
     of Express.js applications. Three key middleware types were covered:
     authentication, request validation, and error handling...

User: Summarize in Hindi
Bot: 🎥 वीडियो अवलोकन
     यह Node.js और TypeScript के साथ REST API बनाने का एक व्यापक ट्यूटोरियल है...
```

---

## 🛠️ Setup Instructions

### Prerequisites
- Node.js 18+
- npm or yarn
- Telegram account
- OpenAI API key

### Step 1 — Create a Telegram Bot

1. Open Telegram and search for `@BotFather`
2. Send `/newbot` and follow the prompts
3. Copy the bot token (format: `123456789:ABCdefGHI...`)

### Step 2 — Get OpenAI API Key

### Step 2 — Get OpenRouter API Key

1. Go to https://openrouter.ai
2. Sign up / Login
3. Go to API Keys → Create Key
4. Copy the key

### Step 3 — Clone & Configure

```bash
git clone https://github.com/yourusername/telegram-yt-summarizer
cd telegram-yt-summarizer

# Install dependencies
npm install

# Create environment file
cp .env.example .env
```

Edit `.env`:
```env
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
OPENAI_API_KEY=your_openai_api_key_here
```

### Step 4 — Run the Bot

```bash
# Development (with hot reload)
npm run dev

# Production
npm run build
npm start
```

The bot will print: `🤖 Telegram YouTube Summarizer Bot started...`

### Step 5 — Test It!

Open your bot in Telegram and:
1. Send `/start`
2. Paste any YouTube URL
3. Watch the magic happen!

---

## 🚀 Deployment (Render.com — Free Tier)

1. Push code to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your GitHub repo
4. Configure:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Environment Variables:** Add `TELEGRAM_BOT_TOKEN` and `OPENAI_API_KEY`
5. Click **Deploy**

> ⚠️ **Note:** On Render's free tier, the service sleeps after 15 minutes of inactivity. Use a service like [UptimeRobot](https://uptimerobot.com) to ping it every 10 minutes.

---

## 💬 Bot Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message and instructions |
| `/help` | Show all commands |
| `/summary` | Re-display the current video summary |
| `/deepdive` | Generate detailed analysis of the video |
| `/actionpoints` | Extract actionable items from the video |
| `/language` | Open language selection menu |
| `/reset` | Clear session and start fresh |

### Natural Language Interactions

- `"What did he say about pricing?"` → Contextual Q&A
- `"Summarize in Hindi"` → Regenerate summary in Hindi
- `"Explain the main concept in Kannada"` → Answer in Kannada
- Any YouTube URL → Automatic summarization

---

## 🏗️ Architecture

```
src/
├── bot.ts                    # Entry point, Telegram bot init
├── config.ts                 # Config & supported languages
├── handlers/
│   ├── messageHandler.ts     # Routes all incoming messages
│   └── callbackHandler.ts    # Handles inline button callbacks
├── services/
│   └── openaiService.ts      # GPT-4o-mini integration
├── store/
│   ├── sessionStore.ts       # In-memory per-user sessions
│   └── transcriptCache.ts    # 24h transcript cache
└── utils/
    └── youtube.ts            # URL parsing, transcript fetching
```

### Key Architectural Decisions

#### 1. In-Memory Session Store (vs. Redis/Database)
**Decision:** Use an in-memory Map with TTL expiration.

**Rationale:** For a single-instance deployment, in-memory is sufficient, has zero latency, and requires no additional infrastructure. Each user gets their own session with the last 10 exchanges of chat history.

**Trade-off:** Sessions are lost on server restart. For production at scale, swap to Redis.

#### 2. Keyword-Based Context Retrieval (vs. Embeddings)
**Decision:** Score transcript segments by keyword overlap with the question.

**Rationale:** Embedding-based retrieval (RAG) requires vector storage and embedding API calls. For videos under 2 hours, keyword scoring provides good-enough relevance at zero extra cost.

**Trade-off:** May miss semantically related content. For very long or technical videos, RAG would improve accuracy.

#### 3. Chunk-Then-Summarize for Long Transcripts
**Decision:** For transcripts > 12,000 chars, summarize chunks individually then combine.

**Rationale:** GPT-4o-mini has a ~128k token context, but sending huge transcripts is expensive. Chunking reduces cost by ~70% while preserving coverage.

**Trade-off:** May lose some cross-chunk context. Acceptable for summaries but Q&A uses the full transcript.

#### 4. youtube-transcript-api (vs. YouTube Data API)
**Decision:** Use `youtube-transcript` npm package which scrapes captions.

**Rationale:** No API key required, no quota limits, works for any public video with captions.

**Trade-off:** May break if YouTube changes their internal API. Videos without captions fail gracefully with a clear error message.

#### 5. GPT-4o-mini (vs. GPT-4o)
**Decision:** Use `gpt-4o-mini` for all generations.

**Rationale:** 15x cheaper than GPT-4o, fast enough for real-time responses, and the quality is excellent for summarization and Q&A tasks.

**Trade-off:** Slightly less nuanced analysis vs. GPT-4o. Configurable for upgrade.

---

## 🌐 Multi-Language Support

Languages are handled by prompting GPT-4o-mini to respond in the target language. This approach:

- **Pros:** Works for any language the model knows, no translation API needed, context-aware translation
- **Cons:** Quality may vary for less common languages; relies on model capability

**Supported Languages:**
| Code | Language | Script |
|------|----------|--------|
| `en` | English | Latin |
| `hi` | Hindi | देवनागरी |
| `kn` | Kannada | ಕನ್ನಡ |
| `ta` | Tamil | தமிழ் |
| `te` | Telugu | తెలుగు |
| `mr` | Marathi | देवनागरी |

---

## ⚠️ Edge Cases Handled

| Scenario | Handling |
|----------|----------|
| Invalid YouTube URL | "Please send a valid YouTube URL" |
| Video without captions | Clear error + suggestion to try another video |
| Private/unavailable video | "Video not found or unavailable" |
| Very long transcript (2h+) | Automatic chunking + chunk summarization |
| Non-English transcript | Translated to requested language by GPT |
| No active session for Q&A | Prompt to send a YouTube link first |
| OpenAI API failure | Graceful error message, session preserved |
| Rate limiting | Errors surfaced to user, retries on next message |

---

## 🔧 Configuration

In `src/config.ts`:

```typescript
MAX_TRANSCRIPT_LENGTH: 12000  // chars before chunking kicks in
SESSION_TTL: 60 * 60 * 1000  // 1 hour session expiry
```

In `src/services/openaiService.ts`:
- Model: `gpt-4o-mini` (change to `gpt-4o` for higher quality)
- Summary tokens: `1000`
- Q&A tokens: `500`

---

## 📦 Dependencies

| Package | Purpose |
|---------|---------|
| `node-telegram-bot-api` | Telegram Bot SDK |
| `openai` | GPT-4o-mini API |
| `youtube-transcript` | Fetch YouTube captions |
| `dotenv` | Environment variable management |
| `typescript` | Type safety |

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit with clear messages: `git commit -m 'feat: add voice message support'`
4. Push and open a Pull Request

---

## 📄 License

MIT License — see [LICENSE](LICENSE) file.
"# telegram_youtube_bot" 

## outputs
<img width="1564" height="930" alt="Screenshot 2026-02-28 215937" src="https://github.com/user-attachments/assets/4426f835-a1c9-4b5c-a6ed-3d6501ed31ee" />
<img width="1164" height="785" alt="Screenshot 2026-02-28 215959" src="https://github.com/user-attachments/assets/2dea097c-fc5c-4d56-a9b5-f5d07e4c8b22" />
<img width="1331" height="784" alt="Screenshot 2026-02-28 220025" src="https://github.com/user-attachments/assets/802ccf30-8c16-4a1c-9bb4-17495576112c" />
<img width="1252" height="788" alt="Screenshot 2026-02-28 220045" src="https://github.com/user-attachments/assets/5ed1e158-c7f6-438d-8625-657c00590e79" />




