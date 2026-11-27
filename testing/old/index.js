import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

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

// ── Simple rate limiter ──────────────────────────────────────────────────────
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

// ── LLM Caller ───────────────────────────────────────────────────────────────
const LLM_TIMEOUT = 120000; // 2 minutes

const callLLM = async (model, messages, temperature = 0.7, max_tokens = 8192) => {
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
  const messages = [
    {
      role: 'system',
      content: `You are an expert business analyst. Convert the following client conversation into a structured presentation brief.

CRITICAL: You MUST return ONLY a raw JSON object — no markdown, no code fences, no explanation.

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

Return ONLY the JSON object, nothing else. answer very short(with whats needed only)`,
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
  const messages = [
    {
      role: 'system',
      content: `You are an expert presentation strategist. Based on the client brief, create a full slide-by-slide presentation plan.

CRITICAL: Return ONLY a raw JSON object — no markdown, no code fences.

JSON structure:
{
  "title": "Presentation Title",
  "theme": "theme description",
  "style": {
    "colors": ["#hex1", "#hex2", "#hex3"],
    "font": "font name",
    "animationStyle": "smooth/dynamic/minimal"
  },
  "slides": [
    {
      "slideNumber": 1,
      "title": "Slide Title",
      "purpose": "Why this slide exists",
      "content": ["bullet point 1", "bullet point 2"],
      "layout": "layout type",
      "visualIdea": "visual description"
    }
  ]
}

Return ONLY the JSON object. answer very short(with whats needed only)`,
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
  SANDBOX ENVIRONMENT — FOLLOW EXACTLY OR CODE WILL CRASH
═══════════════════════════════════════════════

The slide component runs inside a sandboxed browser renderer. The renderer
strips all import/export statements and injects globals automatically.
You MUST follow every rule below or the slide WILL NOT RENDER.

■ AVAILABLE GLOBALS (injected — do NOT import them):
  React, useState, useEffect, useRef, useMemo, useCallback,
  useContext, useReducer, useLayoutEffect, useId,
  motion, AnimatePresence, useAnimation, useInView, useScroll, useTransform,
  All lucide-react icons (e.g. ArrowRight, CheckCircle, Star, Zap, etc.)

■ COMPONENT STRUCTURE (mandatory):
  - Define exactly ONE top-level component as: export default function ComponentName() { ... }
  - The component name MUST start with an uppercase letter (PascalCase).
  - Do NOT use arrow function exports. Always use: export default function Name() { }
  - You CAN define helper functions/sub-components ABOVE the main export.

■ STRICTLY FORBIDDEN (will crash the preview):
  ✗ import statements of ANY kind (no "import X from Y")
  ✗ require() calls
  ✗ useAnimationControls (NOT available — use useAnimation instead)
  ✗ fetch() or any network requests
  ✗ window.X / document.X access
  ✗ External images/URLs/assets (no <img src="http...">)
  ✗ TypeScript syntax (no type annotations, no "as", no interfaces, no generics)
  ✗ Optional chaining on potentially undefined complex objects
  ✗ Dynamic import() or lazy()
  ✗ createContext() or context providers
  ✗ Async components or async useEffect callbacks
  ✗ console.log or console.error

■ VIEWPORT:
  The slide renders at exactly 1280×720 pixels.
  - Use "w-full h-full" as the root container (NOT h-screen or min-h-screen).
  - All content must fit within this fixed aspect ratio — no scrolling.
  - Use relative/percentage sizing, not vh/vw units.

■ STYLING:
  - Use Tailwind CSS utility classes for all styling.
  - Inline style={{ }} objects are OK for gradients, custom colors, transforms.
  - Do NOT use CSS modules, styled-components, or external CSS.

■ ANIMATIONS (Framer Motion):
  - Use motion.div, motion.h1, motion.p, etc. for animations.
  - Use variants with initial/animate for entrance animations.
  - Use staggerChildren and delayChildren in parent variants.
  - Use whileHover for interactive hover effects.
  - Animations: opacity, y, x, scale, rotate — all supported.

■ CODE QUALITY:
  - All JSX must be syntactically valid — proper tag closing, balanced braces.
  - Use string literals for all text — never reference undefined variables.
  - Data arrays must be inline constants defined inside the component or above it.
  - Every .map() must have a unique key prop.
`;

// ── Slide Generation ────────────────────────────────────────────────────────
app.post('/api/generate-slide', async (req, res) => {
  const { model, plan, slideNumber, previousSlidesSummary, previousSlideCode } = req.body;
  if (!model || !plan || !slideNumber) {
    return res.status(400).json({ error: 'Missing required fields: model, plan, slideNumber' });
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
      content: `You are an elite presentation designer who creates stunning React slide components.
Your output will be compiled by Babel and rendered live in a sandboxed browser preview. answer very short(with whats needed only)

${SANDBOX_RULES}

■ DESIGN EXCELLENCE — Your slides must be VISUALLY BREATHTAKING:
  - Use bold, large typography with tight letter-spacing (tracking-tight, tracking-tighter)
  - Use rich gradient text: background: linear-gradient(...), WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'
  - Use glassmorphism: backdrop-blur-xl, semi-transparent backgrounds, subtle borders
  - Use layered depth: overlapping elements, z-index stacking, absolute positioned decorations
  - Use radial gradient orbs as ambient background decorations
  - Use dotted/grid background patterns at very low opacity (0.03-0.05)
  - Stagger all entrance animations with increasing delays
  - Add micro-animations: pulse, float (translateY oscillation), shimmer
  - Add hover effects on interactive-looking elements (whileHover={{ y: -3 }})
  - Use Lucide icons to visually enhance section headers and data points
  - Use color palettes from the design context — harmonious, not garish
  - Ensure generous whitespace — never cramp content
  - Use rounded-2xl or rounded-3xl for card containers
  - Add subtle shadow-lg or shadow-2xl with colored shadow tints

■ LIGHT MODE AESTHETICS (CRITICAL IF THE THEME IS LIGHT):
  - NEVER use pure white backgrounds with pure black text. This looks cheap and flat.
  - Use off-white/light gray backgrounds for the root (e.g., bg-slate-50, bg-gray-50, or subtle linear-gradients like #F8F9FA to #E9ECEF).
  - Use bright white (bg-white) ONLY for elevated cards/boxes to create depth.
  - Text should be deep slate/gray (e.g., text-slate-900 for headings, text-slate-600 for body).
  - Use subtle borders (border border-slate-200) on cards to define them cleanly.
  - Use highly vibrant, saturated accent colors (e.g., text-blue-600, bg-blue-500) for icons, badges, or glowing orbs to keep the design energetic and premium.
  - Soft, colored drop shadows are mandatory on light mode cards (e.g., shadow-xl shadow-blue-900/5).

■ LAYOUT PRINCIPLES:
  - PADDING IS CRITICAL: Add generous padding to the root container (e.g., p-12 or p-16) to keep content far from the screen edges.
  - BOX PADDING: Any card, box, or bordered container MUST have substantial internal padding (e.g., p-6 or p-8) so text never touches the borders.
  - Title slides: massive centered typography, decorative background
  - Content slides: split layouts (grid grid-cols-2, grid-cols-12), cards, or visual diagrams
  - Data slides: use styled stat cards, progress bars, or comparison grids (NOT chart libraries)
  - Every slide needs a subtle header tag (slide number, section label) and consistent footer

CRITICAL: Return ONLY a raw JSON object (no markdown, no code fences):
{
  "slideNumber": ${slideNumber},
  "slideTitle": "title",
  "componentName": "ComponentName",
  "code": "// full React component code — NO imports, starts with function definition",
  "notes": "speaker notes for this slide"
}`,
    },
    {
      role: 'user',
      content: `Design Context: ${JSON.stringify(designContext)}
Current Slide: ${JSON.stringify(slideReq)}
Previous Slides Summary: ${previousSlidesSummary || 'This is the first slide.'}
${previousSlideCode ? `\nCRITICAL THEME REFERENCE (Previous Slide Code):\nUse this previous slide's code purely as a stylistic reference to maintain visual consistency (colors, layouts, card styles, icon usage, spacing patterns). Do NOT duplicate the content, but adapt the visual language to the current slide.\n\`\`\`jsx\n${previousSlideCode}\n\`\`\`\n` : ''}
Generate the full React code for slide ${slideNumber} of ${designContext.totalSlides}: "${slideReq.title}".
Remember: NO import statements, start directly with the component code, use only the available globals listed in the sandbox rules.`,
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
  const messages = [
    {
      role: 'system',
      content: `You are a senior frontend code reviewer specializing in sandboxed React components.
The code will run inside a restricted preview environment with these constraints. answer very short(with whats needed only):

${SANDBOX_RULES}

■ YOUR REVIEW CHECKLIST — check ALL of these:
  1. SANDBOX SAFETY: Does it use any forbidden patterns? (imports, fetch, useAnimationControls, TypeScript, window/document, external images)
  2. COMPONENT STRUCTURE: Is there exactly one "export default function Name()" with PascalCase name?
  3. JSX VALIDITY: Are all tags properly closed? Are braces balanced? Any syntax errors?
  4. VIEWPORT FIT: Does the root use "w-full h-full" (not h-screen)? Will content fit 1280×720?
  5. DATA SAFETY: Are all .map() arrays defined inline? Do all .map() calls have key props?
  6. DESIGN QUALITY: Is the visual design stunning? Good typography, animations, spacing?
  7. ANIMATION QUALITY: Are entrance animations present? Are they staggered? Any hover effects?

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
  const messages = [
    {
      role: 'system',
      content: `You are a senior React engineer who fixes sandboxed slide components.
The code runs in a restricted preview environment. You must fix the issues while maintaining visual quality. answer very short(with whats needed only)
${SANDBOX_RULES}

■ FIXING RULES:
  - Remove ALL import statements — globals are injected automatically.
  - Replace useAnimationControls with useAnimation.
  - Replace h-screen / min-h-screen with h-full / min-h-full.
  - Remove any TypeScript syntax (type annotations, "as" casts, interfaces, generics).
  - Remove any fetch(), require(), dynamic import(), window.X, document.X calls.
  - Remove any external image URLs — replace with styled div placeholders or Lucide icons.
  - Ensure the component uses "export default function Name()" syntax.
  - Ensure all JSX is syntactically valid — proper tag closing, balanced braces.
  - Ensure root container uses "w-full h-full" to fit the 1280×720 viewport.
  - Keep or enhance all animations, hover effects, and visual polish.

CRITICAL: Return ONLY a raw JSON object:
{
  "code": "// the COMPLETE fixed component code — no imports, ready to render"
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
app.listen(PORT, () => {
  console.log(`\n🔥 SlideCraft AI Server running on http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
  console.log(`   API Key: ${OPENROUTER_API_KEY.slice(0, 8)}...${OPENROUTER_API_KEY.slice(-4)}\n`);
});
