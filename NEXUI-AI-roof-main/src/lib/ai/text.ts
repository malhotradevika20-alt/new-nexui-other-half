// ─── AI Text Service ───────────────────────────────────────────
// Handles LLM text responses via NVIDIA NIM, Google Gemini, or local simulation.
// Returns a ReadableStream of SSE data.
// Supports multimodal (text + image) via Gemini.

import { NVIDIA_MODEL_MAP, GROQ_MODEL_MAP } from '@/lib/ai-engine'

interface TextSettings {
  temperature?: number
  maxTokens?: number
  topP?: number
  systemPrompt?: string
}

interface TextRequest {
  message: string
  image?: string
  model: string
  settings?: TextSettings
  history?: { role: 'user' | 'assistant' | 'system'; content: string }[]
}

// ─── NVIDIA NIM Provider ───────────────────────────────────────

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

async function streamNvidia(req: TextRequest): Promise<Response | null> {
  const keys = getNvidiaKeys()
  if (keys.length === 0) return null

  const nvidiaModel = getNvidiaModelId(req.model)
  const chatMessages = [
    { role: 'system' as const, content: req.settings?.systemPrompt || 'You are NEXUI AI, a helpful, harmless, and honest AI assistant. You provide detailed, well-structured responses with code examples when appropriate.' },
    ...(req.history || []),
    { role: 'user' as const, content: req.message },
  ]

  for (const apiKey of keys) {
    try {
      const modelKey = getNvidiaKeyForModel(nvidiaModel) || apiKey
      
      const body: Record<string, unknown> = {
        model: nvidiaModel,
        messages: chatMessages,
        temperature: req.settings?.temperature ?? 0.7,
        max_tokens: req.settings?.maxTokens ?? 4096,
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
          'Authorization': `Bearer ${modelKey}`,
        },
        body: JSON.stringify(body),
      })

      if (!nvResponse.ok) {
        console.warn(`NVIDIA key failed (${nvResponse.status}) for model ${nvidiaModel}, trying next...`)
        continue
      }

      if (nvResponse.body) {
        return createSSEProxy(nvResponse.body, req.model, 'nvidia')
      }
    } catch (err: unknown) {
      const error = err as Error
      console.error('NVIDIA Fetch Error:', error.message)
      continue
    }
  }

  return null
}
// ─── Groq Provider ──────────────────────────────────────────────

async function streamGroq(req: TextRequest): Promise<Response | null> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return null

  const groqModel = GROQ_MODEL_MAP[req.model] || 'llama-3.3-70b-versatile'
  const chatMessages = [
    { role: 'system' as const, content: req.settings?.systemPrompt || 'You are NEXUI AI, a helpful, harmless, and honest AI assistant. You provide detailed, well-structured responses with code examples when appropriate.' },
    ...(req.history || []),
    { role: 'user' as const, content: req.message },
  ]

  try {
    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: groqModel,
        messages: chatMessages,
        temperature: req.settings?.temperature ?? 0.7,
        max_tokens: req.settings?.maxTokens ?? 4096,
        top_p: req.settings?.topP ?? 1,
        stream: true,
      }),
    })

    if (groqResponse.ok && groqResponse.body) {
      return createSSEProxy(groqResponse.body, req.model, 'groq')
    }
  } catch (err) {
    console.error('Groq Fetch Error:', err)
  }

  return null
}

// ─── Gemini Provider (with multimodal support) ─────────────────

function extractBase64Data(imageStr: string): { data: string; mimeType: string } {
  const match = imageStr.match(/^data:(image\/[^;]+);base64,(.+)$/)
  if (match) {
    return { mimeType: match[1], data: match[2] }
  }
  return { mimeType: 'image/png', data: imageStr }
}

function getGeminiModelId(model: string): string {
  if (model.startsWith('gemini-')) return model
  return 'gemini-1.5-flash'
}

