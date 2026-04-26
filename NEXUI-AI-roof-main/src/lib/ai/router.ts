// ─── AI Intent Router ──────────────────────────────────────────
// Lightweight rule-based NLP system that classifies user input
// and routes to the appropriate AI service module.

export type AIIntent = 'image' | 'ui' | 'code' | 'text'

export interface RouteResult {
  intent: AIIntent
  confidence: number
  extractedPrompt: string        // cleaned prompt for the downstream service
  idealModel?: string           // the "best" model for this specific task
  metadata: Record<string, string>
}

// ─── Pattern Definitions ───────────────────────────────────────
// Each pattern group has keywords/phrases and a weight. Higher weight = higher confidence.

const IMAGE_PATTERNS: [RegExp, number][] = [
  [/\b(generate|create|make|draw|render|design)\s+(an?\s+)?(image|picture|photo|illustration|artwork|icon|logo|banner|poster|avatar|thumbnail)/i, 0.95],
  [/\b(generate|create|make|draw|render|design)\s+(me\s+)?(an?\s+)?(image|picture|photo|illustration)/i, 0.95],
  [/\bimage\s+of\b/i, 0.9],
  [/\bpicture\s+of\b/i, 0.9],
  [/\bdraw\s+(me\s+)?/i, 0.85],
  [/\billustrat(e|ion)\b/i, 0.8],
  [/\b(wallpaper|background\s+image|cover\s+art|concept\s+art)\b/i, 0.8],
  [/\bvisualize\b/i, 0.7],
  [/\b(dall-?e|midjourney|stable\s+diffusion|image\s+gen)/i, 0.9],
]

const UI_PATTERNS: [RegExp, number][] = [
  [/\b(create|build|design|make|generate)\s+(a\s+|an\s+|the\s+)?(UI|user\s+interface|frontend|front-?end|webpage|web\s+page|landing\s+page|dashboard|layout|component)/i, 0.95],
  [/\b(design|build|create)\s+(a\s+|an\s+)?(login|signup|sign-?up|registration|profile|settings|pricing|hero|navbar|sidebar|footer|modal|card|form)\s*(page|screen|section|component|view)?\b/i, 0.9],
  [/\b(react|vue|angular|svelte|nextjs|next\.js)\s+(component|page|app|layout)/i, 0.9],
  [/\b(tailwind|css|styled|glassmorphism|responsive\s+design|dark\s+mode)\b.*\b(component|page|ui|layout|design)\b/i, 0.85],
  [/\bUI\/UX\b/i, 0.85],
  [/\b(wireframe|mockup|prototype|figma)\b/i, 0.8],
  [/\bdesign\s+system\b/i, 0.85],
  // Image-to-UI patterns
  [/\b(replicate|reproduce|recreate|copy|clone|match)\s+(this|the|that)?\s*(ui|design|page|layout|screen|interface|website)\b/i, 0.95],
  [/\b(convert|turn)\s+(this|the)?\s*(image|screenshot|picture|photo)\s*(to|into)\s*(code|html|ui|react|component)\b/i, 0.95],
  [/\b(make|build|create)\s+(this|it|something)\s*(like|similar)\b/i, 0.85],
  [/\b(exact|same|identical)\s*(code|ui|design|page)\b/i, 0.9],
  // ── NEW: Broad website/page/app patterns ──
  [/\b(create|build|make|design|generate)\s+.{0,30}\b(website|webpage|web\s*site|web\s*page|web\s*app|site)\b/i, 0.92],
  [/\b(create|build|make|design|generate)\s+.{0,30}\b(page|screen|app|application)\b/i, 0.85],
  [/\b(create|build|make|design|generate)\s+.{0,40}\bui\b/i, 0.9],
  [/\blanding\s+page\b/i, 0.9],
  [/\b(portfolio|e-?commerce|blog|store|shop|marketplace|booking|restaurant|hotel|travel|jewel|birthday|wedding|music|movie|gym|fitness|medical|hospital|school|education)\s*(website|page|ui|app|site|landing|platform)?\b/i, 0.82],
  [/\bbeautiful\b.*\b(page|ui|website|design|interface|app)\b/i, 0.88],
  [/\b(stunning|gorgeous|modern|premium|luxury|elegant|sleek)\b.*\b(page|ui|website|design|interface|app|site)\b/i, 0.88],
]

const CODE_PATTERNS: [RegExp, number][] = [
  [/\b(write|create|build|implement|code|develop|make)\s+(a\s+|an\s+|the\s+)?(function|class|module|api|endpoint|server|backend|back-?end|service|script|program|algorithm|CLI|tool|library|package|bot|crawler|scraper)/i, 0.95],
  [/\b(full[\s-]?stack|CRUD|REST\s*API|GraphQL|microservice|websocket|database|schema|migration|authentication|auth)\b/i, 0.9],
  [/\b(python|javascript|typescript|rust|go|java|c\+\+|ruby|php|swift|kotlin)\s+(code|script|program|function|class)/i, 0.9],
  [/\b(debug|fix|optimize|test|deploy)\s+(this|the|my|a)?\s*(code|function|app|program|script|bug)/i, 0.85],
  [/\b(node\.?js|express|fastify|django|flask|spring|rails|laravel)\b/i, 0.8],
  [/\b(docker|kubernetes|ci\/cd|aws|azure|gcp|terraform|ansible)\b/i, 0.8],
  [/\b(sort|search|binary|hash|tree|graph|linked\s+list|queue|stack)\s*(algorithm|implementation)?/i, 0.8],
  [/\bwrite\s+code\b/i, 0.9],
  [/\bbuild\s+(an?\s+)?API\b/i, 0.9],
  // Analyze/review code patterns
  [/\b(analyze|review|audit|check|evaluate)\s+(this|the|my)?\s*(code|html|css|javascript|script)\b/i, 0.85],
  [/\b(give|show|get)\s+(me\s+)?(the\s+)?(exact|full|complete)?\s*code\b/i, 0.9],
]

