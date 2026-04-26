'use client'

import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Monitor, Tablet, Smartphone, Maximize2, Minimize2, X,
  Code2, Eye, Download, Copy, Check, RefreshCw,
  FileCode, FileText, FileJson, Palette, ExternalLink,
  FileBarChart, Printer
} from 'lucide-react'

// ─── Types ──────────────────────────────────────────────────────
interface CodeFile {
  language: string
  filename: string
  content: string
  icon: React.ComponentType<{ className?: string }>
}

interface ChatPreviewProps {
  isOpen: boolean
  onClose: () => void
  codeFiles: CodeFile[]
  isExpanded: boolean
  onToggleExpand: () => void
}

type DeviceMode = 'desktop' | 'tablet' | 'mobile'
type ViewTab = 'preview' | 'code' | 'report'

const DEVICE_SIZES: Record<DeviceMode, { width: number; height: number; label: string }> = {
  desktop: { width: 1440, height: 900, label: 'Desktop — 1440×900' },
  tablet: { width: 768, height: 1024, label: 'Tablet — 768×1024' },
  mobile: { width: 375, height: 812, label: 'Mobile — 375×812' },
}

const LANG_META: Record<string, { icon: React.ComponentType<{ className?: string }>; ext: string; color: string }> = {
  html: { icon: FileCode, ext: '.html', color: 'text-orange-400' },
  css: { icon: Palette, ext: '.css', color: 'text-blue-400' },
  javascript: { icon: FileCode, ext: '.js', color: 'text-yellow-400' },
  js: { icon: FileCode, ext: '.js', color: 'text-yellow-400' },
  typescript: { icon: FileCode, ext: '.ts', color: 'text-blue-300' },
  tsx: { icon: FileCode, ext: '.tsx', color: 'text-blue-300' },
  jsx: { icon: FileCode, ext: '.jsx', color: 'text-yellow-400' },
  json: { icon: FileJson, ext: '.json', color: 'text-green-400' },
  python: { icon: FileCode, ext: '.py', color: 'text-emerald-400' },
  default: { icon: FileText, ext: '.txt', color: 'text-neutral-400' },
}

// ─── Extract code blocks from messages ──────────────────────────
export function extractCodeFiles(messages: { role: string; content: string }[]): CodeFile[] {
  const seen = new Set<string>()

  // Process assistant messages, most recent first
  const assistantMsgs = messages.filter(m => m.role === 'assistant').reverse()

  for (const msg of assistantMsgs) {
    const files: CodeFile[] = []
    
    // Attempt 1: Strip both <think> and <thinking> blocks, even if they are still streaming and unclosed
    const cleanContent = msg.content.replace(/<(?:think|thinking)>[\s\S]*?(?:<\/(?:think|thinking)>|$)/g, '')
    
    let extractedFromClean = extractFromText(cleanContent, seen)
    
    // Attempt 2: If stripping removed everything (e.g. the model put the code INSIDE the reasoning block), fallback to original
    if (extractedFromClean.length === 0) {
      extractedFromClean = extractFromText(msg.content, seen)
    }

    // Add unique files
    for (const f of extractedFromClean) {
      files.push(f)
    }
    
    // If we found files in this message, STOP and return only these files.
    // This prevents older CSS/JS from previous prompts from bleeding into the new preview.
    if (files.length > 0) {
      return files
    }
  }

  return []
}

