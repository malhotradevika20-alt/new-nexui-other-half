'use client'

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, Eye, EyeOff, ChevronDown } from 'lucide-react'
import { ChatSidebar } from '@/components/chat/chat-sidebar'
import { ChatMessages } from '@/components/chat/chat-messages'
import { ChatInput } from '@/components/chat/chat-input'
import { ChatSettings } from '@/components/chat/chat-settings'
import { ChatPreview, extractCodeFiles } from '@/components/chat/chat-preview'
import {
  AI_MODELS, DEFAULT_SETTINGS, MODE_PROMPTS, streamResponse, generateChatTitle, generateId
} from '@/lib/ai-engine'
import type { ChatMessage, ChatSession, AISettings, ChatMode } from '@/lib/ai-engine'

// ─── LocalStorage Helpers ───────────────────────────────────────
function loadSessions(): ChatSession[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem('nexui-sessions')
    if (!raw) return []
    const parsed = JSON.parse(raw) as ChatSession[]
    return parsed.map((s: ChatSession) => ({
      ...s,
      createdAt: new Date(s.createdAt),
      updatedAt: new Date(s.updatedAt),
      messages: s.messages.map(m => ({ ...m, timestamp: new Date(m.timestamp) })),
    }))
  } catch { return [] }
}

function saveSessions(sessions: ChatSession[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem('nexui-sessions', JSON.stringify(sessions))
}

function loadSettings(): AISettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS
  try {
    const raw = localStorage.getItem('nexui-settings')
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS
  } catch { return DEFAULT_SETTINGS }
}

function saveSettings(settings: AISettings) {
  if (typeof window === 'undefined') return
  localStorage.setItem('nexui-settings', JSON.stringify(settings))
}

function loadModel(): string {
  if (typeof window === 'undefined') return 'gemini-2.5-flash'
  return localStorage.getItem('nexui-model') || 'gemini-2.5-flash'
}

function saveModel(model: string) {
  if (typeof window === 'undefined') return
  localStorage.setItem('nexui-model', model)
}