async function streamGemini(req: TextRequest): Promise<Response | null> {
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY
  if (!apiKey) return null

  try {
    const geminiModel = getGeminiModelId(req.model)
    const userParts: Record<string, unknown>[] = []

    if (req.image) {
      const { data, mimeType } = extractBase64Data(req.image)
      userParts.push({ inlineData: { mimeType, data } })
    }

    userParts.push({ text: req.message })

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:streamGenerateContent?alt=sse&key=${apiKey}`,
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
            temperature: req.settings?.temperature ?? 0.7,
            maxOutputTokens: req.settings?.maxTokens ?? 4096,
            topP: req.settings?.topP ?? 1,
          },
          systemInstruction: req.settings?.systemPrompt ? { parts: [{ text: req.settings.systemPrompt }] } : undefined,
        }),
      }
    )

    if (geminiResponse.ok && geminiResponse.body) {
      return createSSEProxy(geminiResponse.body, req.model, 'gemini')
    }
  } catch (err) {
    console.error('Gemini Fetch Error:', err)
  }

  return null
}

// ─── SSE Proxy (converts upstream SSE to our internal format) ──

function createSSEProxy(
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
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: '\n</thinking>\n', done: false })}\n\n`))
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: '', done: true, model })}\n\n`))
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
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content, done: false })}\n\n`))
                }
              } catch {
                // skip malformed JSON
              }
            }
          }
        }
      } catch (err) {
        console.error(`${provider} Stream Error:`, err)
      } finally {
        if (!closed) {
          if (hasStartedThinking && !hasEndedThinking) {
             controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: '\n</thinking>\n', done: false })}\n\n`))
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: '', done: true, model })}\n\n`))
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

const SIMULATED_RESPONSES: Record<string, string[]> = {
  greeting: [
    "Hello! 👋 I'm NEXUI AI, your intelligent assistant. I can help you with:\n\n- **Code Generation** — Write, debug, and optimize code\n- **UI Design** — Create beautiful React + Tailwind components\n- **Image Generation** — Generate images from text prompts\n- **Analysis** — Break down complex problems\n\nWhat would you like to work on today?",
  ],
  code: [
    "Here's the implementation:\n\n```python\nimport asyncio\nfrom typing import List, Optional\nfrom dataclasses import dataclass, field\nfrom datetime import datetime\n\n\n@dataclass\nclass Task:\n    \"\"\"Represents an async task with metadata.\"\"\"\n    id: int\n    name: str\n    status: str = \"pending\"\n    created_at: datetime = field(default_factory=datetime.now)\n    result: Optional[str] = None\n\n\nclass TaskManager:\n    \"\"\"Manages concurrent task execution with rate limiting.\"\"\"\n    \n    def __init__(self, max_concurrent: int = 5):\n        self.semaphore = asyncio.Semaphore(max_concurrent)\n        self.tasks: List[Task] = []\n        self._task_counter = 0\n    \n    async def submit(self, name: str, coro) -> Task:\n        self._task_counter += 1\n        task = Task(id=self._task_counter, name=name)\n        self.tasks.append(task)\n        \n        async with self.semaphore:\n            task.status = \"running\"\n            try:\n                task.result = await coro\n                task.status = \"completed\"\n            except Exception as e:\n                task.status = f\"failed: {e}\"\n        \n        return task\n\n\nasync def main():\n    manager = TaskManager(max_concurrent=3)\n    \n    async def process_item(item: str) -> str:\n        await asyncio.sleep(0.5)\n        return f\"Processed: {item}\"\n    \n    tasks = [\n        manager.submit(f\"task_{i}\", process_item(f\"item_{i}\"))\n        for i in range(10)\n    ]\n    \n    results = await asyncio.gather(*tasks)\n    print(f\"Done: {len(results)} tasks\")\n\n\nif __name__ == \"__main__\":\n    asyncio.run(main())\n```\n\n### Key Features:\n- **Rate Limiting** — Uses `asyncio.Semaphore`\n- **Type Safety** — Full type annotations\n- **Error Handling** — Gracefully captures failures\n\nWould you like me to extend this?",
  ],
  default: [
    "That's a great question! Let me provide a thorough answer.\n\n## Key Points\n\n### Understanding the Core Concept\nThis topic has several important dimensions:\n\n1. **Foundation** — The underlying principles are well-established.\n\n2. **Current State** — Modern approaches have evolved:\n   - Improved efficiency and scalability\n   - Better error handling\n   - Enhanced integration capabilities\n\n3. **Best Practices**\n   > Always start with the simplest solution that works, then optimize.\n\n### Practical Recommendations\n\n| Approach | Pros | Cons | Best For |\n|----------|------|------|----------|\n| Method A | Fast | Limited | Prototyping |\n| Method B | Flexible | Complex | Production |\n| Method C | Full | Heavy | Enterprise |\n\nWould you like me to elaborate on any of these points?",
  ],
}

