// ─── AI Code / UI Generation Service ───────────────────────────
// Handles code generation and UI component generation.
// Uses the LLM providers with specialized system prompts to produce
// high-quality code and React+Tailwind UI components.
// Supports multimodal input (image + text) for UI replication.

import { NVIDIA_MODEL_MAP, GROQ_MODEL_MAP } from '@/lib/ai-engine'

interface CodeRequest {
  message: string
  image?: string   // base64 image data for UI replication from screenshots
  model: string
  settings?: {
    temperature?: number
    maxTokens?: number
    topP?: number
    systemPrompt?: string
  }
  history?: { role: 'user' | 'assistant' | 'system'; content: string }[]
  type: 'code' | 'ui'
  metadata?: Record<string, string>
}

// ─── System Prompts ────────────────────────────────────────────

const CODE_SYSTEM_PROMPT = `You are NEXUI AI, an expert full-stack software engineer. Follow these rules strictly:

1. **Always provide complete, working code** — never use placeholders.
2. **Multi-File Output:** You MUST split your code into logical separate files. Each file gets its own code block.
3. **File Labeling (MANDATORY):** Every code block MUST have a filename in the header. Use the format:
   \`\`\`language:filename.ext
   Example labels: \`\`\`html:index.html  \`\`\`css:styles.css  \`\`\`javascript:main.js  \`\`\`typescript:app.ts  \`\`\`python:server.py
4. **Best Practices:** Use modern standards, TypeScript when applicable, and clean architecture.
5. **Structure:** Brief explanation -> Labeled code blocks -> Key Features -> Next steps.

EXAMPLE OUTPUT FORMAT:
\`\`\`html:index.html
<!DOCTYPE html>...
\`\`\`

\`\`\`css:styles.css
body { ... }
\`\`\`

\`\`\`javascript:main.js
document.addEventListener(...)
\`\`\``

const UI_SYSTEM_PROMPT = `You are NEXUI AI, a world-class UI/UX designer and Lead Frontend Engineer. Follow these rules strictly:

1. **Stack:** Use Tailwind CSS (via CDN), Google Fonts, and Font Awesome icons.
2. **Multi-File Output (MANDATORY):** Split your output into separate labeled files:
   - \`\`\`html:index.html — The main HTML page
   - \`\`\`css:styles.css — Custom CSS animations, variables, overrides
   - \`\`\`javascript:main.js — Interactive logic, event handlers, dynamic behavior
3. **Premium Design:** Dark mode, glassmorphism, smooth animations, responsive layout.
4. **Complete & Standalone:** The HTML file must work on its own when opened in a browser.
5. **No Placeholders:** Use realistic content, images (via Unsplash URLs), and professional copy.

EXAMPLE OUTPUT FORMAT:
\`\`\`html:index.html
<!DOCTYPE html>...
\`\`\`

\`\`\`css:styles.css
:root { --primary: #7c3aed; }
\`\`\`

\`\`\`javascript:main.js
// Navigation toggle, scroll effects, etc.
\`\`\`

Output: Design rationale -> Labeled code blocks -> Tech Stack -> Iteration offer.`

const UI_IMAGE_SYSTEM_PROMPT = `You are NEXUI AI, an expert UI/UX designer and frontend developer specializing in replicating UI designs from images.

The user has provided a screenshot/image of a UI. Your job is to recreate it as closely as possible.

Follow these rules strictly:

1. **Analyze the image carefully** — identify all UI components, colors, typography, spacing, and layout
2. **Generate a complete, standalone HTML page** — with <!DOCTYPE html>, embedded CSS in <style>, and JS in <script>
3. **Match the design as closely as possible** — colors, fonts, spacing, layout, icons
4. **Use modern CSS** — flexbox, grid, CSS variables, gradients, shadows
5. **Include Google Fonts** that best match the typography in the image
6. **Make it responsive** with media queries
7. **Make interactive elements work** — buttons, inputs, hover states
8. **Use CDN-hosted icon libraries** (Font Awesome or Material Icons) for any icons
9. **The output must be a single complete HTML file**

Output format:
- Description of the UI components identified in the image
- The full HTML code in a single \`\`\`html code block
- A "Matched Elements" section listing what was replicated
- Note any elements that couldn't be exactly matched and suggest alternatives`