function extractFromText(contentToParse: string, seen: Set<string>): CodeFile[] {
  const files: CodeFile[] = []
  
  // 1. Match closed code blocks
  const regex = /```(\w*)[^\n]*\n([\s\S]*?)```/g
  let match: RegExpExecArray | null
  let lastIndex = 0

  while ((match = regex.exec(contentToParse)) !== null) {
    processMatch(match[1], match[0], match[2])
    lastIndex = regex.lastIndex
  }

  // 2. Match unclosed code block at the end (for streaming)
  const unclosedRegex = /```(\w*)[^\n]*\n([\s\S]*)$/
  const unclosedMatch = unclosedRegex.exec(contentToParse.slice(lastIndex))
  if (unclosedMatch) {
    processMatch(unclosedMatch[1], unclosedMatch[0], unclosedMatch[2])
  }

  function processMatch(langStr: string, fullMatch: string, contentStr: string) {
    let lang = (langStr || 'text').toLowerCase()
    const firstLine = fullMatch.split('\n')[0]
    const headerFilename = firstLine.match(/[:\[\(]\s*([\w\.-]+)/)?.[1]
    const content = contentStr.trim()
    
    if (!content || content.length < 5) return

    const meta = LANG_META[lang] || LANG_META.default
    let baseName = 'file'

    if (headerFilename && headerFilename.includes('.')) {
      baseName = headerFilename.split('.')[0]
    } else {
      const firstLines = content.split('\n').slice(0, 3).join('\n')
      const fileCommentMatch = firstLines.match(/(?:\/\/|#|\/\*)\s*(?:filename|file|path):\s*([\w\.-]+)/i)
      if (fileCommentMatch && fileCommentMatch[1]) {
        baseName = fileCommentMatch[1].split('.')[0]
      } else {
        if (lang === 'html') baseName = 'index'
        else if (lang === 'css') baseName = 'styles'
        else if (lang === 'javascript' || lang === 'js') baseName = 'script'
        else if (lang === 'typescript' || lang === 'ts') baseName = 'app'
        else if (lang === 'tsx' || lang === 'jsx') baseName = 'component'
        else if (lang === 'json') baseName = 'data'
        else if (lang === 'python') baseName = 'main'
      }
    }
    
    if (lang === 'text' || lang === 'markdown') {
      if (content.toLowerCase().includes('<!doctype html>') || content.toLowerCase().includes('<html')) {
        lang = 'html'
        if (baseName === 'file') baseName = 'index'
      }
    }

    let filename = headerFilename && headerFilename.includes('.') ? headerFilename : `${baseName}${meta.ext}`
    
    let counter = 1
    const originalFilename = filename
    while (seen.has(filename)) {
      const parts = originalFilename.split('.')
      const ext = parts.pop()
      const name = parts.join('.')
      filename = `${name}_${counter}.${ext}`
      counter++
    }
    seen.add(filename)

    files.push({ language: lang, filename, content, icon: meta.icon })
  }
    
    // RAW HTML FALLBACK: If no code blocks found but content has HTML structure
    if (files.length === 0 && contentToParse.length > 20) {
      const lower = contentToParse.toLowerCase()
      // Detect if it's raw HTML (even partial snippets from Mistral)
      if (lower.includes('<!doctype html') || lower.includes('<html') || lower.includes('<div') || lower.includes('<section') || lower.includes('<body') || lower.includes('<main')) {
        
        // Find the first HTML-like tag
        const match = contentToParse.match(/<[a-zA-Z!]/)
        if (match && match.index !== undefined) {
          // Extract from the first HTML tag to the end of the current stream
          const rawHTML = contentToParse.slice(match.index)
          
          // If we found raw HTML, we need to wrap it if it's just a raw div so Tailwind works perfectly
          if (!rawHTML.toLowerCase().includes('<html')) {
             // It's a partial snippet, but we still pass it as index.html. 
             // The buildPreviewHTML function handles raw snippets gracefully.
          }
          
          files.push({ language: 'html', filename: 'index.html', content: rawHTML, icon: FileCode })
        }
      }
    }

  return files
}

// ─── Build previewable HTML ─────────────────────────────────────
function buildPreviewHTML(files: CodeFile[]): string {
  const htmlFile = files.find(f => f.language === 'html')
  const cssFiles = files.filter(f => f.language === 'css')
  const jsFiles = files.filter(f => ['javascript', 'js'].includes(f.language))

  if (htmlFile) {
    let html = htmlFile.content
    
    // Auto-wrap partial snippets (like raw <div> elements from Mistral) so Tailwind works
    if (!html.toLowerCase().includes('<html')) {
      html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Preview</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; background: #0a0a0a; color: #e5e5e5; }
  </style>
</head>
<body class="min-h-screen p-4 flex flex-col items-center justify-center">
  ${html}
</body>
</html>`
    }

    // Inject Custom CSS
    if (cssFiles.length > 0) {
      const styles = cssFiles.map(f => `<style>\n${f.content}\n</style>`).join('\n')
      if (html.includes('</head>')) {
        html = html.replace('</head>', `${styles}\n</head>`)
      } else if (html.includes('<body')) {
        html = html.replace('<body', `${styles}\n<body`)
      } else {
        html = styles + '\n' + html
      }
    }
    // Inject Custom JS
    if (jsFiles.length > 0) {
      const scripts = jsFiles.map(f => `<script>\n${f.content}\n</script>`).join('\n')
      if (html.includes('</body>')) {
        html = html.replace('</body>', `${scripts}\n</body>`)
      } else {
        html = html + '\n' + scripts
      }
    }
    return html
  }

  // No HTML file — wrap code in a basic page
  const css = cssFiles.map(f => f.content).join('\n')
  const js = jsFiles.map(f => f.content).join('\n')
  const otherCode = files
    .filter(f => !['html', 'css', 'javascript', 'js'].includes(f.language))
    .map(f => `<pre><code class="language-${f.language}">${escapeHtml(f.content)}</code></pre>`)
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Preview</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; }
  </style>
