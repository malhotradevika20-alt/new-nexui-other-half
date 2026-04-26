'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Copy, Check, RotateCcw, ThumbsUp, ThumbsDown,
  User, Sparkles, ChevronDown, ChevronRight
} from 'lucide-react'
import type { ChatMessage } from '@/lib/ai-engine'

// ─── Simple Markdown-like Renderer ──────────────────────────────
function parseMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i]

    // Agent Logs (🤖, 📝, 🎨, 💻)
    const agentMatch = line.match(/^([🤖📝🎨💻])\s+(.+)$/)
    if (agentMatch) {
      const icon = agentMatch[1]
      const text = agentMatch[2]
      elements.push(
        <motion.div
          key={key++}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-3 py-2 px-3 my-1 rounded-lg bg-white/[0.03] border border-white/[0.05] group"
        >
          <span className="text-lg animate-pulse">{icon}</span>
          <span className="text-xs font-medium text-neutral-300 group-hover:text-white transition-colors">{text}</span>
          <div className="ml-auto w-1 h-1 rounded-full bg-cyan-500 animate-ping" />
        </motion.div>
      )
      i++; continue
    }

    // Thinking blocks
    if (line.startsWith('<thinking>') || line === '<think>') {
      const thinkLines: string[] = []
      const startText = line.replace(/<(?:think|thinking)>/, '').trim()
      if (startText) thinkLines.push(startText)
      
      i++
      while (i < lines.length && !lines[i].includes('</thinking>') && !lines[i].includes('</think>')) {
        thinkLines.push(lines[i])
        i++
      }
      
      if (i < lines.length) {
        const endText = lines[i].replace(/<\/(?:think|thinking)>/, '').trim()
        if (endText) thinkLines.push(endText)
        i++ 
      }
      
      elements.push(
        <ThinkingBlock key={key++} content={thinkLines.join('\n')} />
      )
      continue
    }

    // Code blocks
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      i++ // skip closing ```
      elements.push(
        <CodeBlock key={key++} code={codeLines.join('\n')} language={lang} />
      )
      continue
    }

    // Images: ![alt](url) or ![alt](data:image/...)
    const imageMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (imageMatch) {
      const alt = imageMatch[1] || 'Generated Image'
      const src = imageMatch[2]
      const isBase64 = src.startsWith('data:')
      elements.push(
        <div key={key++} className="my-4 rounded-xl overflow-hidden border border-white/[0.08] bg-white/[0.02] group">
          {/* Image with loading shimmer */}
          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-r from-white/[0.02] via-white/[0.05] to-white/[0.02] animate-pulse" />
            <img
              src={src}
              alt={alt}
              className="relative w-full max-w-2xl rounded-t-xl"
              loading="lazy"
              onLoad={(e) => {
                const parent = (e.target as HTMLImageElement).parentElement
                if (parent) {
                  const shimmer = parent.querySelector('div')
                  if (shimmer) shimmer.style.display = 'none'
                }
              }}
              onError={(e) => {
                const img = e.target as HTMLImageElement
                img.style.display = 'none'
                const parent = img.parentElement
                if (parent) {
                  parent.innerHTML = '<div class="flex items-center justify-center h-48 text-neutral-500 text-sm">⚠️ Image failed to load</div>'
                }
              }}
            />
          </div>
          {/* Footer with actions */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-white/[0.02] border-t border-white/[0.06]">
            <span className="text-xs text-neutral-500 truncate max-w-[200px]">🖼️ {alt}</span>
            <div className="flex items-center gap-3">
              {isBase64 && (
                <a
                  href={src}
                  download={`nexui-image-${Date.now()}.png`}
                  className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
                >
                  ⬇ Download
                </a>
              )}
              {!isBase64 && (
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-purple-400 hover:text-purple-300 transition-colors font-medium"
                >
                  Open full size ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )
      i++; continue
    }

    // Headers
    if (line.startsWith('### ')) {
      elements.push(<h3 key={key++} className="text-base font-semibold text-white mt-5 mb-2">{renderInline(line.slice(4))}</h3>)
      i++; continue
    }
    if (line.startsWith('## ')) {
      elements.push(<h2 key={key++} className="text-lg font-bold text-white mt-6 mb-2">{renderInline(line.slice(3))}</h2>)
      i++; continue
    }
    if (line.startsWith('# ')) {
      elements.push(<h1 key={key++} className="text-xl font-bold text-white mt-6 mb-3">{renderInline(line.slice(2))}</h1>)
      i++; continue
    }

    // Horizontal rule
    if (line.trim() === '---' || line.trim() === '***') {
      elements.push(<hr key={key++} className="border-white/10 my-4" />)
      i++; continue
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const quoteLines: string[] = [line.slice(2)]
      i++
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2))
        i++
      }
      elements.push(
        <blockquote key={key++} className="border-l-2 border-purple-500/50 pl-4 py-1 my-3 text-neutral-300 bg-purple-500/[0.03] rounded-r-lg">
          {quoteLines.map((ql, idx) => <span key={idx}>{renderInline(ql)}{idx < quoteLines.length - 1 && <br />}</span>)}
        </blockquote>
      )
      continue
    }

    // Table
    if (line.includes('|') && i + 1 < lines.length && lines[i + 1]?.includes('---')) {
      const headers = line.split('|').filter(c => c.trim()).map(c => c.trim())
      i += 2 // skip header and separator
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|')) {
        rows.push(lines[i].split('|').filter(c => c.trim()).map(c => c.trim()))
        i++
      }
      elements.push(
        <div key={key++} className="my-4 overflow-x-auto rounded-xl border border-white/[0.06]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-white/[0.04]">
                {headers.map((h, idx) => (
                  <th key={idx} className="px-4 py-2.5 text-left font-semibold text-neutral-200 border-b border-white/[0.06]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-white/[0.03] last:border-0 hover:bg-white/[0.02] transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2 text-neutral-400">{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // Unordered list
    if (line.match(/^[-*]\s/)) {
      const items: string[] = [line.replace(/^[-*]\s/, '')]
      i++
      while (i < lines.length && lines[i].match(/^[-*]\s/)) {
        items.push(lines[i].replace(/^[-*]\s/, ''))
        i++
      }
      elements.push(
        <ul key={key++} className="my-2 space-y-1.5 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-neutral-300">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-purple-400/60 flex-shrink-0" />
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      )
      continue
    }

    // Ordered list
    if (line.match(/^\d+\.\s/)) {
      const items: string[] = [line.replace(/^\d+\.\s/, '')]
      i++
      while (i < lines.length && lines[i].match(/^\d+\.\s/)) {
        items.push(lines[i].replace(/^\d+\.\s/, ''))
        i++
      }
      elements.push(
        <ol key={key++} className="my-2 space-y-1.5 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-neutral-300">
              <span className="mt-0.5 text-xs font-bold text-purple-400 w-5 flex-shrink-0">{idx + 1}.</span>
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ol>
      )
      continue
    }

    // Empty line
    if (line.trim() === '') {
      elements.push(<div key={key++} className="h-2" />)
      i++; continue
    }

    // Regular paragraph
    elements.push(<p key={key++} className="text-neutral-300 leading-relaxed my-1">{renderInline(line)}</p>)
    i++
  }

  return elements
}

function renderInline(text: string): React.ReactNode {
  // Process inline formatting: **bold**, *italic*, `code`, [links](url), ~~strike~~
  const parts: React.ReactNode[] = []
  let remaining = text
  let idx = 0

  while (remaining.length > 0) {
    // Bold
    const boldMatch = remaining.match(/\*\*(.+?)\*\*/)
    // Inline code
    const codeMatch = remaining.match(/`([^`]+)`/)
    // Italic
    const italicMatch = remaining.match(/(?<!\*)\*([^*]+)\*(?!\*)/)
    // Link
    const linkMatch = remaining.match(/\[([^\]]+)\]\(([^)]+)\)/)

    // Find earliest match
    const matches = [
      boldMatch && { type: 'bold', match: boldMatch },
      codeMatch && { type: 'code', match: codeMatch },
      italicMatch && { type: 'italic', match: italicMatch },
      linkMatch && { type: 'link', match: linkMatch },
    ].filter(Boolean).sort((a, b) => (a!.match.index || 0) - (b!.match.index || 0))

    if (matches.length === 0) {
      parts.push(remaining)
      break
    }

    const first = matches[0]!
    const matchIndex = first.match.index || 0

    // Add text before match
    if (matchIndex > 0) {
      parts.push(remaining.slice(0, matchIndex))
    }

    if (first.type === 'bold') {
      parts.push(<strong key={idx++} className="font-semibold text-white">{first.match[1]}</strong>)
    } else if (first.type === 'code') {
      parts.push(
        <code key={idx++} className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-purple-300 text-[13px] font-mono">
          {first.match[1]}
        </code>
      )
    } else if (first.type === 'italic') {
      parts.push(<em key={idx++} className="italic text-neutral-200">{first.match[1]}</em>)
    } else if (first.type === 'link') {
      parts.push(
        <a key={idx++} href={first.match[2]} className="text-purple-400 hover:text-purple-300 underline underline-offset-2 transition-colors" target="_blank" rel="noopener">
          {first.match[1]}
        </a>
      )
    }

    remaining = remaining.slice(matchIndex + first.match[0].length)
  }

  return parts.length === 1 ? parts[0] : <>{parts}</>
}

// ─── Thinking Block Component ───────────────────────────────────
function ThinkingBlock({ content }: { content: string }) {
  const [collapsed, setCollapsed] = useState(true)
  const lines = content.split('\n')

  return (
    <div className="my-4 rounded-xl border border-purple-500/20 overflow-hidden bg-purple-500/[0.02] group">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center gap-2 px-4 py-2.5 bg-purple-500/[0.05] hover:bg-purple-500/[0.1] border-b border-purple-500/10 transition-colors"
      >
        <span className="text-purple-400">
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
        <Sparkles className="w-4 h-4 text-purple-400" />
        <span className="text-xs font-semibold text-purple-300 tracking-wide">
          Thought Process
        </span>
        <span className="text-[10px] text-purple-400/60 ml-auto">{lines.length} lines</span>
      </button>
      
      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 text-[13px] leading-relaxed text-neutral-400 italic whitespace-pre-wrap font-mono">
              {content}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Code Block Component ───────────────────────────────────────
function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const lines = code.split('\n')

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="my-4 rounded-xl border border-white/[0.08] overflow-hidden bg-[#0d0d0d] group">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-white/[0.03] border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="text-neutral-500 hover:text-white transition-colors"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <span className="text-xs font-medium text-neutral-400 uppercase tracking-wider">
            {language || 'code'}
          </span>
          <span className="text-[10px] text-neutral-600">{lines.length} lines</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs
            text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-all"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      {/* Code */}
      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            <div className="overflow-x-auto">
              <pre className="p-4 text-sm leading-6">
                <code className="text-neutral-300 font-mono">
                  {lines.map((line, idx) => (
                    <div key={idx} className="flex hover:bg-white/[0.02] -mx-4 px-4 transition-colors">
                      <span className="w-8 flex-shrink-0 text-neutral-600 select-none text-right mr-4 text-xs leading-6">
                        {idx + 1}
                      </span>
                      <span className="flex-1">{line || '\n'}</span>
                    </div>
                  ))}
                </code>
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Message Actions ────────────────────────────────────────────
function MessageActions({ message, onRegenerate, onCopy }: {
  message: ChatMessage
  onRegenerate?: () => void
  onCopy: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [liked, setLiked] = useState<boolean | null>(null)

  const handleCopy = () => {
    onCopy()
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-1 mt-2"
    >
      <button onClick={handleCopy}
        className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
        title="Copy message"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
      {message.role === 'assistant' && (
        <>
          <button onClick={onRegenerate}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
            title="Regenerate"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setLiked(liked === true ? null : true)}
            className={`p-1.5 rounded-lg transition-all ${liked === true ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-500 hover:text-white hover:bg-white/[0.06]'}`}
            title="Good response"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setLiked(liked === false ? null : false)}
            className={`p-1.5 rounded-lg transition-all ${liked === false ? 'text-red-400 bg-red-500/10' : 'text-neutral-500 hover:text-white hover:bg-white/[0.06]'}`}
            title="Bad response"
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </motion.div>
  )
}

// ─── Streaming Cursor ───────────────────────────────────────────
function StreamingCursor() {
  return (
    <motion.span
      animate={{ opacity: [1, 0] }}
      transition={{ duration: 0.6, repeat: Infinity, repeatType: 'reverse' }}
      className="inline-block w-2 h-5 bg-purple-400 rounded-sm ml-0.5 align-middle"
    />
  )
}

// ─── Single Message Component ───────────────────────────────────
function MessageBubble({ message, onRegenerate }: {
  message: ChatMessage
  onRegenerate?: () => void
}) {
  const [showActions, setShowActions] = useState(false)
  const isUser = message.role === 'user'

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content)
  }

  const renderedContent = useMemo(() => {
    if (isUser) return null
    return parseMarkdown(message.content)
  }, [message.content, isUser])

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`group flex gap-3 px-4 md:px-0 max-w-4xl mx-auto w-full ${isUser ? 'flex-row-reverse' : ''}`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {/* Avatar */}
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-1
        ${isUser
          ? 'bg-gradient-to-br from-purple-600 to-purple-800'
          : 'bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-white/[0.08]'}`}
      >
        {isUser
          ? <User className="w-4 h-4 text-white" />
          : <Sparkles className="w-4 h-4 text-purple-300" />}
      </div>

      {/* Content */}
      <div className={`flex-1 min-w-0 ${isUser ? 'flex flex-col items-end' : ''}`}>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-neutral-400">
            {isUser ? 'You' : 'NEXUI AI'}
          </span>
          {message.model && !isUser && (
            <span className="text-[10px] text-neutral-600 bg-white/[0.04] px-1.5 py-0.5 rounded-md">
              {message.model}
            </span>
          )}
          {message.type && !isUser && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium uppercase tracking-wider
              ${message.type === 'image' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                message.type === 'code' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                'bg-white/5 text-neutral-400 border border-white/10'}`}
            >
              {message.type}
            </span>
          )}
        </div>

        <div className={`${isUser
          ? 'bg-gradient-to-br from-purple-600/20 to-purple-700/10 border border-purple-500/15 rounded-2xl rounded-tr-md px-4 py-3 max-w-[85%]'
          : 'max-w-full'}`}
        >
          {isUser ? (
            <div className="prose-invert text-sm max-w-none whitespace-pre-wrap">
              {parseMarkdown(message.content)}
            </div>
          ) : (
            <div className="prose-invert text-sm max-w-none">
              {renderedContent}
              {message.isStreaming && <StreamingCursor />}
            </div>
          )}

          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {message.attachments.map((att, idx) => (
                <div key={idx} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs text-neutral-400">
                  📎 {att.name}
                  <span className="text-neutral-600">{att.size}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        {showActions && !message.isStreaming && (
          <MessageActions message={message} onRegenerate={onRegenerate} onCopy={handleCopy} />
        )}
      </div>
    </motion.div>
  )
}

// ─── Typing Indicator ───────────────────────────────────────────
function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3 px-4 md:px-0 max-w-4xl mx-auto w-full"
    >
      <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0
        bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-white/[0.08]">
        <Sparkles className="w-4 h-4 text-purple-300" />
      </div>
      <div className="flex items-center gap-1.5 py-3">
        {[0, 1, 2].map(i => (
          <motion.div
            key={i}
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
            className="w-2 h-2 rounded-full bg-purple-400/60"
          />
        ))}
      </div>
    </motion.div>
  )
}

