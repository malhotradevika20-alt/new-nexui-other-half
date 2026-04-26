import { NextRequest, NextResponse } from 'next/server'
import { routeIntent, generateTextStream, createImageSSEResponse, generateCodeStream } from '@/lib/ai'

// ─── Types ──────────────────────────────────────────────────────
interface ChatRequest {
  message: string
  image?: string  // base64 image data (data:image/...;base64,... or raw base64)
  model: string
  mode?: string   // frontend mode override: 'chat' | 'ui-gen' | 'code-gen' | 'analyze'
  settings: {
    temperature: number
    maxTokens: number
    topP: number
    frequencyPenalty: number
    presencePenalty: number
    systemPrompt: string
  }
  history: { role: 'user' | 'assistant' | 'system'; content: string }[]
}

// ─── Mode-to-Intent Mapping ─────────────────────────────────────
function modeToIntent(mode?: string): 'ui' | 'code' | null {
  if (mode === 'ui-gen') return 'ui'
  if (mode === 'code-gen') return 'code'
  return null // let the router decide
}

// ─── POST /api/chat — Multimodal Chat Completion ───────────────
export async function POST(request: NextRequest) {
  try {
    const body: ChatRequest = await request.json()
    const { message, image, model, mode, settings, history } = body

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      )
    }

    // ─── Step 1: Route the intent ────────────────────────────────
    const route = routeIntent(message, !!image)
    
    // Frontend mode override: if user explicitly selected UI Gen or Code Gen, respect it
    const modeOverride = modeToIntent(mode)
    const finalIntent = modeOverride || route.intent
    
    console.log(`[AI Router] Intent: ${route.intent} → Override: ${modeOverride || 'none'} → Final: ${finalIntent} (confidence: ${route.confidence.toFixed(2)}) → "${message.slice(0, 60)}..."${image ? ' [WITH IMAGE]' : ''}`)

    // ─── Step 2: Intelligent Model Selection ─────────────────────
    let activeModel = model
    const isBasicModel = !model || model === 'gemini-3-flash-preview' || model === 'llama-3.3-70b'
    if (route.idealModel && isBasicModel) {
      console.log(`[AI Router] Upgrading model to ${route.idealModel} for ${finalIntent} task`)
      activeModel = route.idealModel
    }

    // ─── Step 3: Dispatch to the appropriate service ─────────────

    switch (finalIntent) {
      // ──────────────────────────────────────────────────────────
      // IMAGE GENERATION
      // ──────────────────────────────────────────────────────────
      case 'image': {
        return createImageSSEResponse(route.extractedPrompt, activeModel)
      }

      // ──────────────────────────────────────────────────────────
      // UI GENERATION (React + Tailwind) — also handles image-to-UI
      // ──────────────────────────────────────────────────────────
      case 'ui': {
        return generateCodeStream({
          message: route.extractedPrompt,
          image,
          model: activeModel,
          settings: {
            temperature: settings?.temperature ?? 0.5,
            maxTokens: settings?.maxTokens ?? 8192,
            topP: settings?.topP ?? 1,
            systemPrompt: settings?.systemPrompt,
          },
          history,
          type: 'ui',
          metadata: route.metadata,
        })
      }

      // ──────────────────────────────────────────────────────────
      // CODE GENERATION (Full-stack)
      // ──────────────────────────────────────────────────────────
      case 'code': {
        return generateCodeStream({
          message: route.extractedPrompt,
          image,
          model: activeModel,
          settings: {
            temperature: settings?.temperature ?? 0.5,
            maxTokens: settings?.maxTokens ?? 8192,
            topP: settings?.topP ?? 1,
            systemPrompt: settings?.systemPrompt,
          },
          history,
          type: 'code',
          metadata: route.metadata,
        })
      }

      // ──────────────────────────────────────────────────────────
      // TEXT RESPONSE (default conversational AI)
      // ──────────────────────────────────────────────────────────
      case 'text':
      default: {
        return generateTextStream({
          message,
          image,
          model: activeModel,
          settings: {
            temperature: settings?.temperature ?? 0.7,
            maxTokens: settings?.maxTokens ?? 4096,
            topP: settings?.topP ?? 1,
            systemPrompt: settings?.systemPrompt,
          },
          history,
        })
      }
    }
  } catch (error) {
    console.error('Chat API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// ─── GET /api/chat — Health Check ──────────────────────────────
export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    version: '3.0.0',
    models: ['gemini-2.5-flash', 'mistral-large', 'mistral-small', 'glm-4.7', 'deepseek-r1', 'qwen-3-coder'],
    capabilities: ['text-generation', 'code-generation', 'ui-generation', 'image-generation', 'image-analysis'],
    routing: ['text', 'code', 'ui', 'image'],
    timestamp: new Date().toISOString(),
  })
}
