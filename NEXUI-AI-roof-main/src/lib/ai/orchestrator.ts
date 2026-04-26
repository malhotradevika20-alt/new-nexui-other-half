import { generateTextStream, generateImage, generateCodeStream } from './index'
import { AI_MODELS } from '../ai-engine'

// ─── Types & Interfaces ──────────────────────────────────────────

export interface AgentLog {
  agent: 'planner' | 'content' | 'asset' | 'coder'
  status: 'thinking' | 'working' | 'done' | 'error'
  message: string
  timestamp: Date
}

export interface UIBlueprint {
  sections: {
    id: string
    name: string
    description: string
    requiredAssets: ('image' | 'icon' | 'text')[]
  }[]
  style: {
    theme: 'modern' | 'glassmorphism' | 'brutalism' | 'minimalist'
    colors: string[]
    tone: string
  }
}

export interface OrchestratorOptions {
  message: string
  image?: string
  model: string
  history: { role: string; content: string }[]
  onLog: (log: AgentLog) => void
}

// ─── Orchestrator Class ──────────────────────────────────────────

export class MultiAgentOrchestrator {
  private logs: AgentLog[] = []
  private options: OrchestratorOptions

  constructor(options: OrchestratorOptions) {
    this.options = options
  }

  private addLog(agent: AgentLog['agent'], message: string, status: AgentLog['status'] = 'working') {
    const log: AgentLog = { agent, status, message, timestamp: new Date() }
    this.logs.push(log)
    this.options.onLog(log)
  }

  // ─── Agent 1: Planner ──────────────────────────────────────────
  // Creates a structured blueprint of the UI
  async plan(): Promise<UIBlueprint> {
    this.addLog('planner', 'Analyzing requirements and creating UI blueprint...', 'thinking')
    
    const prompt = `You are a Lead UI Architect. Create a detailed blueprint for a web application based on this request: "${this.options.message}"
    Return ONLY a valid JSON object with this structure:
    {
      "sections": [{ "id": "string", "name": "string", "description": "string", "requiredAssets": ["image" | "icon" | "text"] }],
      "style": { "theme": "modern" | "glassmorphism" | "brutalism" | "minimalist", "colors": ["string"], "tone": "string" }
    }`

    // Use Gemini 3.1 Pro for planning as it's the most intelligent
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=' + process.env.GOOGLE_GENERATIVE_AI_API_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { response_mime_type: "application/json" }
      })
    })

    if (!response.ok) throw new Error('Planning agent failed')
    const data = await response.json()
    const blueprint = JSON.parse(data.candidates[0].content.parts[0].text) as UIBlueprint
    
    this.addLog('planner', `Created blueprint with ${blueprint.sections.length} sections. Theme: ${blueprint.style.theme}`, 'done')
    return blueprint
  }

  // ─── Agent 2: Content Creator ──────────────────────────────────
  // Writes professional copy for the UI
  async generateContent(blueprint: UIBlueprint): Promise<Record<string, string>> {
    this.addLog('content', 'Writing professional copywriting for all sections...', 'thinking')
    
    const sectionDescriptions = blueprint.sections.map(s => `${s.name}: ${s.description}`).join('\n')
    const prompt = `You are a Professional Copywriter. Based on this UI Blueprint, write the exact text content for each section. 
    Tone: ${blueprint.style.tone}
    
    Sections:
    ${sectionDescriptions}
    
    Return a JSON object mapping section IDs to their content (headlines, paragraphs, CTAs).`

    // Use Magistral or Nemotron for high-quality reasoning/creative text
    const model = 'mistralai/magistral-small-2506'
    const apiKey = process.env.NVIDIA_API_KEY_MAGISTRAL

    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' }
      })
    })

    if (!response.ok) throw new Error('Content agent failed')
    const data = await response.json()
    const contentMap = JSON.parse(data.choices[0].message.content)
    
    this.addLog('content', 'Copywriting complete for all sections.', 'done')
    return contentMap
  }

  // ─── Agent 3: Asset Generator ──────────────────────────────────
  // Generates images and icons
  async generateAssets(blueprint: UIBlueprint): Promise<Record<string, string>> {
    this.addLog('asset', 'Generating photorealistic images and custom assets...', 'thinking')
    
    const assetMap: Record<string, string> = {}
    const imageSections = blueprint.sections.filter(s => s.requiredAssets.includes('image'))
    
    for (const section of imageSections) {
      this.addLog('asset', `Generating image for ${section.name}...`)
      const imgResult = await generateImage(`High quality, professional ${section.name} image for a ${blueprint.style.theme} website. Description: ${section.description}`)
      if (imgResult.success) {
        assetMap[section.id] = imgResult.dataUri || ''
      }
    }
    
    this.addLog('asset', `Generated ${Object.keys(assetMap).length} high-quality assets.`, 'done')
    return assetMap
  }

  // ─── Main Orchestrator Execution ────────────────────────────────

  async execute(): Promise<Response> {
    try {
      // Step 1: Plan
      const blueprint = await this.plan()

      // Step 2 & 3: Content and Assets in parallel (if possible, but for simplicity let's do sequential for now)
      const [content, assets] = await Promise.all([
        this.generateContent(blueprint),
        this.generateAssets(blueprint)
      ])

      // Step 4: Assemble into Code
      this.addLog('coder', 'Assembling everything into a stunning React interface...', 'thinking')
      
      return generateCodeStream({
        message: this.options.message,
        image: this.options.image,
        model: this.options.model, // Usually Qwen-3-Coder
        settings: {
          temperature: 0.5,
          maxTokens: 16384,
          topP: 1,
        },
        history: this.options.history,
        type: 'ui',
        metadata: {
          blueprint: JSON.stringify(blueprint),
          content: JSON.stringify(content),
          assets: JSON.stringify(assets),
          isOrchestrated: 'true'
        }
      })

    } catch (err) {
      this.addLog('coder', `Orchestration failed: ${(err as Error).message}`, 'error')
      throw err
    }
  }
}
