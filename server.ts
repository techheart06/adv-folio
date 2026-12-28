import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: '6mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL = 'gemini-helium';

function handleAiError(res: Response, error: unknown, fallbackMessage: string) {
  const errObj = error as { status?: number; message?: string };
  const status = typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
    ? errObj.status
    : 500;
  const rawMessage = errObj?.message || fallbackMessage;
  let userMessage = rawMessage;
  if (rawMessage.includes('API_KEY_INVALID') || status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    userMessage = 'Please check your API key in Settings > Secrets and try again.';
  } else if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    userMessage = 'Rate limit or quota reached. Please wait a moment and try again.';
  }
  console.error('[AI API Error]', fallbackMessage, rawMessage);
  return res.status(status).json({ error: userMessage });
}

function buildContextText(params: {
  title?: string;
  content?: string;
  checklist?: Array<{ text: string; done: boolean }>;
  attachmentsText?: string;
}): string {
  const parts: string[] = [];
  if (params.title?.trim()) parts.push(`Title: ${params.title.trim().slice(0, 200)}`);
  if (params.content?.trim()) parts.push(`Note Content:\n${params.content.trim().slice(0, 24000)}`);
  if (Array.isArray(params.checklist) && params.checklist.length > 0) {
    const items = params.checklist
      .slice(0, 60)
      .map((item) => `- [${item.done ? 'x' : ' '}] ${String(item.text || '').slice(0, 240)}`)
      .join('\n');
    parts.push(`Existing Checklist:\n${items}`);
  }
  if (params.attachmentsText?.trim()) {
    parts.push(`Attached Files Text:\n${params.attachmentsText.trim().slice(0, 20000)}`);
  }
  return parts.join('\n\n').trim();
}

function buildInputBlocks(
  textPrompt: string,
  imageAttachment?: { mimeType?: string; data?: string }
) {
  if (
    imageAttachment &&
    typeof imageAttachment.data === 'string' &&
    imageAttachment.data.length > 0 &&
    typeof imageAttachment.mimeType === 'string' &&
    imageAttachment.mimeType.startsWith('image/')
  ) {
    return [
      {
        type: 'image' as const,
        mime_type: imageAttachment.mimeType,
        data: imageAttachment.data,
      },
      {
        type: 'text' as const,
        text: textPrompt,
      },
    ];
  }
  return textPrompt;
}

app.post('/api/ai/roadmap', async (req: Request, res: Response) => {
  try {
    const {
      title = '',
      content = '',
      checklist = [],
      attachmentsText = '',
      imageAttachment,
      currentDate = new Date().toISOString(),
      timezone = 'UTC',
    } = req.body ?? {};

    const context = buildContextText({ title, content, checklist, attachmentsText });
    if (!context && !imageAttachment?.data) {
      return res.status(400).json({ error: 'Write a few words or attach a file before generating a roadmap.' });
    }

    const prompt = `Current date/time: ${currentDate} (Timezone: ${timezone}).
Analyze this note and produce an actionable step-by-step roadmap, a brief executive summary, a suggested single-word/two-word category, up to 4 concise tags, and practical checklist tasks with suggested relative day offsets (0 = today, 1 = tomorrow, etc.).

${context || '(See attached image)'}`;

    const interaction = await ai.interactions.create({
      model: MODEL,
      input: buildInputBlocks(prompt, imageAttachment),
      system_instruction:
        'You are a thoughtful, crisp productivity planner. Create realistic, concrete roadmap milestones grounded directly in the user note and any attached files or images. Keep phrasing plain, clear, and concise. Avoid jargon.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: '2-3 sentence summary of the note and goal.' },
            suggestedCategory: { type: 'string', description: 'Short category like Work, Research, Launch, Personal, or Finance.' },
            suggestedTags: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 4 short lowercase tags without #.',
            },
            milestones: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  phase: { type: 'string', description: 'Short phase label, e.g. Phase 1, Week 1, Research.' },
                  title: { type: 'string', description: 'Concise milestone action title.' },
                  detail: { type: 'string', description: 'Concrete 1-2 sentence instruction.' },
                  suggestedDays: { type: 'integer', description: 'Recommended days from today (0-90).' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                },
                required: ['phase', 'title', 'detail', 'suggestedDays', 'priority'],
              },
              description: '4 to 8 ordered roadmap steps.',
            },
            quickTasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string', description: 'Immediate checkbox task.' },
                  dueInDays: { type: 'integer', description: 'Days from today (0-30).' },
                },
                required: ['text', 'dueInDays'],
              },
              description: '3 to 6 immediate checklist items.',
            },
          },
          required: ['summary', 'suggestedCategory', 'suggestedTags', 'milestones', 'quickTasks'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Empty response from AI planner.' });
    }
    const parsed = JSON.parse(raw);
    return res.json(parsed);
  } catch (error) {
    return handleAiError(res, error, 'Could not generate roadmap.');
  }
});

