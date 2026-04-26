// NEXUI AI Engine — Model definitions, types, and client-side fallback streaming

export interface AIModel {
  id: string
  name: string
  description: string
  icon: string
  maxTokens: number
  speed: 'fast' | 'medium' | 'slow'
}

export const AI_MODELS: AIModel[] = [
  { id: 'magistral-small', name: 'Magistral Small', description: 'Advanced NVIDIA/Mistral reasoning model', icon: '🧠', maxTokens: 40960, speed: 'medium' },
  { id: 'nemotron-3-super', name: 'Nemotron-3 Super', description: 'Advanced NVIDIA reasoning model (120B)', icon: '🌀', maxTokens: 16384, speed: 'medium' },
  { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro', description: 'Google\'s most intelligent multimodal model', icon: '💎', maxTokens: 2000000, speed: 'medium' },
  { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash', description: 'Next-gen lightning fast multimodal vision', icon: '⚡', maxTokens: 1000000, speed: 'fast' },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', description: 'Reliable and fast multimodal model', icon: '✨', maxTokens: 1000000, speed: 'fast' },
  { id: 'qwen-3.5-thinking', name: 'Qwen 3.5 Thinking', description: 'Large scale reasoning with thinking capability', icon: '🧠', maxTokens: 16384, speed: 'medium' },
  { id: 'qwen-3-coder', name: 'Qwen 3 Coder', description: 'Ultimate coding specialized model (480B)', icon: '💻', maxTokens: 128000, speed: 'medium' },
  { id: 'mistral-small-reasoning', name: 'Mistral Small Reasoning', description: 'High-reasoning effort smaller model', icon: '🌀', maxTokens: 16384, speed: 'fast' },
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash', description: 'Lightning fast reasoning flash model', icon: '⚡', maxTokens: 16384, speed: 'fast' },
  { id: 'glm-4.7', name: 'GLM 4.7 Thinking', description: 'Advanced GLM with thinking mode', icon: '🔬', maxTokens: 16384, speed: 'medium' },
  { id: 'llama-3.3-70b', name: 'Llama 3.3 70B', description: 'Ultra-fast flagship model by Meta via Groq', icon: '🚀', maxTokens: 8192, speed: 'fast' },
  { id: 'llama-3.1-405b', name: 'Llama 3.1 405B', description: 'Massive open weights model by Meta via NVIDIA', icon: '🦙', maxTokens: 8192, speed: 'medium' },
  { id: 'minimax-m2.7', name: 'MiniMax m2.7', description: 'Advanced model by MiniMax', icon: '⚡', maxTokens: 8192, speed: 'fast' },
  { id: 'qwen-3.5-122b', name: 'Qwen 3.5 122B', description: 'Powerful reasoning model from Qwen', icon: '🧠', maxTokens: 16384, speed: 'medium' },
  { id: 'glm-5.1', name: 'GLM 5.1 Thinking', description: 'Next-gen GLM with thinking mode', icon: '🔬', maxTokens: 16384, speed: 'medium' },
]

export type ChatMode = 'chat' | 'ui-gen' | 'code-gen' | 'analyze'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  type?: 'text' | 'code' | 'image'
  model?: string
  isStreaming?: boolean
  attachments?: { name: string; type: string; size: string }[]
}

export interface ChatSession {
  id: string
  title: string
  messages: ChatMessage[]
  model: string
  createdAt: Date
  updatedAt: Date
  pinned?: boolean
  folder?: string
}

export interface AISettings {
  temperature: number
  maxTokens: number
  topP: number
  frequencyPenalty: number
  presencePenalty: number
  systemPrompt: string
  streamResponse: boolean
  theme: 'dark' | 'light'
  notifications: boolean
}

export const DEFAULT_SETTINGS: AISettings = {
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1,
  frequencyPenalty: 0,
  presencePenalty: 0,
  systemPrompt: 'You are NEXUI AI, a helpful, harmless, and honest AI assistant. You provide detailed, well-structured responses with code examples when appropriate.',
  streamResponse: true,
  theme: 'dark',
  notifications: true,
}

// Mode-specific system prompt prefixes
export const MODE_PROMPTS: Record<ChatMode, string> = {
  'chat': '',
  'ui-gen': 'You are in UI Generation mode. Generate complete, standalone HTML pages with embedded CSS and JavaScript. Use modern design patterns, dark themes, glassmorphism, gradients, and responsive layouts. Always output full working HTML code.\n\n',
  'code-gen': 'You are in Code Generation mode. Generate complete, production-ready code. Use modern best practices, proper error handling, and include comments. Always provide full working code, never use placeholders.\n\n',
  'analyze': 'You are in Analyze mode. Review the provided code for bugs, performance issues, security vulnerabilities, and logic flaws. Provide a detailed report and suggested fixes.\n\n',
}

