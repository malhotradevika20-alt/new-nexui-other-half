import { NextResponse } from 'next/server'

// ─── GET /api/health — System Health Check ─────────────────────
export async function GET() {
  const uptime = process.uptime()
  const memoryUsage = process.memoryUsage()

  return NextResponse.json({
    status: 'healthy',
    service: 'NEXUI AI API',
    version: '2.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: {
      seconds: Math.floor(uptime),
      formatted: formatUptime(uptime),
    },
    memory: {
      rss: formatBytes(memoryUsage.rss),
      heapUsed: formatBytes(memoryUsage.heapUsed),
      heapTotal: formatBytes(memoryUsage.heapTotal),
      external: formatBytes(memoryUsage.external),
    },
    node: process.version,
    endpoints: [
      { method: 'GET',    path: '/api/health',    description: 'System health check' },
      { method: 'GET',    path: '/api/models',    description: 'List available AI models' },
      { method: 'POST',   path: '/api/chat',      description: 'Chat completion (streaming SSE)' },
      { method: 'GET',    path: '/api/chat',       description: 'Chat API health check' },
      { method: 'GET',    path: '/api/sessions',  description: 'List chat sessions' },
      { method: 'POST',   path: '/api/sessions',  description: 'Create new session' },
      { method: 'DELETE', path: '/api/sessions',  description: 'Clear all sessions' },
    ],
    timestamp: new Date().toISOString(),
  })
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return `${h}h ${m}m ${s}s`
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}
