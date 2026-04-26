import { NextRequest, NextResponse } from 'next/server'
import { generateImage } from '@/lib/ai'

// ─── POST /api/generate-image — Direct Image Generation ───────
// Returns base64 image data from Hugging Face Stable Diffusion (free)
// with OpenAI DALL-E fallback.

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { prompt } = body

    if (!prompt) {
      return NextResponse.json(
        { error: 'Prompt is required' },
        { status: 400 }
      )
    }

    const result = await generateImage(prompt)

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to generate image' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      base64: result.base64,
      dataUri: result.dataUri,
      url: result.url,
      provider: result.provider,
      revisedPrompt: result.revisedPrompt,
    })
  } catch (error: unknown) {
    console.error('Image generation error:', error)
    const message = error instanceof Error ? error.message : 'Failed to generate image'
    return NextResponse.json(
      { error: message },
      { status: 500 }
    )
  }
}