// NVIDIA NIM model mapping
export const NVIDIA_MODEL_MAP: Record<string, string> = {
  'qwen-3.5-thinking': 'qwen/qwen3.5-397b-a17b',
  'qwen-3-coder': 'qwen/qwen3-coder-480b-a35b-instruct',
  'mistral-small-reasoning': 'mistralai/mistral-small-4-119b-2603',
  'deepseek-v4-flash': 'deepseek-ai/deepseek-v4-flash',
  'glm-4.7': 'z-ai/glm4.7',
  'llama-3.1-405b': 'meta/llama-3.1-405b-instruct',
  'minimax-m2.7': 'minimaxai/minimax-m2.7',
  'qwen-3.5-122b': 'qwen/qwen3.5-122b-a10b',
  'glm-5.1': 'z-ai/glm-5.1',
  'nemotron-3-super': 'nvidia/nemotron-3-super-120b-a12b',
  'magistral-small': 'mistralai/magistral-small-2506',
}

// Groq model mapping
export const GROQ_MODEL_MAP: Record<string, string> = {
  'llama-3.3-70b': 'llama-3.3-70b-versatile',
}

// Response templates for client-side fallback
const RESPONSE_TEMPLATES: Record<string, string[]> = {
  greeting: [
    "Hello! 👋 I'm NEXUI AI, your intelligent assistant. I can help you with:\n\n- **Code Generation** — Write, debug, and optimize code in any language\n- **UI Design** — Create beautiful, responsive web interfaces\n- **Analysis** — Break down complex problems and data\n- **Creative Writing** — Draft content, stories, and documentation\n\nWhat would you like to work on today?",
  ],
  default: [
    "That's a great question! Let me provide a thorough answer.\n\n## Key Points\n\n### Understanding the Core Concept\nThis topic has several important dimensions worth exploring:\n\n1. **Foundation** — The underlying principles are well-established in the field.\n\n2. **Current State** — Modern approaches have evolved significantly:\n   - Improved efficiency and scalability\n   - Better error handling\n   - Enhanced integration capabilities\n\n3. **Best Practices**\n   > Always start with the simplest solution that works, then optimize based on measured performance.\n\n### Practical Recommendations\n\n| Approach | Pros | Cons | Best For |\n|----------|------|------|----------|\n| Method A | Fast, simple | Limited scope | Prototyping |\n| Method B | Flexible | Complex setup | Production |\n| Method C | Comprehensive | Resource heavy | Enterprise |\n\nWould you like me to elaborate on any of these points?",
  ],
}

function detectIntent(message: string): string {
  const lower = message.toLowerCase()
  if (/^(hi|hello|hey|greetings|howdy|sup|what's up|good morning|good evening)/i.test(lower)) return 'greeting'
  return 'default'
}

export function generateResponse(message: string, _settings: AISettings): string {
  const intent = detectIntent(message)
  const templates = RESPONSE_TEMPLATES[intent] || RESPONSE_TEMPLATES.default
  return templates[Math.floor(Math.random() * templates.length)]
}

export async function* streamResponse(
  message: string,
  settings: AISettings,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const response = generateResponse(message, settings)
  const chars = [...response]
  const baseDelay = settings.temperature > 0.5 ? 8 : 5
  let inCodeBlock = false

  for (let i = 0; i < chars.length; i++) {
    if (signal?.aborted) return
    const char = chars[i]
    if (char === '`' && chars[i + 1] === '`' && chars[i + 2] === '`') {
      inCodeBlock = !inCodeBlock
    }
    yield char
    let delay = baseDelay
    if (char === '\n') delay = 15
    else if (char === '.' || char === '!' || char === '?') delay = 30
    else if (char === ',') delay = 20
    else if (inCodeBlock) delay = 3
    else delay = baseDelay + Math.random() * 6
    await new Promise(r => setTimeout(r, delay))
  }
}

export function generateChatTitle(firstMessage: string): string {
  const words = firstMessage.split(' ').slice(0, 6).join(' ')
  if (words.length > 40) return words.substring(0, 40) + '...'
  return words || 'New Chat'
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}