// ─── Provider Integration ──────────────────────────────────────

function getNvidiaKeyForModel(nvidiaModel: string): string | undefined {
  if (nvidiaModel.includes('qwen3.5-122b')) return process.env.NVIDIA_API_KEY_QWEN_122B
  if (nvidiaModel.includes('qwen3.5')) return process.env.NVIDIA_API_KEY_QWEN_35
  if (nvidiaModel.includes('qwen3-coder')) return process.env.NVIDIA_API_KEY_QWEN_3_CODER
  if (nvidiaModel.includes('mistral-small')) return process.env.NVIDIA_API_KEY_MISTRAL_SMALL
  if (nvidiaModel.includes('deepseek')) return process.env.NVIDIA_API_KEY_DEEPSEEK_V4
  if (nvidiaModel.includes('glm4.7')) return process.env.NVIDIA_API_KEY_GLM_47
  if (nvidiaModel.includes('glm-5.1')) return process.env.NVIDIA_API_KEY_GLM_51
  if (nvidiaModel.includes('minimax')) return process.env.NVIDIA_API_KEY_MINIMAX
  if (nvidiaModel.includes('llama-3.1-405b')) return process.env.NVIDIA_API_KEY_LLAMA
  if (nvidiaModel.includes('nemotron-3-super')) return process.env.NVIDIA_API_KEY_NEMOTRON
  if (nvidiaModel.includes('magistral-small')) return process.env.NVIDIA_API_KEY_MAGISTRAL
  return process.env.NVIDIA_API_KEY
}

function getNvidiaKeys(): string[] {
  return [
    process.env.NVIDIA_API_KEY,
    process.env.NVIDIA_API_KEY_2,
    process.env.NVIDIA_API_KEY_3,
    process.env.NVIDIA_API_KEY_4,
    process.env.NVIDIA_API_KEY_LLAMA,
    process.env.NVIDIA_API_KEY_QWEN_122B,
    process.env.NVIDIA_API_KEY_GLM_51,
    process.env.NVIDIA_API_KEY_MINIMAX,
    process.env.NVIDIA_API_KEY_NEMOTRON,
    process.env.NVIDIA_API_KEY_MAGISTRAL,
  ].filter((k): k is string => !!k && k.startsWith('nvapi-'))
}

function getNvidiaModelId(model: string): string {
  return NVIDIA_MODEL_MAP[model] || 'z-ai/glm-5.1'
}

function extractBase64Data(imageStr: string): { data: string; mimeType: string } {
  const match = imageStr.match(/^data:(image\/[^;]+);base64,(.+)$/)
  if (match) {
    return { mimeType: match[1], data: match[2] }
  }
  return { mimeType: 'image/png', data: imageStr }
}

// ─── Gemini Provider (Multimodal) ──────────────────────────────

async function streamGemini(req: CodeRequest, systemPrompt: string, enhancedMessage: string): Promise<Response | null> {
  const geminiKey = process.env.GOOGLE_GEMINI_API_KEY
  if (!geminiKey) return null

  try {
    const geminiModel = req.model.startsWith('gemini-') ? req.model : 'gemini-1.5-flash'

    const userParts: Record<string, unknown>[] = []
    if (req.image) {
      const { data, mimeType } = extractBase64Data(req.image)
      userParts.push({ inlineData: { mimeType, data } })
    }
    userParts.push({ text: enhancedMessage })

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:streamGenerateContent?alt=sse&key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            ...(req.history || []).map(m => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }]
            })),
            { role: 'user', parts: userParts }
          ],
          generationConfig: {
            temperature: req.settings?.temperature ?? 0.5,
            maxOutputTokens: req.settings?.maxTokens ?? 8192,
            topP: req.settings?.topP ?? 1,
          },
          systemInstruction: { parts: [{ text: systemPrompt }] },
        }),
      }
    )

    if (geminiResponse.ok && geminiResponse.body) {
      return createCodeSSEProxy(geminiResponse.body, req.model, 'gemini')
    }
  } catch (err) {
    console.error('Gemini Code Error:', err)
  }
  return null
}