app.post('/api/ai/categorize', async (req: Request, res: Response) => {
  try {
    const {
      title = '',
      content = '',
      attachmentsText = '',
      existingCategories = [],
    } = req.body ?? {};

    const context = buildContextText({ title, content, attachmentsText });
    if (!context) {
      return res.status(400).json({ error: 'Add note text before auto-categorizing.' });
    }

    const cats = Array.isArray(existingCategories)
      ? existingCategories.filter((c): c is string => typeof c === 'string').slice(0, 20).join(', ')
      : '';

    const interaction = await ai.interactions.create({
      model: MODEL,
      input: `Existing categories in user workspace: ${cats || 'None yet'}.\nPrefer reusing a matching existing category if sensible.\n\n${context}`,
      system_instruction:
        'Classify the note cleanly. Return a concise category (1-2 words), 2-5 short lowercase tags without punctuation, and a one-sentence summary.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
            summary: { type: 'string' },
          },
          required: ['category', 'tags', 'summary'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Empty response from AI categorizer.' });
    }
    return res.json(JSON.parse(raw));
  } catch (error) {
    return handleAiError(res, error, 'Could not categorize note.');
  }
});

app.post('/api/ai/extract-tasks', async (req: Request, res: Response) => {
  try {
    const {
      title = '',
      content = '',
      attachmentsText = '',
      currentDate = new Date().toISOString(),
      timezone = 'UTC',
    } = req.body ?? {};

    const context = buildContextText({ title, content, attachmentsText });
    if (!context) {
      return res.status(400).json({ error: 'Add note text before extracting reminders.' });
    }

    const interaction = await ai.interactions.create({
      model: MODEL,
      input: `Current UTC timestamp: ${currentDate}. User timezone: ${timezone}.\nExtract actionable reminders or follow-ups from this note with sensible ISO 8601 UTC dueAt timestamps.\n\n${context}`,
      system_instruction:
        'Extract concrete work reminders and deadlines mentioned or implied in the note. Keep titles under 12 words. Use realistic future ISO 8601 timestamps relative to the provided current timestamp.',
      generation_config: { thinking_level: 'low' },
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
                  dueAtIso: { type: 'string', description: 'ISO 8601 UTC timestamp.' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                  recurrence: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly'] },
                },
                required: ['title', 'dueAtIso', 'priority', 'recurrence'],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Empty response from AI task extractor.' });
    }
    return res.json(JSON.parse(raw));
  } catch (error) {
    return handleAiError(res, error, 'Could not extract reminders.');
  }
});

app.post('/api/ai/summarize', async (req: Request, res: Response) => {
  try {
    const { title = '', content = '', attachmentsText = '' } = req.body ?? {};
    const context = buildContextText({ title, content, attachmentsText });
    if (!context) {
      return res.status(400).json({ error: 'Add note text before summarizing.' });
    }

    const interaction = await ai.interactions.create({
      model: MODEL,
      input: context,
      system_instruction:
        'Summarize this note clearly in plain prose, list 3-5 key points, and suggest one clarifying follow-up question that would make the plan stronger.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            keyTakeaways: { type: 'array', items: { type: 'string' } },
            nextQuestion: { type: 'string' },
          },
          required: ['summary', 'keyTakeaways', 'nextQuestion'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Empty response from AI summarizer.' });
    }
    return res.json(JSON.parse(raw));
  } catch (error) {
    return handleAiError(res, error, 'Could not summarize note.');
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Folio server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
