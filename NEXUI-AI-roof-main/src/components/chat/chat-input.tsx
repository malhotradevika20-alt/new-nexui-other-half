'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send, Paperclip, Mic, MicOff, ImagePlus, X, Square, Loader2, Code2
} from 'lucide-react'
import type { ChatMode } from '@/lib/ai-engine'

type InputTab = 'text' | 'code'

interface ChatInputProps {
  onSendMessage: (message: string, attachments?: File[]) => void
  onStopGeneration: () => void
  isGenerating: boolean
  disabled?: boolean
  activeMode?: ChatMode
}

function formatTime(s: number) {
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/')
}

export function ChatInput({ onSendMessage, onStopGeneration, isGenerating, disabled }: ChatInputProps) {
  const [message, setMessage] = useState('')
  const [inputTab, setInputTab] = useState<InputTab>('text')
  const [attachments, setAttachments] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<Map<number, string>>(new Map())
  const [isRecording, setIsRecording] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current
    if (textarea) {
      textarea.style.height = 'auto'
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`
    }
  }, [message])

  // Focus textarea on mount
  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  // Generate image previews when attachments change
  useEffect(() => {
    const newPreviews = new Map<number, string>()
    const promises: Promise<void>[] = []

    attachments.forEach((file, idx) => {
      if (isImageFile(file)) {
        const promise = new Promise<void>((resolve) => {
          const reader = new FileReader()
          reader.onload = (e) => {
            newPreviews.set(idx, e.target?.result as string)
            resolve()
          }
          reader.onerror = () => resolve()
          reader.readAsDataURL(file)
        })
        promises.push(promise)
      }
    })

    Promise.all(promises).then(() => {
      setImagePreviews(new Map(newPreviews))
    })

    // Cleanup old object URLs
    return () => {
      imagePreviews.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachments])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      if (speechRecRef.current) try { speechRecRef.current.abort() } catch {}
      if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop()
      streamRef.current?.getTracks().forEach(t => t.stop())
    }
  }, [])

  const handleSend = useCallback(() => {
    if (!message.trim() && attachments.length === 0) return
    if (isGenerating) return
    onSendMessage(message.trim(), attachments.length > 0 ? attachments : undefined)
    setMessage('')
    setAttachments([])
    setImagePreviews(new Map())
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }, [message, attachments, isGenerating, onSendMessage])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // ─── Paste Handler (images from clipboard) ────────────────────
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items
    if (!items) return

    const imageFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          // Give it a meaningful name
          const ext = item.type.split('/')[1] || 'png'
          const namedFile = new File([file], `pasted-image-${Date.now()}.${ext}`, { type: file.type })
          imageFiles.push(namedFile)
        }
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault()
      setAttachments(prev => [...prev, ...imageFiles])
    }
  }, [])

  // ─── Drag & Drop Handler ──────────────────────────────────────
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    // Only reset if leaving the drop zone entirely
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget as Node)) {
      setIsDragging(false)
    }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) {
      setAttachments(prev => [...prev, ...files])
    }
  }, [])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAttachments(prev => [...prev, ...Array.from(e.target.files!)])
    }
    // Reset input so the same file can be selected again
    e.target.value = ''
  }

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAttachments(prev => [...prev, ...Array.from(e.target.files!)])
    }
    e.target.value = ''
  }

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index))
  }

  // ─── Voice Recording ──────────────────────────────────────────
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true }
      })
      streamRef.current = stream

      // MediaRecorder for server-side transcription
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus' : 'audio/webm'
      const recorder = new MediaRecorder(stream, { mimeType })
      audioChunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }
      recorder.start(250)
      mediaRecorderRef.current = recorder

      // Web Speech API for real-time interim results
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SR) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recognition: any = new (SR as any)()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.lang = 'en-US'
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (event: any) => {
          let interim = ''
          let final = ''
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const t = event.results[i][0].transcript
            if (event.results[i].isFinal) {
              final += t
            } else {
              interim += t
            }
          }
          setInterimTranscript(interim)
          if (final) {
            setMessage(prev => (prev.trim() ? prev.trim() + ' ' : '') + final.trim())
          }
        }
        recognition.onerror = () => {}
        try { recognition.start(); speechRecRef.current = recognition } catch {}
      }

      // Timer
      setRecordingTime(0)
      recordingTimerRef.current = setInterval(() => setRecordingTime(p => p + 1), 1000)
      setIsRecording(true)
    } catch (err) {
      console.error('Microphone access denied:', err)
    }
  }, [])

  const stopRecording = useCallback(async () => {
    setIsRecording(false)
    setInterimTranscript('')

    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }

    if (speechRecRef.current) {
      try { speechRecRef.current.stop() } catch {}
      speechRecRef.current = null
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        mediaRecorderRef.current!.onstop = async () => {
          streamRef.current?.getTracks().forEach(t => t.stop())
          streamRef.current = null

          if (audioChunksRef.current.length > 0) {
            setIsTranscribing(true)
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
            try {
              const formData = new FormData()
              formData.append('audio', audioBlob, 'recording.webm')
              const res = await fetch('/api/transcribe', { method: 'POST', body: formData })
              if (res.ok) {
                const data = await res.json()
                if (data.transcript?.trim()) {
                  setMessage(prev => (prev.trim() ? prev.trim() + ' ' : '') + data.transcript.trim())
                }
              }
            } catch (err) {
              console.error('Transcription failed:', err)
            } finally {
              setIsTranscribing(false)
            }
          }
          mediaRecorderRef.current = null
          setRecordingTime(0)
          resolve()
        }
        mediaRecorderRef.current!.stop()
      })
    } else {
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      setRecordingTime(0)
    }
  }, [])

  const toggleRecording = useCallback(() => {
    if (isRecording) stopRecording()
    else startRecording()
  }, [isRecording, startRecording, stopRecording])

  return (
    <div
      ref={dropZoneRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex-shrink-0 border-t border-white/[0.04] bg-gradient-to-t from-black via-black/95 to-transparent pt-4 pb-4 px-4 relative"
    >
      {/* Drag overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm border-2 border-dashed border-purple-500/50 rounded-2xl m-2"
          >
            <div className="text-center">
              <ImagePlus className="w-10 h-10 text-purple-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-purple-300">Drop images or files here</p>
              <p className="text-xs text-neutral-500 mt-1">Supports images, code files, and documents</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-4xl mx-auto">
        {/* Attachments Preview — Enhanced with image thumbnails */}
        <AnimatePresence>
          {attachments.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="flex flex-wrap gap-2 mb-3"
            >
              {attachments.map((file, idx) => {
                const preview = imagePreviews.get(idx)
                const isImage = isImageFile(file)

                return (
                  <motion.div
                    key={`${file.name}-${idx}`}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.8, opacity: 0 }}
                    className={`relative group/att rounded-xl border border-white/[0.08] overflow-hidden ${
                      isImage && preview
                        ? 'w-24 h-24 bg-black'
                        : 'flex items-center gap-2 px-3 py-2 bg-white/[0.04]'
                    }`}
                  >
                    {/* Image thumbnail */}
                    {isImage && preview ? (
                      <>
                        <img
                          src={preview}
                          alt={file.name}
                          className="w-full h-full object-cover"
                        />
                        {/* Overlay with filename */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover/att:opacity-100 transition-opacity flex items-end p-1.5">
                          <span className="text-[9px] text-white/80 truncate w-full">{file.name}</span>
                        </div>
                        {/* Remove button */}
                        <button
                          onClick={() => removeAttachment(idx)}
                          className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white/80 hover:text-white hover:bg-red-500/80 transition-all opacity-0 group-hover/att:opacity-100"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-sm">📎</span>
                        <span className="text-xs text-neutral-300 max-w-[120px] truncate">{file.name}</span>
                        <span className="text-[10px] text-neutral-600">{(file.size / 1024).toFixed(0)}KB</span>
                        <button onClick={() => removeAttachment(idx)}
                          className="p-0.5 rounded hover:bg-white/10 text-neutral-500 hover:text-white transition-colors">
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </motion.div>
                )
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Recording Overlay ──────────────────────────────── */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-3 rounded-2xl border border-red-500/20 bg-red-500/[0.04] backdrop-blur-sm px-4 py-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {/* Pulsing red dot */}
                  <div className="relative">
                    <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                    <div className="absolute inset-0 w-3 h-3 rounded-full bg-red-500/50 animate-ping" />
                  </div>
                  <span className="text-xs font-medium text-red-400">Recording</span>
                  <span className="text-xs font-mono text-neutral-400">{formatTime(recordingTime)}</span>
                </div>

                {/* Waveform animation */}
                <div className="flex items-center gap-[3px] h-6 mx-4">
                  {Array.from({ length: 16 }).map((_, i) => (
                    <motion.div
                      key={i}
                      animate={{
                        height: [4, ((i * 7) % 20) + 4, 4],
                      }}
                      transition={{
                        duration: 0.4 + ((i * 3) % 4) * 0.1,
                        repeat: Infinity,
                        repeatType: 'reverse',
                        delay: i * 0.05,
                      }}
                      className="w-[2px] rounded-full bg-gradient-to-t from-red-500/60 to-red-400"
                    />
                  ))}
                </div>

                <button
                  onClick={stopRecording}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium
                    bg-red-500/15 text-red-400 hover:bg-red-500/25 hover:text-red-300 transition-all"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </button>
              </div>

              {/* Interim transcript */}
              {interimTranscript && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-2 pt-2 border-t border-red-500/10"
                >
                  <p className="text-xs text-neutral-400 italic truncate">
                    <span className="text-neutral-600 mr-1">Hearing:</span>
                    {interimTranscript}
                  </p>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Transcribing State ────────────────────────────── */}
        <AnimatePresence>
          {isTranscribing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-3 rounded-2xl border border-purple-500/20 bg-purple-500/[0.04] px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
                <span className="text-xs font-medium text-purple-300">Transcribing your voice...</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Text / Code Toggle Tabs */}
        <div className="flex items-center gap-1 mb-3">
          <button
            onClick={() => setInputTab('text')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all
              ${inputTab === 'text'
                ? 'bg-purple-500/15 text-purple-300 border border-purple-500/25'
                : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
          >
            Text
          </button>
          <button
            onClick={() => setInputTab('code')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all
              ${inputTab === 'code'
                ? 'bg-purple-500/15 text-purple-300 border border-purple-500/25'
                : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
          >
            Code
          </button>
        </div>

        {/* Main Input Area */}
        <div className={`relative rounded-2xl border transition-all duration-300
          ${isDragging
            ? 'border-purple-500/50 bg-purple-500/[0.04] shadow-lg shadow-purple-500/10'
            : isFocused
              ? 'border-purple-500/30 bg-white/[0.04] shadow-lg shadow-purple-500/5'
              : 'border-white/[0.08] bg-white/[0.02]'}`}
        >
          <div className="flex items-end gap-2 px-4 py-3">
            {/* Left Actions */}
            <div className="flex items-center gap-1 pb-0.5">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileSelect}
              />
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={handleImageSelect}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                title="Attach files"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                onClick={() => imageInputRef.current?.click()}
                className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all"
                title="Upload image"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                onClick={() => setInputTab(inputTab === 'code' ? 'text' : 'code')}
                className={`p-1.5 rounded-lg transition-all ${inputTab === 'code' ? 'text-purple-400 bg-purple-500/10' : 'text-neutral-500 hover:text-white hover:bg-white/[0.06]'}`}
                title="Code mode"
              >
                <Code2 className="w-4 h-4" />
              </button>
            </div>

            {/* Textarea */}
            <div className="relative flex-1 min-w-0">
              <textarea
                ref={textareaRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onPaste={handlePaste}
                placeholder={isTranscribing ? 'Transcribing...' : attachments.some(isImageFile) ? 'Describe what to do with the image...' : 'Describe what you want to build...'}
                rows={1}
                disabled={disabled}
                className="w-full resize-none bg-transparent text-sm text-white placeholder:text-neutral-500
                  focus:outline-none leading-6 max-h-[200px] scrollbar-thin py-0.5"
              />
              {isRecording && interimTranscript && (
                <div className="absolute inset-0 pointer-events-none py-0.5 px-0 text-sm text-neutral-500 leading-6 whitespace-pre-wrap flex items-start">
                  <span className="invisible">{message}{message.trim() ? ' ' : ''}</span>
                  <span className="animate-pulse">{interimTranscript}</span>
                </div>
              )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1 pb-0.5">
              {/* Voice Input Button */}
              <button
                onClick={toggleRecording}
                disabled={isTranscribing}
                className={`relative p-1.5 rounded-lg transition-all ${
                  isRecording
                    ? 'text-red-400 bg-red-500/15 shadow-lg shadow-red-500/10'
                    : isTranscribing
                    ? 'text-purple-400 bg-purple-500/10 cursor-wait'
                    : 'text-neutral-500 hover:text-white hover:bg-white/[0.06]'}`}
                title={isRecording ? 'Stop recording' : isTranscribing ? 'Transcribing...' : 'Voice input'}
              >
                {isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isRecording ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  </>
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              {isGenerating ? (
                <button
                  onClick={onStopGeneration}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all"
                  title="Stop generating"
                >
                  <Square className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={!message.trim() && attachments.length === 0}
                  className={`p-2 rounded-xl transition-all duration-300 ${
                    message.trim() || attachments.length > 0
                      ? 'bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white shadow-lg shadow-purple-500/20 hover:shadow-purple-500/30 hover:scale-105'
                      : 'bg-white/[0.06] text-neutral-600 cursor-not-allowed'}`}
                  title="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between mt-2 px-1">
          <p className="text-[10px] text-neutral-600">
            NEXUI AI can make mistakes. Consider checking important information.
          </p>
          <p className="text-[10px] text-neutral-600">
            Paste images with Ctrl+V • Drag & drop supported
          </p>
        </div>
      </div>
    </div>
  )
}