// ─── Groq Provider (Fast Code) ─────────────────────────────────

async function streamGroq(req: CodeRequest, systemPrompt: string, enhancedMessage: string): Promise<Response | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...(req.history || []),
    { role: 'user' as const, content: enhancedMessage },
  ]

  try {
    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL_MAP[req.model] || 'llama-3.3-70b-versatile',
        messages,
        temperature: req.settings?.temperature ?? 0.5,
        max_tokens: req.settings?.maxTokens ?? 8192,
        top_p: req.settings?.topP ?? 1,
        stream: true,
      }),
    })

    if (groqResponse.ok && groqResponse.body) {
      return createCodeSSEProxy(groqResponse.body, req.model, 'groq')
    }
  } catch (err: unknown) {
    const error = err as Error
    console.error('Groq Fetch Error:', error.message)
  }
  return null
}

// ─── NVIDIA NIM Provider ───────────────────────────────────────

async function streamNvidia(req: CodeRequest, systemPrompt: string, enhancedMessage: string): Promise<Response | null> {
  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...(req.history || []),
    { role: 'user' as const, content: enhancedMessage },
  ]

  const keys = getNvidiaKeys()
  const nvidiaModel = getNvidiaModelId(req.model)
  const modelKey = getNvidiaKeyForModel(nvidiaModel)

  for (const apiKey of keys) {
    try {
      const body: Record<string, unknown> = {
        model: nvidiaModel,
        messages,
        temperature: req.settings?.temperature ?? 0.5,
        max_tokens: req.settings?.maxTokens ?? 8192,
        top_p: req.settings?.topP ?? 1,
        stream: true,
      }

      // Add thinking/reasoning parameters based on model snippets
      if (nvidiaModel.includes('qwen3.5')) {
        body.chat_template_kwargs = { enable_thinking: true }
      } else if (nvidiaModel.includes('mistral-small')) {
        body.reasoning_effort = "high"
      } else if (nvidiaModel.includes('deepseek')) {
        body.chat_template_kwargs = { thinking: true, reasoning_effort: "high" }
      } else if (nvidiaModel.includes('glm4.7') || nvidiaModel.includes('glm-5.1')) {
        body.chat_template_kwargs = { enable_thinking: true, clear_thinking: false }
      } else if (nvidiaModel.includes('nemotron-3-super')) {
        body.chat_template_kwargs = { enable_thinking: true }
        body.reasoning_budget = 16384
      } else if (nvidiaModel.includes('magistral-small')) {
        body.max_tokens = 40960
      }

      const nvResponse = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${modelKey || apiKey}`,
        },
        body: JSON.stringify(body),
      })

      if (!nvResponse.ok) continue
      if (nvResponse.body) {
        return createCodeSSEProxy(nvResponse.body, req.model, 'nvidia')
      }
    } catch (err: unknown) {
      const error = err as Error
      console.error('NVIDIA Fetch Error:', error.message)
      continue
    }
  }
  return null
}

// ─── SSE Proxy for Code/UI Streams ─────────────────────────────

function createCodeSSEProxy(
  upstream: ReadableStream<Uint8Array>,
  model: string,
  provider: 'nvidia' | 'gemini' | 'groq'
): Response {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const reader = upstream.getReader()

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false
      let hasStartedThinking = false
      let hasEndedThinking = false

      try {
        let buffer = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed) continue
            if (trimmed.includes('[DONE]')) {
              if (hasStartedThinking && !hasEndedThinking) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: '\n</thinking>\n', done: false })}\n\n`))
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: '', done: true, model })}\n\n`))
              controller.close()
              closed = true
              return
            }
            if (trimmed.startsWith('data: ')) {
              try {
                const json = JSON.parse(trimmed.slice(6))
                let content = ''
                if (provider === 'nvidia' || provider === 'groq') {
                  const delta = json.choices?.[0]?.delta
                  const reasoning = delta?.reasoning || delta?.reasoning_content
                  const mainContent = delta?.content || ''

                  if (reasoning) {
                    if (!hasStartedThinking) {
                      content = `<thinking>\n${reasoning}`
                      hasStartedThinking = true
                    } else {
                      content = reasoning
                    }
                  } else {
                    if (hasStartedThinking && !hasEndedThinking) {
                      content = `\n</thinking>\n${mainContent}`
                      hasEndedThinking = true
                    } else {
                      content = mainContent
                    }
                  }
                } else if (provider === 'gemini') {
                  content = json.candidates?.[0]?.content?.parts?.[0]?.text || ''
                }
                if (content) {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content, done: false })}\n\n`))
                }
              } catch {
                // skip
              }
            }
          }
        }
      } catch (err) {
        console.error(`Code ${provider} Stream Error:`, err)
      } finally {
        if (!closed) {
          if (hasStartedThinking && !hasEndedThinking) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: '\n</thinking>\n', done: false })}\n\n`))
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: '', done: true, model })}\n\n`))
          controller.close()
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}