// ─── Intent Scoring ────────────────────────────────────────────

function scoreIntent(message: string, patterns: [RegExp, number][]): number {
  let maxScore = 0
  for (const [pattern, weight] of patterns) {
    if (pattern.test(message)) {
      maxScore = Math.max(maxScore, weight)
    }
  }
  return maxScore
}

// ─── Prompt Extraction ─────────────────────────────────────────
// Cleans the user's message to extract the meaningful prompt for each service.

function extractImagePrompt(message: string): string {
  // Remove common prefixes like "generate an image of", "draw me a", etc.
  return message
    .replace(/^(please\s+)?/i, '')
    .replace(/^(can\s+you\s+)?/i, '')
    .replace(/^(generate|create|make|draw|render|design)\s+(me\s+)?(an?\s+)?(image|picture|photo|illustration|artwork)(\s+of)?\s*/i, '')
    .replace(/^(image|picture)\s+of\s*/i, '')
    .trim() || message
}

function extractUIPrompt(message: string): string {
  return message
    .replace(/^(please\s+)?/i, '')
    .replace(/^(can\s+you\s+)?/i, '')
    .replace(/^(create|build|design|make|generate)\s+(me\s+)?(a\s+|an\s+|the\s+)?/i, '')
    .trim() || message
}

function extractCodePrompt(message: string): string {
  return message
    .replace(/^(please\s+)?/i, '')
    .replace(/^(can\s+you\s+)?/i, '')
    .replace(/^(write|create|build|implement|code|develop|make)\s+(me\s+)?(a\s+|an\s+|the\s+)?/i, '')
    .trim() || message
}

// ─── Main Router ───────────────────────────────────────────────

export function routeIntent(message: string, hasImage: boolean = false): RouteResult {
  const imageScore = scoreIntent(message, IMAGE_PATTERNS)
  let uiScore = scoreIntent(message, UI_PATTERNS)
  const codeScore = scoreIntent(message, CODE_PATTERNS)

  // If an image is attached, boost UI score significantly
  // because the user likely wants to replicate/analyze the UI
  if (hasImage) {
    uiScore = Math.max(uiScore, 0.9)
  }

  // Determine the winning intent
  const scores: { intent: AIIntent; score: number }[] = [
    { intent: 'image', score: imageScore },
    { intent: 'ui', score: uiScore },
    { intent: 'code', score: codeScore },
  ]

  // Sort by score descending
  scores.sort((a, b) => b.score - a.score)

  const best = scores[0]

  // If no pattern matched with sufficient confidence, default to text
  if (best.score < 0.6) {
    return {
      intent: 'text',
      confidence: 1.0,
      extractedPrompt: message,
      metadata: {},
    }
  }

  // Extract the cleaned prompt based on intent
  let extractedPrompt: string
  const metadata: Record<string, string> = {}

  switch (best.intent) {
    case 'image':
      extractedPrompt = extractImagePrompt(message)
      metadata.originalMessage = message
      break
    case 'ui':
      extractedPrompt = extractUIPrompt(message)
      metadata.framework = 'react'
      metadata.styling = 'tailwind'
      if (hasImage) {
        metadata.hasImage = 'true'
        metadata.mode = 'replicate'
      }
      break
    case 'code':
      extractedPrompt = extractCodePrompt(message)
      // Detect language hints
      const langMatch = message.match(/\b(python|javascript|typescript|rust|go|java|c\+\+|ruby|php|swift|kotlin)\b/i)
      if (langMatch) {
        metadata.language = langMatch[1].toLowerCase()
      }
      if (hasImage) {
        metadata.hasImage = 'true'
      }
      break
    default:
      extractedPrompt = message
  }

  // Assign the ideal model based on intent and quality requirements
  let idealModel: string
  switch (best.intent) {
    case 'ui':
      idealModel = 'gemini-3.1-pro-preview' // Best for vision and frontend
      break
    case 'code':
      idealModel = 'qwen-3-coder'          // Best for specialized coding
      break
    case 'text':
    default:
      // Check for reasoning-heavy prompts
      if (/\b(solve|prove|analyze|think|reason|complex|math|logic)\b/i.test(message)) {
        idealModel = 'qwen-3.5-thinking'   // Best for deep thinking
      } else {
        idealModel = 'llama-3.3-70b'       // Best for fast general chat
      }
      break
  }

  return {
    intent: best.intent,
    confidence: best.score,
    extractedPrompt,
    idealModel,
    metadata,
  }
}
