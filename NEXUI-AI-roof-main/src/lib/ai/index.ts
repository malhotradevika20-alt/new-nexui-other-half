// ─── AI Service Index ──────────────────────────────────────────
// Re-exports all AI service modules for clean imports.

export { routeIntent } from './router'
export type { AIIntent, RouteResult } from './router'

export { generateTextStream } from './text'
export { generateImage, createImageSSEResponse } from './image'
export type { ImageResult } from './image'

export { generateCodeStream } from './code'