// ─── Simulation Fallback ───────────────────────────────────────

function simulateCodeStream(req: CodeRequest): Response {
  const isUI = req.type === 'ui'
  const encoder = new TextEncoder()

  const response = isUI
    ? `Here's your complete HTML page:\n\n\`\`\`html\n<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Modern Dashboard</title>\n  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">\n  <style>\n    * { margin: 0; padding: 0; box-sizing: border-box; }\n    body {\n      font-family: 'Inter', sans-serif;\n      background: #0a0a0a;\n      color: #e5e5e5;\n      min-height: 100vh;\n    }\n    .container { max-width: 1200px; margin: 0 auto; padding: 2rem; }\n    .header {\n      display: flex; justify-content: space-between; align-items: center;\n      padding: 1.5rem 2rem;\n      background: rgba(255,255,255,0.03);\n      border: 1px solid rgba(255,255,255,0.06);\n      border-radius: 16px;\n      backdrop-filter: blur(20px);\n      margin-bottom: 2rem;\n    }\n    .logo { font-size: 1.5rem; font-weight: 700; background: linear-gradient(135deg, #a855f7, #06b6d4); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }\n    .nav { display: flex; gap: 2rem; }\n    .nav a { color: #737373; text-decoration: none; font-size: 0.875rem; transition: color 0.2s; }\n    .nav a:hover { color: #fff; }\n    .btn-primary {\n      padding: 0.625rem 1.5rem; border-radius: 12px; border: none;\n      background: linear-gradient(135deg, #7c3aed, #06b6d4);\n      color: #fff; font-weight: 500; cursor: pointer;\n      transition: all 0.3s; font-size: 0.875rem;\n    }\n    .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 25px rgba(124,58,237,0.3); }\n    .hero {\n      text-align: center; padding: 4rem 2rem;\n      background: rgba(255,255,255,0.02);\n      border: 1px solid rgba(255,255,255,0.06);\n      border-radius: 24px;\n      margin-bottom: 2rem;\n    }\n    .hero h1 { font-size: 3rem; font-weight: 700; margin-bottom: 1rem; line-height: 1.2; }\n    .hero h1 span { background: linear-gradient(135deg, #a855f7, #06b6d4); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }\n    .hero p { color: #737373; font-size: 1.125rem; max-width: 600px; margin: 0 auto 2rem; }\n    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; }\n    .card {\n      padding: 2rem; border-radius: 16px;\n      background: rgba(255,255,255,0.02);\n      border: 1px solid rgba(255,255,255,0.06);\n      transition: all 0.3s;\n    }\n    .card:hover { background: rgba(255,255,255,0.04); border-color: rgba(168,85,247,0.2); transform: translateY(-2px); }\n    .card-icon {\n      width: 48px; height: 48px; border-radius: 12px;\n      background: linear-gradient(135deg, rgba(124,58,237,0.15), rgba(6,182,212,0.15));\n      display: flex; align-items: center; justify-content: center;\n      font-size: 1.5rem; margin-bottom: 1rem;\n    }\n    .card h3 { font-size: 1.125rem; font-weight: 600; margin-bottom: 0.5rem; }\n    .card p { color: #737373; font-size: 0.875rem; line-height: 1.6; }\n    @media (max-width: 768px) {\n      .nav { display: none; }\n      .hero h1 { font-size: 2rem; }\n      .cards { grid-template-columns: 1fr; }\n    }\n  </style>\n</head>\n<body>\n  <div class="container">\n    <header class="header">\n      <div class="logo">NexUI</div>\n      <nav class="nav">\n        <a href="#">Features</a>\n        <a href="#">Pricing</a>\n        <a href="#">Docs</a>\n        <a href="#">Blog</a>\n      </nav>\n      <button class="btn-primary">Get Started</button>\n    </header>\n    <section class="hero">\n      <h1>Build faster with <span>AI-powered</span> tools</h1>\n      <p>The next-generation platform for developers who want to ship products 10x faster without sacrificing quality.</p>\n      <button class="btn-primary" style="padding: 0.875rem 2rem; font-size: 1rem;">Start Building →</button>\n    </section>\n    <div class="cards">\n      <div class="card">\n        <div class="card-icon">⚡</div>\n        <h3>Lightning Fast</h3>\n        <p>Optimized for speed with edge computing and smart caching for sub-100ms responses globally.</p>\n      </div>\n      <div class="card">\n        <div class="card-icon">🛡️</div>\n        <h3>Enterprise Secure</h3>\n        <p>SOC2 compliant with end-to-end encryption, RBAC, and comprehensive audit logging.</p>\n      </div>\n      <div class="card">\n        <div class="card-icon">🌍</div>\n        <h3>Global Scale</h3>\n        <p>Deploy to 300+ edge locations worldwide with automatic failover and load balancing.</p>\n      </div>\n    </div>\n  </div>\n</body>\n</html>\n\`\`\`\n\n### Features:\n- 🎨 **Premium dark theme** with glassmorphism effects\n- 📱 **Fully responsive** design with mobile support\n- ✨ **Smooth animations** and hover transitions\n- 🎯 **Production-ready** standalone HTML page\n- 🔥 **Gradient accents** with purple-to-cyan palette\n\nWant me to add more sections or customize the design?`
    : `Here's the implementation:\n\n\`\`\`typescript\nimport express from 'express'\nimport { z } from 'zod'\nimport cors from 'cors'\n\n// Validation schemas\nconst UserSchema = z.object({\n  name: z.string().min(2).max(100),\n  email: z.string().email(),\n  role: z.enum(['admin', 'user', 'moderator']).default('user'),\n})\n\nconst UpdateUserSchema = UserSchema.partial()\n\ntype User = z.infer<typeof UserSchema> & { id: string; createdAt: Date }\n\n// In-memory store (replace with database)\nconst users = new Map<string, User>()\n\nconst app = express()\napp.use(cors())\napp.use(express.json())\n\n// Middleware: Request logging\napp.use((req, res, next) => {\n  console.log(\`[\${new Date().toISOString()}] \${req.method} \${req.path}\`)\n  next()\n})\n\n// GET /api/users — List all users\napp.get('/api/users', (req, res) => {\n  const page = parseInt(req.query.page as string) || 1\n  const limit = parseInt(req.query.limit as string) || 10\n  const allUsers = Array.from(users.values())\n  const start = (page - 1) * limit\n  \n  res.json({\n    data: allUsers.slice(start, start + limit),\n    total: allUsers.length,\n    page,\n    totalPages: Math.ceil(allUsers.length / limit),\n  })\n})\n\n// POST /api/users — Create a user\napp.post('/api/users', (req, res) => {\n  const result = UserSchema.safeParse(req.body)\n  if (!result.success) {\n    return res.status(400).json({ errors: result.error.flatten() })\n  }\n  \n  const id = crypto.randomUUID()\n  const user: User = { ...result.data, id, createdAt: new Date() }\n  users.set(id, user)\n  res.status(201).json(user)\n})\n\n// GET /api/users/:id — Get a user\napp.get('/api/users/:id', (req, res) => {\n  const user = users.get(req.params.id)\n  if (!user) return res.status(404).json({ error: 'User not found' })\n  res.json(user)\n})\n\n// PATCH /api/users/:id — Update a user\napp.patch('/api/users/:id', (req, res) => {\n  const user = users.get(req.params.id)\n  if (!user) return res.status(404).json({ error: 'User not found' })\n  \n  const result = UpdateUserSchema.safeParse(req.body)\n  if (!result.success) {\n    return res.status(400).json({ errors: result.error.flatten() })\n  }\n  \n  const updated = { ...user, ...result.data }\n  users.set(req.params.id, updated)\n  res.json(updated)\n})\n\n// DELETE /api/users/:id — Delete a user\napp.delete('/api/users/:id', (req, res) => {\n  if (!users.has(req.params.id)) {\n    return res.status(404).json({ error: 'User not found' })\n  }\n  users.delete(req.params.id)\n  res.status(204).send()\n})\n\napp.listen(3001, () => {\n  console.log('🚀 API server running on http://localhost:3001')\n})\n\`\`\`\n\n### Key Features:\n- ✅ **Zod validation** for type-safe request parsing\n- 📄 **Pagination** with page/limit query params\n- 🔒 **CORS enabled** for cross-origin access\n- 📝 **Request logging** middleware\n- 🗑️ **Full CRUD** — Create, Read, Update, Delete\n\nWant me to add authentication, database integration, or tests?`

  const stream = new ReadableStream({
    async start(controller) {
      const chars = [...response]
      for (let i = 0; i < chars.length; i++) {
        const char = chars[i]
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: char, done: false })}\n\n`))

        let delay = 3
        if (char === '\n') delay = 8
        else if ('.!?'.includes(char)) delay = 15
        else if (char === ',') delay = 10

        await new Promise(r => setTimeout(r, delay))
      }

      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: '', done: true, model: req.model })}\n\n`))
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}

