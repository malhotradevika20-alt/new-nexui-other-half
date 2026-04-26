// ─── AI Image Service ──────────────────────────────────────────
// Handles image generation with multiple providers:
// 1. Hugging Face Stable Diffusion (FREE) — returns base64
// 2. OpenAI DALL·E 3 (paid fallback)
// Includes retry logic and comprehensive error handling.

export interface ImageResult {
  success: boolean
  base64?: string          // base64-encoded image data
  url?: string             // external URL (for DALL-E)
  dataUri?: string         // data:image/png;base64,... ready to render
  revisedPrompt?: string
  provider?: string
  error?: string
}

// ─── Retry Helper ──────────────────────────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 2000
): Promise<T> {
  let lastError: Error | null = null
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      const error = err as Error;
      lastError = error;
      console.warn(`[Image] Attempt ${attempt}/${maxRetries} failed: ${error.message}`)
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, delayMs * attempt))
      }
    }
  }
  throw lastError || new Error('All retry attempts failed')
}

// ─── Hugging Face Stable Diffusion (FREE) ──────────────────────

const HF_MODELS = [
  'stabilityai/stable-diffusion-xl-base-1.0',
  'runwayml/stable-diffusion-v1-5',
  'CompVis/stable-diffusion-v1-4',
]

async function generateWithHuggingFace(prompt: string): Promise<ImageResult> {
  const token = process.env.HUGGINGFACE_API_TOKEN

  // HF Inference API works even without a token (rate-limited)
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  for (const model of HF_MODELS) {
    try {
      const result = await withRetry(async () => {
        const response = await fetch(
          `https://api-inference.huggingface.co/models/${model}`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              inputs: prompt,
              parameters: {
                num_inference_steps: 30,
                guidance_scale: 7.5,
                width: 1024,
                height: 1024,
              },
              options: {
                wait_for_model: true,
                use_cache: false,
              },
            }),
          }
        )

        if (!response.ok) {
          const errorText = await response.text()

          // Model is loading — retry
          if (response.status === 503) {
            throw new Error(`Model ${model} is loading, retrying...`)
          }

          // Rate limited
          if (response.status === 429) {
            throw new Error('Rate limited, retrying...')
          }

          throw new Error(`HF API Error (${response.status}): ${errorText.slice(0, 200)}`)
        }

        // Response is raw image bytes (PNG/JPEG)
        const buffer = await response.arrayBuffer()
        const base64 = Buffer.from(buffer).toString('base64')

        // Detect content type from response
        const contentType = response.headers.get('content-type') || 'image/png'

        return {
          success: true,
          base64,
          dataUri: `data:${contentType};base64,${base64}`,
          provider: 'huggingface',
          revisedPrompt: prompt,
        } as ImageResult
      }, 3, 3000)

      return result
    } catch (err) {
      console.warn(`[Image] HF model ${model} failed: ${(err as Error).message}`)
      continue // Try next model
    }
  }

  return { success: false, error: 'All Hugging Face models failed' }
}

// ─── OpenAI DALL·E 3 (Paid Fallback) ───────────────────────────

async function generateWithDallE(prompt: string): Promise<ImageResult> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return { success: false, error: 'OpenAI API key not configured' }
  }

  try {
    // Use fetch directly to avoid openai package dependency issues
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt,
        n: 1,
        size: '1024x1024',
        response_format: 'b64_json',
      }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error?.message || `DALL-E API Error: ${response.status}`)
    }

    const data = await response.json()
    const b64 = data.data?.[0]?.b64_json
    const revisedPrompt = data.data?.[0]?.revised_prompt

    if (!b64) {
      throw new Error('No image data returned from OpenAI')
    }

    return {
      success: true,
      base64: b64,
      dataUri: `data:image/png;base64,${b64}`,
      provider: 'openai',
      revisedPrompt: revisedPrompt || prompt,
    }
    } catch (err) {
    const error = err as Error;
    console.error('[Image] DALL-E Error:', error.message)
    return { success: false, error: error.message }
  }
}

// ─── Public API ────────────────────────────────────────────────

export async function generateImage(prompt: string): Promise<ImageResult> {
  // Try Hugging Face first (FREE)
  console.log(`[Image] Generating with Hugging Face: "${prompt.slice(0, 60)}..."`)
  const hfResult = await generateWithHuggingFace(prompt)
  if (hfResult.success) {
    console.log(`[Image] ✅ Generated via Hugging Face`)
    return hfResult
  }

  // Fallback to OpenAI DALL-E (paid)
  console.log(`[Image] HF failed, trying OpenAI DALL-E...`)
  const openaiResult = await generateWithDallE(prompt)
  if (openaiResult.success) {
    console.log(`[Image] ✅ Generated via OpenAI DALL-E`)
    return openaiResult
  }

  return {
    success: false,
    error: `Image generation failed with all providers. HF: ${hfResult.error}. OpenAI: ${openaiResult.error}`,
  }
}

// ─── SSE Response Builder ──────────────────────────────────────
// Creates a streaming response for the chat that shows progress
// and then renders the image inline.

export function createImageSSEResponse(prompt: string, model: string): Response {
  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      const thinkingMsg = `🎨 **Generating image...**\n\n> _"${prompt}"_\n\nUsing Stable Diffusion to create this for you...`
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'image', content: thinkingMsg, done: false })}\n\n`))

      // Step 2: Generate the image
      const result = await generateImage(prompt)

      if (result.success) {
        const imgSrc = result.dataUri || result.url || ''
        const finalMsg = `\n\n---\n\n✅ **Image generated successfully!** _(via ${result.provider})_\n\n![${prompt}](${imgSrc})\n\n${result.revisedPrompt && result.revisedPrompt !== prompt ? `> **AI interpreted your prompt as:** _"${result.revisedPrompt}"_` : ''}`
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'image', content: finalMsg, done: false })}\n\n`))
      } else {
        const errorMsg = `\n\n---\n\n❌ **Image generation failed**\n\n${result.error || 'Unknown error occurred.'}\n\n> **Tips:**\n> - Try a more descriptive prompt\n> - Add a Hugging Face API token to \`.env.local\` for higher rate limits\n> - Check your OpenAI API key for DALL-E fallback`
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'image', content: errorMsg, done: false })}\n\n`))
      }

      // Step 3: Done
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'image', content: '', done: true, model })}\n\n`))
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