// ─── Main Messages Component ────────────────────────────────────
interface ChatMessagesProps {
  messages: ChatMessage[]
  isTyping: boolean
  onRegenerate: (messageId: string) => void
  onSuggestionClick?: (suggestion: string) => void
}

export function ChatMessages({ messages, isTyping, onRegenerate, onSuggestionClick }: ChatMessagesProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  return (
    <div className="flex-1 overflow-y-auto py-6 space-y-6 scrollbar-thin">
      {messages.length === 0 && !isTyping && <EmptyState onSuggestionClick={onSuggestionClick} />}
      
      <AnimatePresence>
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            onRegenerate={msg.role === 'assistant' ? () => onRegenerate(msg.id) : undefined}
          />
        ))}
      </AnimatePresence>

      {isTyping && <TypingIndicator />}
      <div ref={bottomRef} />
    </div>
  )
}

// ─── Suggestion Cards ───────────────────────────────────────────
const SUGGESTIONS = [
  { icon: '📱', text: 'Design a modern dashboard UI' },
  { icon: '🎨', text: 'Create a pricing page for a SaaS' },
  { icon: '✨', text: 'Build a beautiful login screen' },
  { icon: '🧩', text: 'Generate a responsive navbar component' },
]

// ─── Empty State ────────────────────────────────────────────────
function EmptyState({ onSuggestionClick }: { onSuggestionClick?: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-4">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative mb-6"
      >
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-purple-500/10 to-cyan-500/10 blur-2xl scale-[2.5]" />
        <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600/15 to-cyan-600/15
          border border-white/[0.06] flex items-center justify-center backdrop-blur-sm">
          <Sparkles className="w-8 h-8 text-purple-400/80" />
        </div>
      </motion.div>

      <motion.h2
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15, duration: 0.4 }}
        className="text-xl font-semibold text-white/90 mb-1.5"
      >
        How can I help you?
      </motion.h2>
      <motion.p
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.25, duration: 0.4 }}
        className="text-[13px] text-neutral-500 text-center max-w-lg mb-8"
      >
        Generate beautiful interfaces, create landing pages, or analyze UI screenshots. Type your prompt below to begin.
      </motion.p>

      <motion.div
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.35, duration: 0.4 }}
        className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl"
      >
        {SUGGESTIONS.map((s, i) => (
          <button
            key={i}
            onClick={() => onSuggestionClick?.(s.text)}
            className="flex items-center gap-3 p-4 rounded-2xl bg-white/[0.02] border border-white/[0.04]
              hover:bg-white/[0.05] hover:border-white/[0.1] hover:scale-[1.02] active:scale-[0.98]
              transition-all duration-300 text-left group"
          >
            <span className="text-xl group-hover:scale-110 transition-transform">{s.icon}</span>
            <span className="text-sm text-neutral-400 group-hover:text-neutral-200 transition-colors">{s.text}</span>
          </button>
        ))}
      </motion.div>
    </div>
  )
}