</head>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0a0a0a; color: #e5e5e5; padding: 24px; }
    pre { background: #141414; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 20px; overflow-x: auto; font-size: 13px; line-height: 1.6; }
    code { font-family: 'Fira Code', 'Cascadia Code', monospace; }
    ${css}
  </style>
</head>
<body>
  ${otherCode}
  ${js ? `<script>${js}</script>` : ''}
</body>
</html>`
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// ─── Download as ZIP ────────────────────────────────────────────
async function downloadAsZip(files: CodeFile[]) {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()

  files.forEach(file => {
    zip.file(file.filename, file.content)
  })

  const readme = `# NEXUI AI Generated Project\n\nGenerated on ${new Date().toLocaleDateString()}\n\n## Files\n${files.map(f => `- ${f.filename} (${f.language})`).join('\n')}\n\n---\nPowered by NEXUI AI`
  zip.file('README.md', readme)

  // Generate the ZIP blob with explicit mime type
  const blob = await zip.generateAsync({ 
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  })
  
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.style.display = 'none'
  a.href = url
  a.download = `NexUI_Project_${new Date().toISOString().split('T')[0]}.zip`
  
  // Necessary for some browsers to trigger download correctly
  document.body.appendChild(a)
  a.click()
  
  // Cleanup
  setTimeout(() => {
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, 100)
}

// ─── Generate Report ────────────────────────────────────────────
function generateReport(files: CodeFile[]): {
  summary: string
  stats: { label: string; value: string }[]
  languages: { name: string; lines: number; percentage: number; color: string }[]
  components: string[]
  accessibility: string[]
  performance: string[]
} {
  const totalLines = files.reduce((sum, f) => sum + f.content.split('\n').length, 0)
  const totalSize = files.reduce((sum, f) => sum + f.content.length, 0)

  // Language breakdown
  const langMap = new Map<string, number>()
  files.forEach(f => {
    const lines = f.content.split('\n').length
    langMap.set(f.language, (langMap.get(f.language) || 0) + lines)
  })
  const languages = Array.from(langMap.entries()).map(([name, lines]) => ({
    name: name.toUpperCase(),
    lines,
    percentage: Math.round((lines / totalLines) * 100),
    color: LANG_META[name]?.color || 'text-neutral-400',
  })).sort((a, b) => b.lines - a.lines)

  // Detect components/features
  const components: string[] = []
  const allContent = files.map(f => f.content).join('\n')

  if (/<nav/i.test(allContent)) components.push('Navigation Bar')
  if (/<header/i.test(allContent)) components.push('Header Section')
  if (/<footer/i.test(allContent)) components.push('Footer')
  if (/<form/i.test(allContent)) components.push('Form Elements')
  if (/<button/i.test(allContent)) components.push('Interactive Buttons')
  if (/<input/i.test(allContent)) components.push('Input Fields')
  if (/<table/i.test(allContent)) components.push('Data Tables')
  if (/modal|dialog/i.test(allContent)) components.push('Modal/Dialog')
  if (/card/i.test(allContent)) components.push('Card Components')
  if (/grid|flex/i.test(allContent)) components.push('Responsive Layout')
  if (/gradient/i.test(allContent)) components.push('Gradient Styling')
  if (/animation|transition|transform/i.test(allContent)) components.push('Animations/Transitions')
  if (/hover/i.test(allContent)) components.push('Hover Effects')
  if (/@media/i.test(allContent)) components.push('Media Queries')
  if (/fetch|axios|XMLHttpRequest/i.test(allContent)) components.push('API Integration')
  if (components.length === 0) components.push('Custom UI Elements')

  // Accessibility audit
  const accessibility: string[] = []
  if (/<img[^>]+alt=/i.test(allContent)) accessibility.push('✅ Images have alt attributes')
  else if (/<img/i.test(allContent)) accessibility.push('⚠️ Some images may lack alt attributes')
  if (/aria-/i.test(allContent)) accessibility.push('✅ ARIA attributes present')
  else accessibility.push('💡 Consider adding ARIA labels for screen readers')
  if (/<label/i.test(allContent)) accessibility.push('✅ Form labels present')
  if (/role=/i.test(allContent)) accessibility.push('✅ Semantic roles defined')
  if (/:focus/i.test(allContent)) accessibility.push('✅ Focus styles defined')
  else accessibility.push('💡 Add visible focus indicators for keyboard navigation')
  if (/prefers-color-scheme/i.test(allContent)) accessibility.push('✅ Respects user color scheme preference')

  // Performance notes
  const performance: string[] = []
  if (/font-display:\s*swap/i.test(allContent)) performance.push('✅ Font display swap enabled')
  if (/<link[^>]+preload/i.test(allContent)) performance.push('✅ Resource preloading used')
  if (/loading="lazy"/i.test(allContent)) performance.push('✅ Lazy loading enabled')
  else if (/<img/i.test(allContent)) performance.push('💡 Consider lazy loading images')
  if (/will-change/i.test(allContent)) performance.push('✅ will-change hints for animations')
  if (totalSize < 10000) performance.push('✅ Small bundle size (<10KB)')
  else if (totalSize < 50000) performance.push('⚠️ Medium bundle size — consider code splitting')
  else performance.push('⚠️ Large bundle — consider optimizing and minifying')
  performance.push(`📦 Total size: ${(totalSize / 1024).toFixed(1)}KB unminified`)

  return {
    summary: `This project contains ${files.length} file${files.length !== 1 ? 's' : ''} with ${totalLines} total lines of code across ${langMap.size} language${langMap.size !== 1 ? 's' : ''}. The codebase includes ${components.length} identified UI component${components.length !== 1 ? 's' : ''} and pattern${components.length !== 1 ? 's' : ''}.`,
    stats: [
      { label: 'Files', value: files.length.toString() },
      { label: 'Total Lines', value: totalLines.toLocaleString() },
      { label: 'Total Size', value: `${(totalSize / 1024).toFixed(1)}KB` },
      { label: 'Languages', value: langMap.size.toString() },
      { label: 'Components', value: components.length.toString() },
    ],
    languages,
    components,
    accessibility,
    performance,
  }
}

// ─── Download Report as PDF ─────────────────────────────────────
function downloadReportPDF(files: CodeFile[]) {
  const report = generateReport(files)
  const now = new Date()

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>NEXUI AI — Project Report</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; color: #1a1a1a; padding: 40px; max-width: 800px; margin: 0 auto; }
    .header { text-align: center; margin-bottom: 40px; padding-bottom: 20px; border-bottom: 2px solid #e5e7eb; }
    .header h1 { font-size: 28px; font-weight: 700; color: #111; margin-bottom: 4px; }
    .header .subtitle { font-size: 14px; color: #6b7280; }
    .header .date { font-size: 12px; color: #9ca3af; margin-top: 8px; }
    .section { margin-bottom: 32px; }
    .section h2 { font-size: 18px; font-weight: 600; color: #111; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #f3f4f6; }
    .summary { font-size: 14px; color: #374151; line-height: 1.7; background: #f9fafb; padding: 16px; border-radius: 8px; }
    .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
    .stat { text-align: center; padding: 16px; background: #f9fafb; border-radius: 8px; }
    .stat .value { font-size: 24px; font-weight: 700; color: #7c3aed; }
    .stat .label { font-size: 11px; color: #6b7280; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
    .lang-bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; margin-bottom: 12px; background: #f3f4f6; }
    .lang-segment { height: 100%; }
    .lang-list { display: flex; flex-wrap: wrap; gap: 12px; }
    .lang-item { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #374151; }
    .lang-dot { width: 10px; height: 10px; border-radius: 50%; }
    .list { list-style: none; }
    .list li { padding: 8px 0; border-bottom: 1px solid #f3f4f6; font-size: 13px; color: #374151; }
    .list li:last-child { border-bottom: none; }
    .files-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .files-table th { text-align: left; padding: 8px 12px; background: #f9fafb; color: #6b7280; font-weight: 500; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
    .files-table td { padding: 8px 12px; border-bottom: 1px solid #f3f4f6; color: #374151; }
    .footer { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #9ca3af; }
    @media print {
      body { padding: 20px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>📊 NEXUI AI — Project Report</h1>
    <div class="subtitle">Automated Code Analysis & Quality Report</div>
    <div class="date">Generated on ${now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} at ${now.toLocaleTimeString()}</div>
  </div>

  <div class="section">
    <h2>📋 Summary</h2>
    <div class="summary">${report.summary}</div>
  </div>

  <div class="section">
    <h2>📈 Statistics</h2>
    <div class="stats">
      ${report.stats.map(s => `<div class="stat"><div class="value">${s.value}</div><div class="label">${s.label}</div></div>`).join('')}
    </div>
  </div>

  <div class="section">
    <h2>💻 Language Breakdown</h2>
    <div class="lang-bar">
      ${report.languages.map((l, i) => {
        const colors = ['#7c3aed', '#06b6d4', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6']
        return `<div class="lang-segment" style="width: ${l.percentage}%; background: ${colors[i % colors.length]};"></div>`
      }).join('')}
    </div>
    <div class="lang-list">
      ${report.languages.map((l, i) => {
        const colors = ['#7c3aed', '#06b6d4', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6']
        return `<div class="lang-item"><div class="lang-dot" style="background: ${colors[i % colors.length]};"></div>${l.name} — ${l.lines} lines (${l.percentage}%)</div>`
      }).join('')}
    </div>
  </div>

  <div class="section">
    <h2>📁 Files</h2>
    <table class="files-table">
      <thead><tr><th>Filename</th><th>Language</th><th>Lines</th><th>Size</th></tr></thead>
      <tbody>
        ${files.map(f => `<tr><td>${f.filename}</td><td>${f.language.toUpperCase()}</td><td>${f.content.split('\n').length}</td><td>${(f.content.length / 1024).toFixed(1)}KB</td></tr>`).join('')}
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>🧩 Identified Components</h2>
    <ul class="list">
      ${report.components.map(c => `<li>• ${c}</li>`).join('')}
    </ul>
  </div>

  <div class="section">
    <h2>♿ Accessibility Audit</h2>
    <ul class="list">
      ${report.accessibility.map(a => `<li>${a}</li>`).join('')}
    </ul>
  </div>

  <div class="section">
    <h2>⚡ Performance Notes</h2>
    <ul class="list">
      ${report.performance.map(p => `<li>${p}</li>`).join('')}
    </ul>
  </div>

  <div class="footer">
    <p>Generated by NEXUI AI — Intelligent Code Analysis Platform</p>
  </div>
</body>
</html>`

  // Open in new window for printing as PDF
  const printWindow = window.open('', '_blank')
  if (printWindow) {
    printWindow.document.write(html)
    printWindow.document.close()
    setTimeout(() => {
      printWindow.print()
    }, 500)
  }
}

// ─── Preview Panel Component ────────────────────────────────────
export function ChatPreview({ isOpen, onClose, codeFiles, isExpanded, onToggleExpand }: ChatPreviewProps) {
  const [device, setDevice] = useState<DeviceMode>('desktop')
  const [activeTab, setActiveTab] = useState<ViewTab>('preview')
  const [activeFileIdx, setActiveFileIdx] = useState(0)
  const [copied, setCopied] = useState(false)
  const [iframeKey, setIframeKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const previewHTML = useMemo(() => buildPreviewHTML(codeFiles), [codeFiles])
  const hasPreviewable = codeFiles.some(f => ['html', 'css', 'javascript', 'js'].includes(f.language))
  const report = useMemo(() => generateReport(codeFiles), [codeFiles])

  // Derived state to ensure valid file access
  const safeActiveIdx = activeFileIdx >= codeFiles.length ? 0 : activeFileIdx;

  // Auto-switch to Preview tab when new previewable code arrives
  const hasAutoSwitched = useRef(false)
  useEffect(() => {
    if (hasPreviewable && codeFiles.length > 0 && !hasAutoSwitched.current) {
      hasAutoSwitched.current = true
      setActiveTab('preview')
    }
    if (codeFiles.length === 0) {
      hasAutoSwitched.current = false
    }
  }, [hasPreviewable, codeFiles.length])

  const handleCopyFile = useCallback(async () => {
    if (codeFiles[safeActiveIdx]) {
      await navigator.clipboard.writeText(codeFiles[safeActiveIdx].content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }, [codeFiles, safeActiveIdx])

  const handleCopyAll = useCallback(async () => {
    const allCode = codeFiles.map(f => `// ── ${f.filename} ──\n${f.content}`).join('\n\n')
    await navigator.clipboard.writeText(allCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [codeFiles])

  if (!isOpen || codeFiles.length === 0) return null

  const activeFile = codeFiles[safeActiveIdx] || codeFiles[0]

  return (
    <AnimatePresence>
      <motion.div
        initial={{ width: 0, opacity: 0 }}
        animate={{ width: isExpanded ? '100%' : 520, opacity: 1 }}
        exit={{ width: 0, opacity: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className={`flex flex-col border-l border-white/[0.06] bg-[#080808] overflow-hidden flex-shrink-0
          ${isExpanded ? 'absolute inset-0 z-40' : 'relative'}`}
      >
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06] flex-shrink-0 bg-[#0a0a0a]">
          <div className="flex items-center gap-1">
            <span className="text-sm font-semibold text-white mr-2">Live Preview</span>
            {/* View Tabs */}
            <button
              onClick={() => setActiveTab('preview')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${activeTab === 'preview' ? 'bg-white/[0.08] text-white' : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
            >
              <Eye className="w-3.5 h-3.5" /> Preview
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${activeTab === 'code' ? 'bg-white/[0.08] text-white' : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
            >
              <Code2 className="w-3.5 h-3.5" /> Code
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                {codeFiles.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('report')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${activeTab === 'report' ? 'bg-white/[0.08] text-white' : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
            >
              <FileBarChart className="w-3.5 h-3.5" /> Report
            </button>
          </div>

          <div className="flex items-center gap-1">
            {/* Download PDF (visible on report tab) */}
            {activeTab === 'report' && (
              <button
                onClick={() => downloadReportPDF(codeFiles)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium
                  text-white bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500
                  transition-all shadow-lg shadow-purple-500/20"
                title="Download report as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
            )}
            {/* Download ZIP */}
            <button
              onClick={() => downloadAsZip(codeFiles)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium
                text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-all"
              title="Download all files as ZIP"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ZIP</span>
            </button>
            {/* Expand */}
            <button
              onClick={onToggleExpand}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
              title={isExpanded ? 'Minimize' : 'Expand'}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            {/* Close */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ─── Preview Tab ─── */}
        {activeTab === 'preview' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Device Selector Bar */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.04] flex-shrink-0">
              <div className="flex items-center gap-1 bg-white/[0.03] rounded-lg p-0.5">
                {([
                  { mode: 'desktop' as DeviceMode, icon: Monitor, label: 'Desktop' },
                  { mode: 'tablet' as DeviceMode, icon: Tablet, label: 'Tablet' },
                  { mode: 'mobile' as DeviceMode, icon: Smartphone, label: 'Mobile' },
                ]).map(({ mode, icon: Icon, label }) => (
                  <button
                    key={mode}
                    onClick={() => setDevice(mode)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all
                      ${device === mode
                        ? 'bg-white/[0.1] text-white shadow-sm'
                        : 'text-neutral-500 hover:text-white'}`}
                    title={DEVICE_SIZES[mode].label}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] text-neutral-600 hidden sm:block">
                  {DEVICE_SIZES[device].label}
                </span>
                <button
                  onClick={() => setIframeKey(k => k + 1)}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                  title="Refresh preview"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                
                <div className="w-px h-4 bg-white/[0.06] mx-1" />

                <button
                  onClick={() => downloadAsZip(codeFiles)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium 
                    text-purple-300 bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20 transition-all"
                  title="Download all files as ZIP"
                >
                  <Download className="w-3 h-3" />
                  <span className="hidden sm:inline">ZIP</span>
                </button>

                <button
                  onClick={() => downloadReportPDF(codeFiles)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium 
                    text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 hover:bg-cyan-500/20 transition-all"
                  title="Export report as PDF"
                >
                  <Printer className="w-3 h-3" />
                  <span className="hidden sm:inline">PDF</span>
                </button>

                <button
                  onClick={handleCopyAll}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium 
                    text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all"
                  title="Copy all code to clipboard"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span className="hidden sm:inline">Copy</span>
                </button>

                <div className="w-px h-4 bg-white/[0.06] mx-1" />

                <button
                  onClick={() => {
                    const blob = new Blob([previewHTML], { type: 'text/html' })
                    window.open(URL.createObjectURL(blob), '_blank')
                  }}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Preview Iframe */}
            <div className="flex-1 flex items-start justify-center overflow-auto bg-[#111] p-4">
              {hasPreviewable ? (
                <motion.div
                  key={device}
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl overflow-hidden border border-white/[0.08] shadow-2xl shadow-black/50 bg-white"
                  style={{
                    width: device === 'desktop' ? '100%' : DEVICE_SIZES[device].width,
                    maxWidth: '100%',
                    height: device === 'desktop' ? '100%' : DEVICE_SIZES[device].height,
                    maxHeight: '100%',
                  }}
                >
                  {/* Device frame top bar */}
                  <div className="flex items-center gap-1.5 px-3 py-2 bg-[#1a1a1a] border-b border-white/[0.06]">
                    <div className="flex gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                      <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                      <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
                    </div>
                    <div className="flex-1 mx-2">
                      <div className="max-w-[200px] mx-auto px-3 py-1 rounded-md bg-white/[0.06] text-[10px] text-neutral-500 text-center truncate">
                        localhost:preview
                      </div>
                    </div>
                  </div>
                  <iframe
                    key={iframeKey}
                    ref={iframeRef}
                    srcDoc={previewHTML}
                    className="w-full border-0 bg-white"
                    style={{ height: 'calc(100% - 32px)' }}
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
                    title="Code Preview"
                  />
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center py-16">
                  <Eye className="w-10 h-10 text-neutral-700 mb-4" />
                  <p className="text-sm text-neutral-500 mb-1">No previewable content</p>
                  <p className="text-xs text-neutral-600">
                    Ask the AI to generate HTML, CSS, or JavaScript to see a live preview
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── Code Tab ─── */}
        {activeTab === 'code' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* File Tabs */}
            <div className="flex items-center gap-1 px-3 py-2 border-b border-white/[0.04] flex-shrink-0 overflow-x-auto">
              <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                {codeFiles.map((file, idx) => {
                  const meta = LANG_META[file.language] || LANG_META.default
                  return (
                    <button
                      key={idx}
                      onClick={() => setActiveFileIdx(idx)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all
                        ${safeActiveIdx === idx
                          ? 'bg-white/[0.08] text-white'
                          : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
                    >
                      <file.icon className={`w-3 h-3 ${meta.color}`} />
                      {file.filename}
                    </button>
                  )
                })}
              </div>

              {/* Copy actions */}
              <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                <button
                  onClick={handleCopyFile}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px]
                    text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                  title="Copy this file"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  onClick={handleCopyAll}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px]
                    text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                  title="Copy all files"
                >
                  <Copy className="w-3 h-3" />
                  <span>All</span>
                </button>
              </div>
            </div>

            {/* Code Content */}
            <div className="flex-1 overflow-auto bg-[#0d0d0d] scrollbar-thin">
              {activeFile && (
                <div className="overflow-x-auto">
                  <pre className="p-4 text-[13px] leading-6">
                    <code className="text-neutral-300 font-mono">
                      {activeFile.content.split('\n').map((line, idx) => (
                        <div key={idx} className="flex hover:bg-white/[0.02] -mx-4 px-4 transition-colors">
                          <span className="w-10 flex-shrink-0 text-neutral-600 select-none text-right mr-4 text-xs leading-6">
                            {idx + 1}
                          </span>
                          <span className="flex-1 whitespace-pre">{line || '\n'}</span>
                        </div>
                      ))}
                    </code>
                  </pre>
                </div>
              )}
            </div>

            {/* File Info Footer */}
            <div className="flex items-center justify-between px-3 py-2 border-t border-white/[0.04] flex-shrink-0 bg-[#0a0a0a]">
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-neutral-500">
                  {activeFile?.language.toUpperCase()} • {activeFile?.content.split('\n').length} lines
                </span>
              </div>
              <button
                onClick={() => downloadAsZip(codeFiles)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium
                  text-white bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500
                  transition-all shadow-lg shadow-purple-500/20 hover:shadow-purple-500/30"
              >
                <Download className="w-3.5 h-3.5" />
                Download ZIP
              </button>
            </div>
          </div>
        )}

        {/* ─── Report Tab ─── */}
        {activeTab === 'report' && (
          <div className="flex-1 overflow-auto scrollbar-thin">
            <div className="p-4 space-y-5">
              {/* Report Header */}
              <div className="text-center pb-4 border-b border-white/[0.06]">
                <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
                  <FileBarChart className="w-5 h-5 text-purple-400" />
                  Project Report
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  Generated on {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
              </div>

              {/* Summary */}
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <p className="text-xs text-neutral-300 leading-relaxed">{report.summary}</p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-5 gap-2">
                {report.stats.map((stat, i) => (
                  <div key={i} className="text-center p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                    <div className="text-lg font-bold text-purple-400">{stat.value}</div>
                    <div className="text-[10px] text-neutral-500 mt-0.5 uppercase tracking-wider">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Language Breakdown */}
              <div>
                <h3 className="text-xs font-semibold text-neutral-300 mb-2 uppercase tracking-wider">Language Breakdown</h3>
                <div className="flex h-2 rounded-full overflow-hidden bg-white/[0.04] mb-3">
                  {report.languages.map((lang, i) => {
                    const colors = ['bg-purple-500', 'bg-cyan-500', 'bg-amber-500', 'bg-emerald-500', 'bg-red-500']
                    return (
                      <div
                        key={i}
                        className={`h-full ${colors[i % colors.length]}`}
                        style={{ width: `${lang.percentage}%` }}
                      />
                    )
                  })}
                </div>
                <div className="flex flex-wrap gap-3">
                  {report.languages.map((lang, i) => {
                    const colors = ['bg-purple-500', 'bg-cyan-500', 'bg-amber-500', 'bg-emerald-500', 'bg-red-500']
                    return (
                      <div key={i} className="flex items-center gap-1.5 text-xs text-neutral-400">
                        <div className={`w-2.5 h-2.5 rounded-full ${colors[i % colors.length]}`} />
                        {lang.name} — {lang.lines} lines ({lang.percentage}%)
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Components */}
              <div>
                <h3 className="text-xs font-semibold text-neutral-300 mb-2 uppercase tracking-wider">Identified Components</h3>
                <div className="flex flex-wrap gap-1.5">
                  {report.components.map((component, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-xs text-purple-300">
                      {component}
                    </span>
                  ))}
                </div>
              </div>

              {/* Accessibility */}
              <div>
                <h3 className="text-xs font-semibold text-neutral-300 mb-2 uppercase tracking-wider">Accessibility Audit</h3>
                <div className="space-y-1.5">
                  {report.accessibility.map((item, i) => (
                    <div key={i} className="text-xs text-neutral-400 p-2 rounded-lg bg-white/[0.02]">
                      {item}
                    </div>
                  ))}
                </div>
              </div>

              {/* Performance */}
              <div>
                <h3 className="text-xs font-semibold text-neutral-300 mb-2 uppercase tracking-wider">Performance Notes</h3>
                <div className="space-y-1.5">
                  {report.performance.map((item, i) => (
                    <div key={i} className="text-xs text-neutral-400 p-2 rounded-lg bg-white/[0.02]">
                      {item}
                    </div>
                  ))}
                </div>
              </div>

              {/* Download PDF Button */}
              <div className="pt-3 border-t border-white/[0.06]">
                <button
                  onClick={() => downloadReportPDF(codeFiles)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium
                    text-white bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500
                    transition-all shadow-lg shadow-purple-500/20 hover:shadow-purple-500/30"
                >
                  <Printer className="w-4 h-4" />
                  Download Report as PDF
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
