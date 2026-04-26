import { NextResponse } from 'next/server'

// ─── GET /api/models — List Available Models ───────────────────
export async function GET() {
  const models = [
    {
      id: 'nexui-4o',
      name: 'NEXUI-4o',
      description: 'Most capable model — best for complex tasks',
      icon: '⚡',
      maxTokens: 128000,
      speed: 'medium',
      capabilities: ['text', 'code', 'analysis', 'creative', 'math'],
      contextWindow: '128K tokens',
      pricing: { input: 0.005, output: 0.015 },
    },
    {
      id: 'nexui-4o-mini',
      name: 'NEXUI-4o Mini',
      description: 'Fast and efficient for everyday tasks',
      icon: '🚀',
      maxTokens: 64000,
      speed: 'fast',
      capabilities: ['text', 'code', 'analysis'],
      contextWindow: '64K tokens',
      pricing: { input: 0.001, output: 0.003 },
    },
    {
      id: 'nexui-pro',
      name: 'NEXUI Pro',
      description: 'Advanced reasoning and analysis',
      icon: '🧠',
      maxTokens: 200000,
      speed: 'slow',
      capabilities: ['text', 'code', 'analysis', 'creative', 'math', 'research'],
      contextWindow: '200K tokens',
      pricing: { input: 0.01, output: 0.03 },
    },
    {
      id: 'nexui-code',
      name: 'NEXUI Code',
      description: 'Specialized for programming tasks',
      icon: '💻',
      maxTokens: 128000,
      speed: 'medium',
      capabilities: ['code', 'debugging', 'optimization', 'documentation'],
      contextWindow: '128K tokens',
      pricing: { input: 0.005, output: 0.015 },
    },
    {
      id: 'nexui-vision',
      name: 'NEXUI Vision',
      description: 'Multimodal — understands images and text',
      icon: '👁️',
      maxTokens: 128000,
      speed: 'medium',
      capabilities: ['text', 'code', 'vision', 'analysis'],
      contextWindow: '128K tokens',
      pricing: { input: 0.008, output: 0.02 },
    },
  ]

  return NextResponse.json({
    models,
    default: 'nexui-4o',
    timestamp: new Date().toISOString(),
  })
}