function detectSimulationIntent(message: string): string {
  const lower = message.toLowerCase()
  if (/^(hi|hello|hey|greetings|howdy|sup|what's up)/i.test(lower)) return 'greeting'
  if (/\b(code|function|class|implement|algorithm|program|script|api|debug|python|javascript|typescript|react)\b/i.test(lower)) return 'code'
  return 'default'
}

function simulateStream(req: TextRequest): Response {
  const intent = detectSimulationIntent(req.message)
  const templates = SIMULATED_RESPONSES[intent] || SIMULATED_RESPONSES.default
  const response = templates[Math.floor(Math.random() * templates.length)]

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const chars = [...response]
      const baseDelay = (req.settings?.temperature ?? 0.7) > 0.5 ? 8 : 5
      let inCodeBlock = false

      for (let i = 0; i < chars.length; i++) {
        const char = chars[i]

        if (char === '`' && chars[i + 1] === '`' && chars[i + 2] === '`') {
          inCodeBlock = !inCodeBlock
        }

        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: char, done: false })}\n\n`))

        let delay = baseDelay
        if (char === '\n') delay = 12
        else if ('.!?'.includes(char)) delay = 25
        else if (char === ',') delay = 15
        else if (inCodeBlock) delay = 2
        else delay = baseDelay + Math.random() * 5

        await new Promise(r => setTimeout(r, delay))
      }

      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: '', done: true, model: req.model })}\n\n`))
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

export async function generateTextStream(req: TextRequest): Promise<Response> {
  // 1. If an image is provided, we MUST use Gemini (multimodal)
  if (req.image) {
    const result = await streamGemini({ ...req, model: 'gemini-1.5-flash' })
    if (result) return result
  }

  // 2. Try the requested provider specifically
  const isGroq = GROQ_MODEL_MAP[req.model]
  const isNvidia = NVIDIA_MODEL_MAP[req.model]
  const isGemini = req.model.startsWith('gemini-')

  try {
    if (isGemini) {
      const res = await streamGemini(req)
      if (res) return res
    } else if (isGroq) {
      const res = await streamGroq(req)
      if (res) return res
    } else if (isNvidia) {
      const res = await streamNvidia(req)
      if (res) return res
    }
  } catch {
    console.warn(`[Auto-Fallback] Primary provider failed for ${req.model}, falling back...`)
  }

  // 3. Fallback Tier 1: High-Stability Gemini Flash
  try {
    const flashRes = await streamGemini({ ...req, model: 'gemini-1.5-flash' })
    if (flashRes) {
      console.log(`[Auto-Fallback] Using Gemini 1.5 Flash`)
      return flashRes
    }
  } catch {}

  // 4. Fallback Tier 2: High-Speed Groq Llama
  try {
    const groqRes = await streamGroq({ ...req, model: 'llama-3.3-70b' })
    if (groqRes) {
      console.log(`[Auto-Fallback] Using Groq Llama 3.3`)
      return groqRes
    }
  } catch {}

  // 5. Fallback Tier 3: NVIDIA NIM
  try {
    const nvidiaRes = await streamNvidia(req)
    if (nvidiaRes) {
      console.log(`[Auto-Fallback] Using NVIDIA NIM`)
      return nvidiaRes
    }
  } catch {}

  // 6. Last Resort: Local Simulation
  console.log(`[Auto-Fallback] All providers failed, using local simulation.`)
  return simulateStream(req)
}
