import { NextRequest, NextResponse } from 'next/server'

// In-memory store (simulates database)
// In production, replace with MongoDB/PostgreSQL
const chatStore = new Map<string, {
  id: string
  title: string
  messages: { role: string; content: string; timestamp: string }[]
  model: string
  createdAt: string
  updatedAt: string
  pinned: boolean
}>()

// ─── GET /api/sessions — List All Sessions ─────────────────────
export async function GET() {
  const sessions = Array.from(chatStore.values())
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())

  return NextResponse.json({
    sessions,
    count: sessions.length,
    timestamp: new Date().toISOString(),
  })
}

// ─── POST /api/sessions — Create New Session ───────────────────
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { title, model } = body

    const id = Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
    const session = {
      id,
      title: title || 'New Chat',
      messages: [],
      model: model || 'nexui-4o',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pinned: false,
    }

    chatStore.set(id, session)

    return NextResponse.json({ session }, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
}

// ─── DELETE /api/sessions — Clear All Sessions ─────────────────
export async function DELETE() {
  chatStore.clear()
  return NextResponse.json({ message: 'All sessions cleared', timestamp: new Date().toISOString() })
}
