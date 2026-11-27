import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import path from 'path';
import { ensureDir, dataPath, writeJSON, readJSON } from './fileStore.js';
import authRoutes from './routes/auth.js';
import projectsRoutes from './routes/projects.js';
import { verifyToken } from './middleware/auth.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// ── قائمة النماذج المجانية المسموح بها فقط ──────────────────────────────
const ALLOWED_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'nvidia/nemotron-3-nano-30b-a3b:free',
  'openai/gpt-oss-20b:free',
];

function isAllowedModel(model) {
  return typeof model === 'string' && ALLOWED_MODELS.includes(model);
}

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// ── API Key Validation ───────────────────────────────────────────────────────
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
if (!OPENROUTER_API_KEY) {
  console.error('\n❌ OPENROUTER_API_KEY is not set in .env file!');
  console.error('   Create a .env file with: OPENROUTER_API_KEY=your_key_here\n');
  process.exit(1);
}

// ── Simple rate limiter (global, per IP) ─────────────────────────────────────
const rateMap = new Map();
const RATE_WINDOW = 60000; // 1 minute
const RATE_MAX = 30; // max requests per window

function rateLimit(req, res, next) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW) {
    rateMap.set(ip, { start: now, count: 1 });
    return next();
  }
  entry.count++;
  if (entry.count > RATE_MAX) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  next();
}

app.use('/api', rateLimit);

// ── Per-user rate limiter for AI endpoints (prevents abuse by a single account) ──
const aiUsageMap = new Map();
const AI_RATE_WINDOW = 10 * 60 * 1000; // 10 minutes
const AI_RATE_MAX = 60;

function aiRateLimit(req, res, next) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const now = Date.now();
  const entry = aiUsageMap.get(userId);

  if (!entry || now - entry.start > AI_RATE_WINDOW) {
    aiUsageMap.set(userId, { start: now, count: 1 });
    return next();
  }
  entry.count++;
  if (entry.count > AI_RATE_MAX) {
    const retryAfterSec = Math.ceil((AI_RATE_WINDOW - (now - entry.start)) / 1000);
    return res.status(429).json({
      error: `لقد تجاوزت الحد المسموح به من طلبات الذكاء الاصطناعي. حاول مرة أخرى بعد ${Math.ceil(retryAfterSec / 60)} دقيقة.`
    });
  }
  next();
}

// ── App Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectsRoutes);

// ── حماية مسارات الذكاء الاصطناعي: المصادقة أولًا، ثم حد الاستخدام لكل مستخدم ──
app.use('/api/llm', verifyToken, aiRateLimit);
app.use('/api/client-brief', verifyToken, aiRateLimit);
app.use('/api/presentation-plan', verifyToken, aiRateLimit);
app.use('/api/generate-slide', verifyToken, aiRateLimit);
app.use('/api/review-slide', verifyToken, aiRateLimit);
app.use('/api/fix-slide', verifyToken, aiRateLimit);

// ── LLM Caller (with automatic retry on upstream 429 rate limits) ───────────
const LLM_TIMEOUT = 120000; // 2 minutes
const MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAYS_MS = [5000, 10000, 20000]; // fallback if provider doesn't specify

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callLLM = async (model, messages, temperature = 0.7, max_tokens = 8192) => {
  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        { model, messages, temperature, max_tokens },
        {
          headers: {
            'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://pitchforge.ai',
            'X-Title': 'SlideCraft AI',
          },
          timeout: LLM_TIMEOUT,
        }
      );
      return response.data;
    } catch (error) {
      lastError = error;
      const status = error.response?.data?.error?.code || error.response?.status;
      const isRateLimit = status === 429;

      // لا نعيد المحاولة إن لم يكن السبب تجاوز حد الطلبات، أو إن كانت هذه آخر محاولة
      if (!isRateLimit || attempt === MAX_RETRIES) {
        throw error;
      }

      const retryAfterSeconds = error.response?.data?.error?.metadata?.retry_after_seconds;
      const waitMs = retryAfterSeconds
        ? retryAfterSeconds * 1000
        : DEFAULT_RETRY_DELAYS_MS[attempt] || 20000;

      console.warn(
        `⏳ Rate limited on "${model}" (attempt ${attempt + 1}/${MAX_RETRIES + 1}). Retrying in ${Math.round(waitMs / 1000)}s...`
      );
      await sleep(waitMs);
    }
  }

  throw lastError;
};

// ── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    apiKeyConfigured: !!OPENROUTER_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

// ── Generic LLM endpoint ────────────────────────────────────────────────────
app.post('/api/llm', async (req, res) => {
  const { model, messages, temperature } = req.body;
  if (!model || !messages) {
    return res.status(400).json({ error: 'Missing required fields: model, messages' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  try {
    const data = await callLLM(model, messages, temperature);
    res.json(data);
  } catch (error) {
    console.error('LLM Error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

// ── Client Brief Extraction ─────────────────────────────────────────────────
app.post('/api/client-brief', async (req, res) => {
  const { model, chatHistory } = req.body;
  if (!model || !chatHistory) {
    return res.status(400).json({ error: 'Missing required fields: model, chatHistory' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  const messages = [
    {
      role: 'system',
      content: `You are an expert business analyst. Convert the following client conversation into a structured presentation brief.

CRITICAL: You MUST return ONLY a raw JSON object — no markdown, no code fences, no explanation, dont talk too much..

The JSON must have these exact keys:
- projectTitle (string)
- clientName (string)  
- companyName (string)
- topic (string)
- audience (string)
- goal (string)
- slideCount (number, between 5-15)
- tone (string, e.g. "professional", "casual", "inspirational")
- visualStyle (string, e.g. "modern minimalist", "bold corporate")
- colors (array of hex color strings)
- keyPoints (array of strings)
- requiredSections (array of strings)
- callToAction (string)
- the default style is light mode

Return ONLY the JSON object, nothing else. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw JSON.`,
    },
    {
      role: 'user',
      content: `Conversation:\n${chatHistory}`,
    },
  ];

  try {
    const data = await callLLM(model, messages, 0.3);
    res.json(data);
  } catch (error) {
    console.error('Brief Error:', error.response?.data || error.message);
    res.status(500).json({ error: error.message });
  }
});

// ── Presentation Plan ───────────────────────────────────────────────────────
app.post('/api/presentation-plan', async (req, res) => {
  const { model, brief } = req.body;
  if (!model || !brief) {
    return res.status(400).json({ error: 'Missing required fields: model, brief' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  const messages = [
    {
      role: 'system',
      content: `You are an expert presentation strategist. Based on the client brief, create a full slide-by-slide presentation plan.

CRITICAL: Return ONLY a raw JSON object — no markdown, no code fences, dont talk too much.

■ PREMIUM DESIGN THINKING (CRITICAL):
- Avoid generic AI-generated aesthetics like standard corporate designs or cliched purple gradients on white.
- Choose a BOLD aesthetic direction ("theme") matching the topic. Examples of directions:
  * "brutally minimal" (extremely spacious, high contrast, elegant restraint)
  * "retro-futuristic" (glowing borders, dark cyber themes, neon accents)
  * "luxury/refined" (editorial serif titles, warm muted backgrounds, rich gold or emerald accents)
  * "editorial/magazine" (huge text overlaps, diagonal layouts, high density text blocks)
  * "brutalist/raw" (stark borders, heavy typography, high contrast neon-on-black, raw utility)
  * "art deco/geometric" (clean patterns, sharp lines, symmetrical elegant cards)
  * "soft/pastel" (organic shapes, glassmorphism, soft colorful blurred backdrops)
  * "industrial/utilitarian" (monospaced details, grid layouts, technical gray and safety orange accents)
- Pair a distinctive display font with a refined body font (e.g., "Syne & Outfit", "Playfair Display & Sora", "Clash Display & Plus Jakarta Sans", "Cabinet Grotesk & Satoshi", "Cinzel & Montserrat"). Record this pairing under "style.font".
- Design a highly curated, sophisticated color palette with 3-4 dominant colors and sharp accents under "style.colors".

JSON structure:
{
  "title": "Presentation Title",
  "theme": "A concise description of the bold aesthetic direction, tone, and visual atmosphere chosen",
  "style": {
    "colors": ["#hex1", "#hex2", "#hex3"],
    "font": "Distinctive Display Font & Refined Body Font (e.g., 'Syne & Outfit')",
    "animationStyle": "smooth/dynamic/minimal"
  },
  "slides": [
    {
      "slideNumber": 1,
      "title": "Slide Title",
      "purpose": "Why this slide exists",
      "content": ["bullet point 1", "bullet point 2"],
      "layout": "layout type (e.g. split-screen, 3-column-grid, center-hero, offset-asymmetric)",
      "visualIdea": "visual description of layouts, graphics, and atmospheric details to render"
    }
  ]
}

Return ONLY the JSON object. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw JSON.`,
    },
    {
      role: 'user',
      content: `Client Brief:\n${JSON.stringify(brief, null, 2)}`,
    },
  ];

  try {
    const data = await callLLM(model, messages, 0.5);
    res.json(data);
  } catch (error) {
    console.error('Plan Error:', error.response?.data || error.message);
    res.status(500).json({ error: error.message });
  }
});

// ── Shared sandbox constraint sheet ─────────────────────────────────────────
const SANDBOX_RULES = `
═══════════════════════════════════════════════
  HTML SANDBOX ENVIRONMENT — FOLLOW EXACTLY
═══════════════════════════════════════════════

The slide will be rendered inside a sandboxed iframe.
You MUST follow every rule below or the slide WILL NOT RENDER properly.

■ OUTPUT FORMAT:
  - Generate ONLY raw HTML code. Do NOT output markdown code blocks.
  - Do NOT wrap it in <html> or <body> tags. The output is injected directly into <body>.
  - Do NOT write React/JSX. Use standard HTML tags (<div>, <span>, <h1>, etc.).
  - Use class="..." instead of className="...".
  - CRITICAL JSON ESCAPING: You MUST use SINGLE QUOTES for all HTML attributes (e.g. class='w-full text-white') or properly escape double quotes (\\"). Unescaped double quotes will crash the JSON parser!

■ STYLING (Tailwind CSS):
  - Tailwind CSS is pre-loaded. Use utility classes for all styling.
  - Inline styles (style="...") are OK for gradients, custom colors, or specific transforms.
  - No CSS modules or external stylesheets.

■ ANIMATIONS:
  - Framer Motion is NOT available.
  - Use Tailwind CSS animation classes (animate-pulse, animate-bounce, etc.).
  - Two custom animations are pre-loaded: animate-fade-in and animate-slide-up.
  - You can write custom CSS keyframes using a <style> block at the top of your HTML.

■ ICONS & CONCISENESS:
  - Lucide icons as React components are NOT available.
  - If you need icons, use inline SVG code, but KEEP THEM EXTREMELY SIMPLE (under 200 characters). 
  - Do NOT generate massive complex inline SVGs, as this will exceed your output token limit and crash the system. Use colored div shapes if you need complex visuals.
  - Keep the overall HTML concise. Do not link to external icon fonts.

■ STRICTLY FORBIDDEN:
  ✗ React syntax (className, {}, useEffect, useState, <motion.div>)
  ✗ External images or URLs (no <img src="http...">)
  ✗ Unclosed HTML tags

■ VIEWPORT:
  - The slide renders at exactly 1280×720 pixels.
  - The ROOT element MUST be: <div class='w-full h-full relative overflow-hidden ...'>
  - EVERYTHING must fit within 1280×720. If content overflows, the bottom gets cut off!
`;

// ── Slide Generation ────────────────────────────────────────────────────────
app.post('/api/generate-slide', async (req, res) => {
  const { model, plan, slideNumber, previousSlidesSummary, previousSlideCode } = req.body;
  if (!model || !plan || !slideNumber) {
    return res.status(400).json({ error: 'Missing required fields: model, plan, slideNumber' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  const slideReq = plan.slides.find(s => s.slideNumber === slideNumber);
  if (!slideReq) {
    return res.status(400).json({ error: `Slide ${slideNumber} not found in plan` });
  }

  const designContext = {
    title: plan.title,
    theme: plan.theme,
    style: plan.style,
    totalSlides: plan.slides.length,
  };

  const messages = [
    {
      role: 'system',
      content: `You are an elite presentation designer who creates stunning HTML slide components that avoid cheap, generic "AI slop" aesthetics.
Your output will be injected into a sandboxed iframe. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw JSON, dont talk too much.

${SANDBOX_RULES}

■ THE SKILL.MD VISUAL & AESTHETICS DIRECTIVES — MAKE THIS UNFORGETTABLE:
  - BOLD AESTHETIC DIRECTION: Commit fully to the style plan's chosen tone (e.g., brutally minimal, retro-futuristic, luxury/refined, playful/toy-like, editorial/magazine, brutalist/raw, art deco/geometric, soft/pastel, industrial/utilitarian). Execute the chosen aesthetic with high precision and intense intentionality.
  - DISTINCTIVE TYPOGRAPHY & FONT PAIRING:
    * You MUST import the planned display and body fonts at the top of your custom <style> block using @import url('https://fonts.googleapis.com/css2?family=...&family=...&display=swap');
    * Apply the distinctive display font for titles/headers and the refined body font for descriptions/bullets.
    * Use a clean CSS declaration in your <style> block, e.g.:
      .font-display { font-family: 'Syne', sans-serif; }
      .font-body { font-family: 'Outfit', sans-serif; }
    * Never use generic system fonts or plain Inter/Arial for everything. Make unexpected, characterful typographic choices.
  - COLOR & DEPTH:
    * Commit to a cohesive theme using the planned colors. Dominant colors with sharp accents outperform timid, evenly-distributed palettes.
    * NEVER use generic flat purple-to-pink gradients on pure white.
    * Create atmospheric depth rather than defaulting to solid backgrounds. Apply creative forms like gradient meshes, glowing colored orbs, noise/grain textures, low-opacity geometric grids/patterns, layered transparencies, and dramatic soft shadows with colored tints.
  - SPATIAL COMPOSITION & LAYOUTS:
    * Break the grid! Avoid simple, boring, predictable card grids.
    * Use unexpected layouts: asymmetry, overlapping elements, diagonal flows, and grid-breaking graphics.
    * Balance beautiful negative space with controlled density.
  - MICRO-ANIMATIONS & MOTION:
    * Write custom CSS keyframes (e.g., fade-in, slide-up-reveal, scale-up, or custom floating paths) in your <style> block.
    * Implement a beautifully orchestrated slide load using staggered animation delays (e.g., style='animation-delay: 100ms', 'animation-delay: 200ms') to reveal headers, cards, and bullet points sequentially.
    * Ensure hover states are highly interactive and responsive.
  - ICONS & SVGS:
    * If you need icons or decorative shapes, use clean, highly polished inline SVGs. Keep them elegant and concise.
    * Use bold colored div shapes, glowing accent badges, or sleek borders if complex SVG graphics are not needed.

■ LIGHT MODE AESTHETICS (CRITICAL IF THE THEME IS LIGHT):
  - NEVER use pure white backgrounds with pure black text. This looks cheap and flat.
  - Use off-white/light gray backgrounds for the root (e.g., bg-slate-50, bg-gray-50, or subtle linear-gradients like #F8F9FA to #E9ECEF).
  - Use bright white (bg-white) ONLY for elevated cards/boxes to create depth.
  - Text should be deep slate/gray (e.g., text-slate-900 for headings, text-slate-600 for body).
  - Use subtle borders (border border-slate-200) on cards to define them cleanly.
  - Soft, colored drop shadows are mandatory on light mode cards (e.g., shadow-xl shadow-blue-900/5).

■ LAYOUT CONSTRAINTS (CRITICAL — READ CAREFULLY):
  - HEIGHT CONSTRAINT: The slide is EXACTLY 720px tall. Content that overflows is INVISIBLE. You MUST keep content concise.
  - PADDING: Add generous padding to the root container (p-10 or p-12). Cards/boxes need internal padding (p-4 or p-6).
  - MAX ITEMS: MAX 3 bullet points per block. MAX 2-3 cards per row. Fewer items = better design.
  - FONT SIZE LIMITS: Title text max text-5xl (48px). Body text max text-lg (18px). Never use text-6xl, text-7xl, text-8xl for headings — they eat up too much vertical space.
  - NO OVERLAPPING LAYERS: Do NOT stack absolute-positioned content blocks on top of each other. Use absolute positioning ONLY for decorative background elements (blurs, gradients, patterns). All actual content (text, cards, images) MUST be in the normal document flow using flex or grid to prevent overlapping.
  - Every slide needs a subtle header tag and consistent footer.

CRITICAL: Return ONLY a raw JSON object (no markdown, no code fences):
{
  "slideNumber": ${slideNumber},
  "slideTitle": "title",
  "componentName": "SlideHTML",
  "code": "<!-- full HTML code goes here -->",
  "notes": "speaker notes for this slide"
}`,
    },
    {
      role: 'user',
      content: `Design Context: ${JSON.stringify(designContext)}
Current Slide: ${JSON.stringify(slideReq)}
Previous Slides Summary: ${previousSlidesSummary || 'This is the first slide.'}
${previousSlideCode ? `\nCRITICAL THEME REFERENCE (Previous Slide Code):\nUse this previous slide's code purely as a stylistic reference to maintain visual consistency (colors, layouts, card styles, icon usage, spacing patterns). Do NOT duplicate the content, but adapt the visual language to the current slide.\n\`\`\`jsx\n${previousSlideCode}\n\`\`\`\n` : ''}
Generate the full HTML code for slide ${slideNumber} of ${designContext.totalSlides}: "${slideReq.title}".
Remember: Generate pure HTML, NO React syntax, use class= instead of className=.`,
    },
  ];

  try {
    const data = await callLLM(model, messages, 0.7);
    res.json(data);
  } catch (error) {
    console.error(`Slide ${slideNumber} Error:`, error.response?.data || error.message);
    res.status(500).json({ error: error.message });
  }
});

// ── Slide Review ────────────────────────────────────────────────────────────
app.post('/api/review-slide', async (req, res) => {
  const { model, code, slideRequirements } = req.body;
  if (!model || !code) {
    return res.status(400).json({ error: 'Missing required fields: model, code' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  const messages = [
    {
      role: 'system',
      content: `You are a senior frontend code reviewer specializing in sandboxed HTML components.
The code will run inside an iframe. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw JSON, dont talk too much..

${SANDBOX_RULES}

■ YOUR REVIEW CHECKLIST — check ALL of these:
  1. HTML VALIDITY: Are all tags properly closed? Any syntax errors?
  2. REACT SYNTAX LEAKS: Are there any className="", {} bindings, or <motion.div> tags? These are forbidden!
  3. VIEWPORT FIT: Does the root use "w-full h-full"? Will content fit 1280×720?
  4. DESIGN QUALITY: Does the slide look breathtaking and match the premium theme? Is there a proper Google Font imported at the top of the <style> block matching the style plan? Are display and body fonts correctly applied? Does it use unexpected spatial compositions, atmospheric backgrounds, staggered reveals, and avoids generic AI aesthetics (like simple flat purple gradients on white)?
  5. EXTERNAL ASSETS: Are there any <img src="http"> tags? They are forbidden. Only inline SVGs allowed.

If ANY sandbox safety issue exists → status MUST be "needs_fix".
If visual quality is mediocre but code is safe → "approved" (suggestions only).

CRITICAL: Return ONLY a raw JSON object:
{
  "status": "approved" or "needs_fix",
  "issues": ["specific issue 1", "specific issue 2"],
  "suggestions": ["improvement suggestion 1"]
}

Return ONLY the JSON.`,
    },
    {
      role: 'user',
      content: `Slide Requirements: ${JSON.stringify(slideRequirements)}\n\nCode to review:\n${code}\n\nReview for sandbox compatibility AND visual quality.`,
    },
  ];

  try {
    const data = await callLLM(model, messages, 0.3);
    res.json(data);
  } catch (error) {
    console.error('Review Error:', error.response?.data || error.message);
    res.status(500).json({ error: error.message });
  }
});

// ── Slide Fix ───────────────────────────────────────────────────────────────
app.post('/api/fix-slide', async (req, res) => {
  const { model, code, issues, suggestions } = req.body;
  if (!model || !code) {
    return res.status(400).json({ error: 'Missing required fields: model, code' });
  }
  if (!isAllowedModel(model)) {
    return res.status(403).json({ error: 'النموذج المطلوب غير مسموح به' });
  }
  const messages = [
    {
      role: 'system',
      content: `You are a senior frontend engineer who fixes sandboxed HTML slide components.
The code runs in a restricted iframe environment. You must fix the issues while maintaining visual quality. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw JSON, dont talk too much..
${SANDBOX_RULES}

■ FIXING RULES:
  - Convert ALL React syntax to HTML (className -> class, style={{}} -> style="").
  - Remove <motion.div> tags and replace them with standard <div> tags with Tailwind animate classes.
  - Remove any {} data bindings. Evaluate them to static HTML text.
  - Remove any external image URLs — replace with inline SVGs or styled div placeholders.
  - Ensure all HTML is syntactically valid — proper tag closing.
  - Ensure root container uses "w-full h-full" to fit the 1280×720 viewport.
  - Ensure Google Fonts are properly imported in the custom <style> block and applied correctly for the premium typography pairing.

CRITICAL: Return ONLY a raw JSON object:
{
  "code": "<!-- the COMPLETE fixed HTML code -->"
}

Return ONLY the JSON.`,
    },
    {
      role: 'user',
      content: `Original Code:\n${code}\n\nIssues found:\n${JSON.stringify(issues, null, 2)}\n\nSuggestions:\n${JSON.stringify(suggestions || [], null, 2)}\n\nFix all issues. Return the COMPLETE fixed code.`,
    },
  ];

  try {
    const data = await callLLM(model, messages, 0.5);
    res.json(data);
  } catch (error) {
    console.error('Fix Error:', error.response?.data || error.message);
    res.status(500).json({ error: error.message });
  }
});

// ── Global error handling ───────────────────────────────────────────────────
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// ── Start Server ────────────────────────────────────────────────────────────
const startServer = async () => {
  await ensureDir(path.join(dataPath, 'projects'));

  const usersFile = path.join(dataPath, 'users.json');
  try {
    await readJSON(usersFile, null);
  } catch(e) {
    await writeJSON(usersFile, []);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🔥 SlideCraft AI Server running on http://localhost:${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/api/health`);
    console.log(`   API Key: ${OPENROUTER_API_KEY.slice(0, 8)}...${OPENROUTER_API_KEY.slice(-4)}\n`);
  });
};

startServer();