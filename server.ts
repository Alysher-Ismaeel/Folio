import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));

// Shared Gemini client (server-side only)
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const MODEL_ID = 'gemini-helium';

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE') || msg.includes('timeout');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

const mapErrorResponse = (err: unknown) => {
  const message = err instanceof Error ? err.message : 'AI request failed.';
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('not configured')) {
    return { status: 403, error: 'Please check your Gemini API key in Settings > Secrets.' };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return { status: 429, error: 'AI rate limit reached. Please try again in a moment.' };
  }
  return { status: 500, error: message };
};

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

type TransformAction =
  | 'summarize'
  | 'rewrite'
  | 'grammar'
  | 'explain'
  | 'key_points'
  | 'title'
  | 'extract_tasks'
  | 'checklist'
  | 'translate'
  | 'questions'
  | 'organize'
  | 'continue'
  | 'custom';

app.post('/api/ai/transform', async (req: Request, res: Response) => {
  try {
    const { action, text, noteTitle, targetLanguage, customPrompt } = req.body as {
      action?: TransformAction;
      text?: string;
      noteTitle?: string;
      targetLanguage?: string;
      customPrompt?: string;
    };

    if (!action || typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({ error: 'Please provide an action and non-empty text.' });
      return;
    }

    const boundedText = text.slice(0, 40000);
    const titleContext = typeof noteTitle === 'string' && noteTitle.trim() ? `Note title: ${noteTitle.slice(0, 200)}\n\n` : '';
    const ai = getAiClient();

    if (action === 'extract_tasks') {
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          input: `${titleContext}Extract concrete, actionable tasks from the following note content. Keep each task concise and starting with a verb.\n\n${boundedText}`,
          system_instruction: 'You are a sharp personal productivity assistant. Return only genuine action items grounded strictly in the provided text.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                tasks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                    },
                    required: ['title', 'priority'],
                  },
                },
              },
              required: ['tasks'],
            },
          },
        }),
      );

      const raw = interaction.output_text?.trim() || '{"tasks":[]}';
      const parsed = JSON.parse(raw) as { tasks?: Array<{ title: string; priority: 'low' | 'medium' | 'high' }> };
      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks
            .filter((t) => typeof t?.title === 'string' && t.title.trim().length > 0)
            .slice(0, 15)
            .map((t) => ({
              title: t.title.trim().slice(0, 240),
              priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
            }))
        : [];
      res.json({ tasks });
      return;
    }

    const prompts: Record<Exclude<TransformAction, 'extract_tasks'>, string> = {
      summarize: `Summarize this note clearly with a short 2-3 sentence overview followed by key takeaways as concise bullet points:\n\n${titleContext}${boundedText}`,
      rewrite: `Rewrite the following text so it reads cleanly, clearly, and professionally while preserving all factual meaning and voice:\n\n${boundedText}`,
      grammar: `Correct grammar, spelling, punctuation, and awkward phrasing in the following text without changing its meaning or tone. Return only the corrected text:\n\n${boundedText}`,
      explain: `Explain the concepts in the following text clearly and intuitively, breaking down jargon with concrete plain-language examples:\n\n${boundedText}`,
      key_points: `Extract the 5–8 most important key points from this text as a crisp bulleted list:\n\n${titleContext}${boundedText}`,
      title: `Suggest 1 crisp, memorable, accurate title (maximum 8 words, no quotes, no trailing period) for this note:\n\n${boundedText}`,
      checklist: `Convert the ideas and next steps in the following text into a practical checklist. Format each line starting with "- [ ] ":\n\n${titleContext}${boundedText}`,
      translate: `Translate the following text accurately into ${typeof targetLanguage === 'string' && targetLanguage.trim() ? targetLanguage.slice(0, 40) : 'Spanish'}. Return only the translated text preserving paragraph breaks:\n\n${boundedText}`,
      questions: `Generate 5 thoughtful study, reflection, or follow-up questions based directly on this note:\n\n${titleContext}${boundedText}`,
      organize: `Organize the following unstructured text into clean, logical Markdown sections using ## headings, concise paragraphs, and bullet lists where helpful:\n\n${boundedText}`,
      continue: `Continue writing naturally from the end of this note in the same tone and style. Add 1–2 concise, useful paragraphs:\n\n${titleContext}${boundedText}`,
      custom: `${typeof customPrompt === 'string' && customPrompt.trim() ? customPrompt.slice(0, 600) : 'Improve the clarity of this text.'}\n\nText:\n${titleContext}${boundedText}`,
    };

    const prompt = prompts[action];
    if (!prompt) {
      res.status(400).json({ error: 'Unsupported AI action.' });
      return;
    }

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        input: prompt,
        system_instruction: 'You are Folio AI, a concise editorial writing assistant inside a personal notebook app. Return clean, directly usable prose or Markdown with no conversational filler.',
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );

    const result = interaction.output_text?.trim() || '';
    res.json({ result });
  } catch (err) {
    const mapped = mapErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post('/api/ai/ask-notes', async (req: Request, res: Response) => {
  try {
    const { question, notes } = req.body as {
      question?: string;
      notes?: Array<{ id: string; title: string; updatedAt?: string; excerpt: string }>;
    };

    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const boundedNotes = Array.isArray(notes)
      ? notes
          .filter((n) => n && typeof n.id === 'string' && typeof n.excerpt === 'string')
          .slice(0, 12)
          .map((n) => ({
            id: n.id.slice(0, 128),
            title: (n.title || 'Untitled').slice(0, 180),
            updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt.slice(0, 40) : '',
            excerpt: n.excerpt.slice(0, 3500),
          }))
      : [];

    if (boundedNotes.length === 0) {
      res.json({
        answer: 'No matching notes were found in your workspace to answer that question yet. Try adding a note on this topic or broadening your phrasing.',
        citations: [],
      });
      return;
    }

    const contextBlock = boundedNotes
      .map((n, i) => `[Source ${i + 1}] noteId="${n.id}" | title="${n.title}"\n${n.excerpt}`)
      .join('\n\n---\n\n');

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        input: `Question: ${question.trim().slice(0, 800)}\n\nNotes Context:\n${contextBlock}`,
        system_instruction:
          'You answer questions strictly using the provided user notes. Be concise, clear, and accurate. If the notes do not contain the answer, say so honestly. Cite only noteId values present in the provided Notes Context, with short verbatim quotes.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    noteId: { type: 'string' },
                    title: { type: 'string' },
                    quote: { type: 'string' },
                  },
                  required: ['noteId', 'title', 'quote'],
                },
              },
            },
            required: ['answer', 'citations'],
          },
        },
      }),
    );

    const raw = interaction.output_text?.trim() || '{"answer":"","citations":[]}';
    const parsed = JSON.parse(raw) as {
      answer?: string;
      citations?: Array<{ noteId: string; title: string; quote: string }>;
    };
    const validIds = new Set(boundedNotes.map((n) => n.id));
    const citations = Array.isArray(parsed.citations)
      ? parsed.citations
          .filter((c) => c && validIds.has(c.noteId))
          .slice(0, 6)
          .map((c) => ({
            noteId: c.noteId,
            title: String(c.title || 'Untitled').slice(0, 180),
            quote: String(c.quote || '').slice(0, 260),
          }))
      : [];

    res.json({
      answer: typeof parsed.answer === 'string' && parsed.answer.trim() ? parsed.answer.trim() : 'I could not find enough detail in your notes to answer that.',
      citations,
    });
  } catch (err) {
    const mapped = mapErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post('/api/ai/suggest-connections', async (req: Request, res: Response) => {
  try {
    const { currentNote, candidates } = req.body as {
      currentNote?: { id: string; title: string; excerpt: string };
      candidates?: Array<{ id: string; title: string; excerpt: string }>;
    };

    if (!currentNote || !Array.isArray(candidates) || candidates.length === 0) {
      res.json({ suggestions: [] });
      return;
    }

    const boundedCandidates = candidates
      .filter((c) => c && c.id !== currentNote.id && typeof c.id === 'string')
      .slice(0, 25)
      .map((c) => ({
        id: c.id.slice(0, 128),
        title: (c.title || 'Untitled').slice(0, 160),
        excerpt: (c.excerpt || '').slice(0, 400),
      }));

    if (boundedCandidates.length === 0) {
      res.json({ suggestions: [] });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        input: `Current Note:\nTitle: ${currentNote.title}\nExcerpt: ${currentNote.excerpt.slice(0, 1500)}\n\nCandidate Notes:\n${boundedCandidates
          .map((c) => `- noteId="${c.id}" | title="${c.title}" | excerpt="${c.excerpt}"`)
          .join('\n')}\n\nSelect up to 4 candidate notes with meaningful conceptual overlap and give a brief 1-sentence reason for each.`,
        system_instruction: 'Return only genuine thematic or factual connections from the candidate list.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    noteId: { type: 'string' },
                    title: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['noteId', 'title', 'reason'],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      }),
    );

    const raw = interaction.output_text?.trim() || '{"suggestions":[]}';
    const parsed = JSON.parse(raw) as {
      suggestions?: Array<{ noteId: string; title: string; reason: string }>;
    };
    const validIds = new Set(boundedCandidates.map((c) => c.id));
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions
          .filter((s) => s && validIds.has(s.noteId))
          .slice(0, 4)
          .map((s) => ({
            noteId: s.noteId,
            title: String(s.title || 'Untitled').slice(0, 160),
            reason: String(s.reason || '').slice(0, 220),
          }))
      : [];

    res.json({ suggestions });
  } catch (err) {
    const mapped = mapErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Folio server:', err);
  process.exit(1);
});