// ─── Public API (with Auto-Fallback) ──────────────────────────

export async function generateStandardCodeStream(req: CodeRequest): Promise<Response> {
  let systemPrompt: string
  if (req.type === 'ui' && req.image) {
    systemPrompt = UI_IMAGE_SYSTEM_PROMPT
  } else if (req.type === 'ui') {
    systemPrompt = UI_SYSTEM_PROMPT
  } else {
    systemPrompt = CODE_SYSTEM_PROMPT
  }

  let enhancedMessage = req.message
  if (req.type === 'ui' && !req.image) {
    enhancedMessage = `${req.message}

CRITICAL REQUIREMENTS — Follow ALL of these:
- Generate a COMPLETE standalone HTML page (<!DOCTYPE html> to </html>)
- Include Tailwind CSS via CDN: <script src="https://cdn.tailwindcss.com"></script>
- Include Google Fonts (Inter or Outfit) via <link>
- Include Font Awesome via CDN for icons
- Use a DARK MODE color scheme (slate-950/900 backgrounds, white/gray text)
- Apply glassmorphism: backdrop-blur, semi-transparent backgrounds, subtle borders
- Add smooth hover animations and transitions on all interactive elements
- Use CSS Grid and Flexbox for responsive layouts
- Make it fully responsive with Tailwind responsive prefixes (md:, lg:)
- Include realistic, high-quality content — NO placeholder text like "Lorem ipsum"
- Make it interactive: working navigation, hover states, click feedback
- The design must look PREMIUM and MODERN — like a real production website
- All CSS and JS must be embedded in the single HTML file`
  } else if (req.type === 'ui' && req.image) {
    enhancedMessage = `${req.message || 'Replicate this UI design as closely as possible.'}

CRITICAL REQUIREMENTS:
- Generate a complete standalone HTML page matching the provided screenshot
- Use Tailwind CSS via CDN for styling
- Match colors, fonts, spacing, and layout as precisely as possible
- Include all interactive elements visible in the image
- Use Google Fonts and Font Awesome icons via CDN
- Make it responsive and interactive`
  }

  // 1. CRITICAL: If an image is present, WE MUST USE GEMINI (The Vision Engine).
  // Other models like Qwen/Mistral cannot "see" images yet.
  if (req.image) {
    try {
      const visionRes = await streamGemini({ ...req, model: 'gemini-1.5-pro-preview' }, systemPrompt, enhancedMessage)
      if (visionRes) return visionRes
    } catch (e) {
      console.warn("[Vision-Fallback] Gemini failed, attempting next tier...")
    }
  }

  // 2. Try requested provider specifically (for text-only tasks)
  const isGroq = GROQ_MODEL_MAP[req.model]
  const isGemini = req.model.startsWith('gemini-')
  const isNvidia = NVIDIA_MODEL_MAP[req.model]

  try {
    if (isGemini) {
      const res = await streamGemini(req, systemPrompt, enhancedMessage)
      if (res) return res
    } else if (isGroq) {
      const res = await streamGroq(req, systemPrompt, enhancedMessage)
      if (res) return res
    } else if (isNvidia) {
      const res = await streamNvidia(req, systemPrompt, enhancedMessage)
      if (res) return res
    }
  } catch {
    console.warn(`[Auto-Fallback] Code provider failed for ${req.model}, falling back...`)
  }

  // 2. Fallback Tier 1: Gemini 1.5 Flash (Most Stable)
  try {
    const flashRes = await streamGemini({ ...req, model: 'gemini-1.5-flash' }, systemPrompt, enhancedMessage)
    if (flashRes) return flashRes
  } catch { }

  // 3. Fallback Tier 2: Groq Llama 3.3 (Fastest)
  try {
    const groqRes = await streamGroq({ ...req, model: 'llama-3.3-70b' }, systemPrompt, enhancedMessage)
    if (groqRes) return groqRes
  } catch { }

  // 4. Fallback Tier 3: Simulation (Zero-Failure)
  return simulateCodeStream(req)
}

