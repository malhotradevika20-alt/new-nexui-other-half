'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Sliders,
  RotateCcw, Download, Trash2, Shield, Key, Sparkles, Cpu
} from 'lucide-react'
import { AI_MODELS, DEFAULT_SETTINGS } from '@/lib/ai-engine'
import type { AISettings } from '@/lib/ai-engine'

interface ChatSettingsProps {
  isOpen: boolean
  onClose: () => void
  settings: AISettings
  onUpdateSettings: (settings: AISettings) => void
  selectedModel: string
  onSelectModel: (modelId: string) => void
  onClearAllChats: () => void
  onExportChats: () => void
}

type SettingsTab = 'general' | 'model' | 'data'

export function ChatSettings({
  isOpen, onClose, settings, onUpdateSettings,
  selectedModel, onSelectModel, onClearAllChats, onExportChats
}: ChatSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general')

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'general', label: 'General', icon: Sliders },
    { id: 'model', label: 'Model', icon: Cpu },
    { id: 'data', label: 'Data', icon: Shield },
  ]

  const updateSetting = <K extends keyof AISettings>(key: K, value: AISettings[K]) => {
    onUpdateSettings({ ...settings, [key]: value })
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />

          {/* Panel */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-[#0a0a0a] border-l border-white/[0.06]
              z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-white/[0.06] flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600/20 to-cyan-600/20
                  border border-white/[0.08] flex items-center justify-center">
                  <Sliders className="w-4.5 h-4.5 text-purple-300" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Settings</h2>
                  <p className="text-xs text-neutral-500">Customize your AI experience</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 px-5 py-3 border-b border-white/[0.04] flex-shrink-0 overflow-x-auto">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap
                    ${activeTab === tab.id
                      ? 'bg-white/[0.08] text-white'
                      : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-thin">
              {/* ─── General Tab ─── */}
              {activeTab === 'general' && (
                <>
                  {/* System Prompt */}
                  <SettingsSection title="System Prompt" description="Define the AI's core behavior for UI generation">
                    <textarea
                      value={settings.systemPrompt}
                      onChange={(e) => updateSetting('systemPrompt', e.target.value)}
                      rows={4}
                      className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm text-white
                        placeholder:text-neutral-600 focus:outline-none focus:border-purple-500/30 resize-none
                        scrollbar-thin transition-all"
                      placeholder="You are a helpful AI assistant..."
                    />
                    <button
                      onClick={() => updateSetting('systemPrompt', DEFAULT_SETTINGS.systemPrompt)}
                      className="flex items-center gap-1.5 text-xs text-neutral-500 hover:text-white mt-2 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset to default
                    </button>
                  </SettingsSection>

                  {/* Stream Responses */}
                  <SettingsSection title="Stream Responses" description="Show responses as they are generated">
                    <ToggleSwitch
                      enabled={settings.streamResponse}
                      onChange={(v) => updateSetting('streamResponse', v)}
                    />
                  </SettingsSection>

                </>
              )}

              {/* ─── Model Tab ─── */}
              {activeTab === 'model' && (
                <>
                  <SettingsSection title="Select Model" description="Choose the AI model for your conversations">
                    <div className="space-y-2">
                      {AI_MODELS.map(model => (
                        <button
                          key={model.id}
                          onClick={() => onSelectModel(model.id)}
                          className={`w-full flex items-start gap-3 p-4 rounded-xl border transition-all duration-200
                            ${selectedModel === model.id
                              ? 'bg-purple-500/10 border-purple-500/30 shadow-lg shadow-purple-500/5'
                              : 'bg-white/[0.02] border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.04]'}`}
                        >
                          <span className="text-xl mt-0.5">{model.icon}</span>
                          <div className="flex-1 text-left">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold text-white">{model.name}</h4>
                              {selectedModel === model.id && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-medium">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-neutral-500 mt-0.5">{model.description}</p>
                            <div className="flex items-center gap-3 mt-2">
                              <span className="text-[10px] text-neutral-600">
                                {(model.maxTokens / 1000).toFixed(0)}K tokens
                              </span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full
                                ${model.speed === 'fast' ? 'bg-emerald-500/10 text-emerald-400' :
                                  model.speed === 'medium' ? 'bg-amber-500/10 text-amber-400' :
                                  'bg-orange-500/10 text-orange-400'}`}>
                                {model.speed}
                              </span>
                            </div>
                          </div>
                          {selectedModel === model.id && (
                            <div className="w-5 h-5 rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 flex items-center justify-center mt-1 flex-shrink-0">
                              <div className="w-2 h-2 rounded-full bg-white" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </SettingsSection>
                </>
              )}



              {/* ─── Data Tab ─── */}
              {activeTab === 'data' && (
                <>
                  <SettingsSection title="Export Conversations" description="Download all your chat history as JSON">
                    <button
                      onClick={onExportChats}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]
                        text-sm text-white hover:bg-white/[0.08] hover:border-white/[0.15] transition-all"
                    >
                      <Download className="w-4 h-4" />
                      Export All Chats
                    </button>
                  </SettingsSection>

                  <SettingsSection title="Clear All Data" description="Permanently delete all conversations and settings">
                    <button
                      onClick={onClearAllChats}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20
                        text-sm text-red-400 hover:bg-red-500/20 hover:border-red-500/30 transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete All Conversations
                    </button>
                  </SettingsSection>

                  <SettingsSection title="API Key" description="Use your own API key for unlimited access">
                    <div className="relative">
                      <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                      <input
                        type="password"
                        placeholder="sk-..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm text-white
                          placeholder:text-neutral-600 focus:outline-none focus:border-purple-500/30 transition-all"
                      />
                    </div>
                  </SettingsSection>

                  <SettingsSection title="Privacy" description="Your data handling preferences">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-neutral-300">Save chat history locally</span>
                        <ToggleSwitch enabled={true} onChange={() => {}} />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-neutral-300">Send usage analytics</span>
                        <ToggleSwitch enabled={false} onChange={() => {}} />
                      </div>
                    </div>
                  </SettingsSection>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex-shrink-0 p-5 border-t border-white/[0.06]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-md bg-gradient-to-br from-purple-600 to-cyan-600 flex items-center justify-center">
                    <Sparkles className="w-3 h-3 text-white" />
                  </div>
                  <span className="text-xs text-neutral-500">NEXUI AI v2.0</span>
                </div>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-cyan-600
                    hover:from-purple-500 hover:to-cyan-500 transition-all shadow-lg shadow-purple-500/20"
                >
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

// ─── Helper Components ──────────────────────────────────────────

function SettingsSection({ title, description, children }: {
  title: string; description: string; children: React.ReactNode
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-white mb-0.5">{title}</h3>
      <p className="text-xs text-neutral-500 mb-3">{description}</p>
      {children}
    </div>
  )
}

function ToggleSwitch({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={`relative w-11 h-6 rounded-full transition-all duration-300
        ${enabled
          ? 'bg-gradient-to-r from-purple-600 to-cyan-600'
          : 'bg-white/[0.1]'}`}
    >
      <motion.div
        animate={{ x: enabled ? 20 : 2 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-lg"
      />
    </button>
  )
}