// ─── Main Chat Page ─────────────────────────────────────────────
export default function ChatPage() {
  // State
  const [mounted, setMounted] = useState(false)
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [settings, setSettings] = useState<AISettings>(DEFAULT_SETTINGS)
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewExpanded, setPreviewExpanded] = useState(false)
  const [activeMode, setActiveMode] = useState<ChatMode>('chat')
  const abortRef = useRef<AbortController | null>(null)

  // Hydration
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessions(loadSessions())
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(loadSettings())
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedModel(loadModel())
    setMounted(true)
  }, [])

  // Persist state changes
  useEffect(() => { saveSessions(sessions) }, [sessions])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => { saveModel(selectedModel) }, [selectedModel])

  // Get active session
  const activeSession = sessions.find(s => s.id === activeSessionId) || null
  const activeMessages = activeSession?.messages || []

  // Extract code files for preview
  const codeFiles = useMemo(() => extractCodeFiles(activeMessages), [activeMessages])
  const hasCode = codeFiles.length > 0
  const prevHasCodeRef = useRef(false)

  // Auto-open preview when code is first detected
  useEffect(() => {
    if (hasCode && !prevHasCodeRef.current) {
      setPreviewOpen(true)
    }
    prevHasCodeRef.current = hasCode
  }, [hasCode])

  // ─── Session Actions ──────────────────────────────────────────
  const createNewChat = useCallback(() => {
    const newSession: ChatSession = {
      id: generateId(),
      title: 'New Chat',
      messages: [],
      model: selectedModel,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    setSessions(prev => [newSession, ...prev])
    setActiveSessionId(newSession.id)
  }, [selectedModel])

  const selectSession = useCallback((id: string) => {
    setActiveSessionId(id)
  }, [])

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id))
    if (activeSessionId === id) {
      setActiveSessionId(null)
    }
  }, [activeSessionId])

  const pinSession = useCallback((id: string) => {
    setSessions(prev => prev.map(s =>
      s.id === id ? { ...s, pinned: !s.pinned } : s
    ))
  }, [])

  // ─── Message Handling ─────────────────────────────────────────
  const sendMessage = useCallback(async (content: string, files?: File[]) => {
    let sessionId = activeSessionId
    let currentSessions = sessions

    // Create session if none active
    if (!sessionId) {
      const newSession: ChatSession = {
        id: generateId(),
        title: generateChatTitle(content),
        messages: [],
        model: selectedModel,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      currentSessions = [newSession, ...sessions]
      sessionId = newSession.id
      setSessions(currentSessions)
      setActiveSessionId(sessionId)
    }

    // Convert image files to base64 for multimodal AI
    let imageBase64: string | undefined
    const imageDataUrls: string[] = []
    if (files && files.length > 0) {
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.readAsDataURL(file)
          })
          imageDataUrls.push(base64)
          if (!imageBase64) {
            imageBase64 = base64
          }
        }
      }
    }

    // Create user message
    const userMessage: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: imageDataUrls.length > 0
        ? content + imageDataUrls.map(url => `\n\n![attached image](${url})`).join('')
        : content,
      timestamp: new Date(),
      attachments: files?.map(f => ({
        name: f.name,
        type: f.type,
        size: `${(f.size / 1024).toFixed(0)}KB`,
      })),
    }

    // Create placeholder assistant message
    const assistantMessage: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      model: AI_MODELS.find(m => m.id === selectedModel)?.name || selectedModel,
      isStreaming: true,
    }

    // Update session with user message + placeholder
    const updatedTitle = currentSessions.find(s => s.id === sessionId)?.title === 'New Chat'
      ? generateChatTitle(content)
      : currentSessions.find(s => s.id === sessionId)?.title || 'New Chat'

    setSessions(prev => prev.map(s =>
      s.id === sessionId
        ? {
            ...s,
            title: updatedTitle,
            messages: [...s.messages, userMessage, assistantMessage],
            updatedAt: new Date(),
          }
        : s
    ))

    // Build system prompt with mode prefix
    const modePrefix = MODE_PROMPTS[activeMode] || ''
    const systemPrompt = modePrefix + (settings.systemPrompt || DEFAULT_SETTINGS.systemPrompt)

    // Stream response from server API
    setIsGenerating(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: content,
          image: imageBase64,
          model: selectedModel,
          mode: activeMode,
          settings: {
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            topP: settings.topP,
            frequencyPenalty: settings.frequencyPenalty,
            presencePenalty: settings.presencePenalty,
            systemPrompt: systemPrompt,
          },
          history: activeMessages.map(m => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      })

      if (!response.ok) throw new Error(`API error: ${response.status}`)
      if (!response.body) throw new Error('No response body')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let fullContent = ''
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed || !trimmed.startsWith('data: ')) continue

          try {
            const data = JSON.parse(trimmed.slice(6))
            if (data.done) break

            const type = data.type || 'text'
            fullContent += data.content
            const currentContent = fullContent

            // Auto-open preview during stream if code or raw HTML is detected
            if (!previewOpen && (fullContent.includes('```') || fullContent.includes('<div ') || fullContent.includes('<html'))) {
              setPreviewOpen(true)
            }

            setSessions(prev => prev.map(s =>
              s.id === sessionId
                ? {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === assistantMessage.id
                        ? { ...m, content: currentContent, type: type as ChatMessage['type'] }
                        : m
                    ),
                  }
                : s
            ))
          } catch (err) {
            console.error('Error parsing SSE line:', err, trimmed)
          }
        }
      }

      // Mark streaming complete
      setSessions(prev => prev.map(s =>
        s.id === sessionId
          ? {
              ...s,
              messages: s.messages.map(m =>
                m.id === assistantMessage.id
                  ? { ...m, isStreaming: false }
                  : m
              ),
            }
          : s
      ))
    } catch (err) {
      if (!(err instanceof DOMException && (err as DOMException).name === 'AbortError')) {
        try {
          let fullContent = ''
          const stream = streamResponse(content, settings, controller.signal)
          for await (const char of stream) {
            fullContent += char
            const currentContent = fullContent
            setSessions(prev => prev.map(s =>
              s.id === sessionId
                ? {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === assistantMessage.id
                        ? { ...m, content: currentContent }
                        : m
                    ),
                  }
                : s
            ))
          }
        } catch {
          // Also failed
        }
      }
      setSessions(prev => prev.map(s =>
        s.id === sessionId
          ? {
              ...s,
              messages: s.messages.map(m =>
                m.id === assistantMessage.id
                  ? { ...m, isStreaming: false }
                  : m
              ),
            }
          : s
      ))
    } finally {
      setIsGenerating(false)
      abortRef.current = null
    }
  }, [activeSessionId, sessions, selectedModel, settings, activeMessages, activeMode])

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort()
    setIsGenerating(false)
    setSessions(prev => prev.map(s =>
      s.id === activeSessionId
        ? {
            ...s,
            messages: s.messages.map(m =>
              m.isStreaming ? { ...m, isStreaming: false } : m
            ),
          }
        : s
    ))
  }, [activeSessionId])

  const regenerateMessage = useCallback(async (messageId: string) => {
    if (!activeSession) return
    const msgIndex = activeSession.messages.findIndex(m => m.id === messageId)
    if (msgIndex < 1) return
    const userMessage = activeSession.messages[msgIndex - 1]
    if (userMessage.role !== 'user') return

    setSessions(prev => prev.map(s =>
      s.id === activeSessionId
        ? { ...s, messages: s.messages.filter(m => m.id !== messageId) }
        : s
    ))

    await sendMessage(userMessage.content)
  }, [activeSession, activeSessionId, sendMessage])

  // ─── Settings Actions ─────────────────────────────────────────
  const handleClearAllChats = useCallback(() => {
    if (typeof window !== 'undefined' && window.confirm('Delete all conversations? This cannot be undone.')) {
      setSessions([])
      setActiveSessionId(null)
    }
  }, [])

  const handleExportChats = useCallback(() => {
    const data = JSON.stringify(sessions, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nexui-chats-${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [sessions])

  // ─── Suggestion Handler ───────────────────────────────────────
  const handleSuggestionClick = useCallback((suggestion: string) => {
    sendMessage(suggestion)
  }, [sendMessage])

  if (!mounted) {
    return <div className="h-screen w-full bg-black flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 border-white/10 border-t-purple-500 animate-spin" />
    </div>
  }

  return (
    <div className="flex h-screen bg-black overflow-hidden">
      {/* Sidebar */}
      <ChatSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        onNewChat={createNewChat}
        onSelectSession={selectSession}
        onDeleteSession={deleteSession}
        onPinSession={pinSession}
        onOpenSettings={() => setSettingsOpen(true)}
        activeMode={activeMode}
        onSetMode={setActiveMode}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04] flex-shrink-0 bg-black/50 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            {/* Mobile menu toggle */}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="lg:hidden p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-all"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-white">Chat</span>
            {/* Model Dropdown */}
            <div className="hidden md:flex items-center ml-2 relative group">
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all bg-purple-500/15 text-purple-300 border border-purple-500/25"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" />
                {AI_MODELS.find(m => m.id === selectedModel)?.name || 'Select Model'}
                <ChevronDown className="w-3.5 h-3.5 ml-1 opacity-50 group-hover:opacity-100 transition-opacity" />
              </button>
              
              {/* Dropdown Menu */}
              <div className="absolute top-full left-0 mt-2 w-48 py-1.5 rounded-xl bg-neutral-900 border border-white/[0.08] shadow-xl shadow-black/50 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                {AI_MODELS.map(m => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedModel(m.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-[11px] font-medium transition-all
                      ${selectedModel === m.id
                        ? 'text-purple-300 bg-white/[0.04]'
                        : 'text-neutral-400 hover:text-white hover:bg-white/[0.02]'}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${selectedModel === m.id ? 'bg-emerald-400' : 'bg-transparent'}`} />
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeSession && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.03]"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[11px] text-neutral-500">
                  {activeSession.messages.length} messages
                </span>
              </motion.div>
            )}
            {/* Preview Toggle — Always visible */}
            <button
              onClick={() => setPreviewOpen(!previewOpen)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${previewOpen
                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/25'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.06] border border-transparent'}`}
              title={previewOpen ? 'Hide Preview' : 'Show Preview'}
            >
              {previewOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>Preview</span>
              {hasCode && (
                <span className="text-[10px] px-1 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                  {codeFiles.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <ChatMessages
          messages={activeMessages}
          isTyping={isGenerating && activeMessages.length > 0 && !activeMessages[activeMessages.length - 1]?.content}
          onRegenerate={regenerateMessage}
          onSuggestionClick={handleSuggestionClick}
        />

        {/* Input Area */}
        <ChatInput
          onSendMessage={sendMessage}
          onStopGeneration={stopGeneration}
          isGenerating={isGenerating}
          activeMode={activeMode}
        />
      </div>

      {/* Preview Panel */}
      <ChatPreview
        isOpen={previewOpen}
        onClose={() => { setPreviewOpen(false); setPreviewExpanded(false) }}
        codeFiles={codeFiles}
        isExpanded={previewExpanded}
        onToggleExpand={() => setPreviewExpanded(!previewExpanded)}
      />

      {/* Settings Panel */}
      <ChatSettings
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        onClearAllChats={handleClearAllChats}
        onExportChats={handleExportChats}
      />
    </div>
  )
}