// ─── Multi-Agent Orchestrator ──────────────────────────────────

async function streamMultiAgentUI(req: CodeRequest): Promise<Response> {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const sendCode = (text: string) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'code', content: text, done: false })}\n\n`))
      }

      try {
        // Start a text block so the status logs don't clash with the generated HTML preview
        sendCode('```text:orchestrator_status.log\n')
        sendCode('🤖 Orchestrator Initiated: Analyzing UI Request...\n')

        // ─── AGENT 1: Content & Planning ───
        sendCode('📝 Content Agent: Using Magistral Small to craft professional copy...\n')

        let uiPlan = null
        const magistralKey = process.env.NVIDIA_API_KEY_MAGISTRAL
        if (magistralKey) {
          const planPrompt = `You are an expert UX Copywriter and Designer. The user wants to build: "${req.message}".
Respond ONLY with a valid JSON object containing:
{
  "copywriting": "A detailed 2-3 sentence description of the content and structure.",
  "color_palette": "Describe the exact modern color palette to use (e.g., 'slate-950 background with purple-500 gradients')",
  "image_prompts": [
    "Detailed prompt for Hero image", 
    "Detailed prompt for Product 1", 
    "Detailed prompt for Product 2", 
    "Detailed prompt for Feature 1", 
    "Detailed prompt for Feature 2", 
    "Detailed prompt for Gallery image 1",
    "Detailed prompt for Gallery image 2",
    "Detailed prompt for Background/Secondary image"
  ]
}
Please provide at least 6-8 distinct image prompts to ensure a full, rich UI.`

          try {
            const planRes = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${magistralKey}`
              },
              body: JSON.stringify({
                model: 'mistralai/magistral-small-2506',
                messages: [{ role: 'user', content: planPrompt }],
                temperature: 0.7,
                response_format: { type: "json_object" }
              })
            })
            if (planRes.ok) {
              const planData = await planRes.json()
              uiPlan = JSON.parse(planData.choices[0].message.content)
            }
          } catch (e) {
            console.error("Content Agent Error:", e)
          }
        }

        // ─── AGENT 2: Asset Generation ───
        const imageUrls: string[] = []
        if (uiPlan?.image_prompts?.length) {
          sendCode(`🎨 Asset Agent: Generating ${uiPlan.image_prompts.length} high-quality custom assets...\n`)
          let count = 1
          for (const prompt of uiPlan.image_prompts) {
            sendCode(`   ↳ Creating asset ${count}/${uiPlan.image_prompts.length}...\n`)
            const encodedPrompt = encodeURIComponent(prompt + " photorealistic, highly detailed, modern UI asset, professional, high quality")
            imageUrls.push(`https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=768&nologo=true`)
            count++
            // Add a very small delay for UX so the user can see the progress pings
            await new Promise(r => setTimeout(r, 400))
          }
        }

        // ─── AGENT 3: UI / Code Generation ───
        sendCode('💻 Code Agent: Combining assets and compiling responsive UI...\n')
        // Close the status block so the LLM can generate its own labeled code blocks
        sendCode('```\n\n')

        let enhancedMessage = `${req.message}

CRITICAL REQUIREMENTS — Follow ALL of these strictly:
1. **Multi-File Architecture (MANDATORY):** You MUST split your code into EXACTLY these separate labeled blocks:
   - \`\`\`html:index.html — The main entry point. Use React via CDN (<script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>).
   - \`\`\`css:styles.css — All custom CSS, glassmorphism effects, and premium animations.
   - \`\`\`javascript:main.js — The React component logic and interactivity.
   - \`\`\`javascript:server.js — (Optional) Node.js/Express backend logic if requested.
2. **Tech Stack:** Use Tailwind CSS (CDN), Lucide Icons, and Framer Motion-style CSS transitions.
3. **Elegance & UX:** Design must be "World-Class" — use smooth scrolling, hover transforms, semi-transparent overlays, and refined typography.
4. **No Build Files:** NEVER generate package.json or config files. Use the CDN approach for the Live Preview to work.
5. **Node.js:** If you provide server.js, keep it concise and production-ready.`

        if (uiPlan) {
          enhancedMessage += `\n\nDESIGN GUIDELINES (Use these strictly):\n- Content/Structure: ${uiPlan.copywriting}\n- Color Palette: ${uiPlan.color_palette}`
        }
        if (imageUrls.length > 0) {
          enhancedMessage += `\n\nREQUIRED IMAGE ASSETS:
You MUST distribute these EXACT URLs across your design (Hero, Products, Gallery, etc.). Do NOT use placeholders:
${imageUrls.map((url, i) => `- Image ${i + 1}: ${url}`).join('\n')}

Use the first image for the Hero section, and the others for your product cards and gallery. Ensure every image slot in your design is filled with one of these real URLs.`
        }

        // Call the standard stream with the enhanced master prompt
        const llmReq = { ...req, message: enhancedMessage }
        const res = await generateStandardCodeStream(llmReq)

        if (res && res.body) {
          const reader = res.body.getReader()
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            // Pass through the SSE chunks natively
            controller.enqueue(value)
          }
        } else {
          sendCode("```text\nError: Code Agent failed to generate response.\n```\n")
        }

        controller.close()
      } catch (err) {
        console.error("Multi-Agent Orchestrator Error:", err)
        controller.close()
      }
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}

export async function generateCodeStream(req: CodeRequest): Promise<Response> {
  // If it's a pure UI generation request (no image upload), use the Multi-Agent Orchestrator
  if (req.type === 'ui' && !req.image) {
    return streamMultiAgentUI(req)
  }

  // Otherwise (Code Gen, or Image-to-UI replication), use standard direct streaming
  return generateStandardCodeStream(req)
}
