'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, Search, MessageSquare, Pin, Trash2, MoreHorizontal,
  ChevronLeft, ChevronRight, Archive,
  Settings, LogOut, Code2, Layout, Sparkles
} from 'lucide-react'
import type { ChatSession } from '@/lib/ai-engine'
import type { ChatMode } from '@/lib/ai-engine'

interface ChatSidebarProps {
  sessions: ChatSession[]
  activeSessionId: string | null
  onSelectSession: (id: string) => void
  onNewChat: () => void
  onDeleteSession: (id: string) => void
  onPinSession: (id: string) => void
  onOpenSettings: () => void
  collapsed: boolean
  onToggleCollapse: () => void
  activeMode: ChatMode
  onSetMode: (mode: ChatMode) => void
}


const MODE_TABS: { id: ChatMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ui-gen', label: 'UI Gen', icon: Layout },
  { id: 'code-gen', label: 'Code Gen', icon: Code2 },
]

const MODE_ACTIONS: { id: ChatMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'analyze', label: 'Analyze', icon: Search },
]

export function ChatSidebar({
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onPinSession,
  onOpenSettings,
  collapsed,
  onToggleCollapse,
  activeMode,
  onSetMode,
}: ChatSidebarProps) {
  const router = useRouter()
  const [contextMenuId, setContextMenuId] = useState<string | null>(null)

  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1
      if (!a.pinned && b.pinned) return 1
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [sessions])

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 80 : 280 }}
      className="flex flex-col h-full bg-[#0a0a0a] border-r border-white/[0.06] relative z-40"
    >
      {/* Header */}
      <div className="flex items-center gap-2 p-3 flex-shrink-0">
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pl-2"
          >
            <Link href="/" className="flex items-center gap-2.5 group">
              <Sparkles className="w-5 h-5 text-purple-400" />
              <span className="text-lg font-bold text-white tracking-tight">
                NEXUI AI
              </span>
            </Link>
          </motion.div>
        )}
        <button
          onClick={onToggleCollapse}
          className={`p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-all flex-shrink-0 ${collapsed ? 'mx-auto' : 'ml-auto'}`}
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* New Chat Button — Green gradient */}
      <div className="px-3 pb-3 flex-shrink-0">
        <button
          onClick={onNewChat}
          className={`w-full flex items-center gap-3 rounded-xl bg-gradient-to-r from-purple-600 to-violet-500
            hover:from-purple-500 hover:to-violet-400 transition-all text-white shadow-lg shadow-purple-500/20
            ${collapsed ? 'justify-center p-2.5' : 'px-4 py-3'}`}
        >
          <Plus className="w-4 h-4" />
          {!collapsed && <span className="text-sm font-semibold">New Chat</span>}
        </button>
      </div>



      {/* MODE Section */}
      {!collapsed && (
        <div className="px-3 pb-3 flex-shrink-0">
          <div className="flex items-center gap-2 px-1 mb-2">
            <span className="text-[10px] font-bold text-neutral-600 tracking-widest uppercase">MODE</span>
          </div>
          {/* Mode Tabs */}
          <div className="flex gap-1 mb-2">
            {MODE_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => onSetMode(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all
                  ${activeMode === tab.id
                    ? 'bg-white/[0.1] text-white border border-white/[0.12]'
                    : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
              >
                <tab.icon className="w-3 h-3" />
                {tab.label}
              </button>
            ))}
          </div>
          {/* Action Buttons */}
          <div className="flex gap-1">
            {MODE_ACTIONS.map(action => (
              <button
                key={action.id}
                onClick={() => onSetMode(action.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all
                  ${activeMode === action.id
                    ? 'bg-white/[0.1] text-white border border-white/[0.12]'
                    : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]'}`}
              >
                <action.icon className="w-3 h-3" />
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* HISTORY Section */}
      <div className="flex-1 overflow-y-auto px-2 scrollbar-thin">
        {!collapsed && (
          <div className="flex items-center gap-2 px-3 mb-2 mt-1">
            <span className="text-[10px] font-bold text-neutral-600 tracking-widest uppercase">
              HISTORY
            </span>
          </div>
        )}
        <div className="space-y-0.5">
          {sortedSessions.map(session => (
            <div key={session.id} className="relative group">
              <button
                onClick={() => onSelectSession(session.id)}
                onContextMenu={(e) => { e.preventDefault(); setContextMenuId(session.id) }}
                className={`w-full flex items-center gap-3 rounded-xl transition-all duration-200
                  ${activeSessionId === session.id
                    ? 'bg-purple-600/10 text-white shadow-[inset_0_0_0_1px_rgba(168,85,247,0.2)]'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.03]'}`}
                style={{ padding: collapsed ? '10px' : '10px 12px' }}
              >
                <MessageSquare className={`w-4 h-4 flex-shrink-0 ${activeSessionId === session.id ? 'text-purple-400' : 'text-neutral-600'}`} />
                {!collapsed && (
                  <span className="text-sm truncate text-left flex-1 font-medium">
                    {session.title}
                  </span>
                )}
                {session.pinned && !collapsed && (
                  <Pin className="w-3 h-3 text-purple-500/60" />
                )}
              </button>

              {/* Context Menu Trigger */}
              {!collapsed && (
                <button
                  onClick={(e) => { e.stopPropagation(); setContextMenuId(contextMenuId === session.id ? null : session.id) }}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-neutral-600
                    hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-all
                    ${contextMenuId === session.id ? 'opacity-100' : ''}`}
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Context Menu */}
              <AnimatePresence>
                {contextMenuId === session.id && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -10 }}
                    className="absolute right-0 top-full mt-1 w-48 bg-[#111] border border-white/[0.08]
                      rounded-xl shadow-2xl z-50 py-1 overflow-hidden backdrop-blur-xl"
                  >
                    <button
                      onClick={() => { onPinSession(session.id); setContextMenuId(null) }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-neutral-300 hover:bg-white/[0.06] transition-colors"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      {session.pinned ? 'Unpin Chat' : 'Pin Chat'}
                    </button>
                    <button
                      onClick={() => { onDeleteSession(session.id); setContextMenuId(null) }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Chat
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>

        {sortedSessions.length === 0 && !collapsed && (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <Archive className="w-8 h-8 text-neutral-600 mb-3" />
            <p className="text-sm text-neutral-500">No conversations yet</p>
            <p className="text-xs text-neutral-600 mt-1">Start a new chat to begin</p>
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div className="flex-shrink-0 border-t border-white/[0.06] p-2 space-y-0.5">
        <button
          onClick={onOpenSettings}
          className={`w-full flex items-center gap-2.5 rounded-lg text-sm text-neutral-400 hover:text-white
            hover:bg-white/[0.04] transition-all ${collapsed ? 'justify-center p-2.5' : 'px-3 py-2.5'}`}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span>Settings</span>}
        </button>
        <button
          onClick={() => router.push('/')}
          className={`w-full flex items-center gap-2.5 rounded-lg text-sm text-neutral-400 hover:text-white
            hover:bg-white/[0.04] transition-all ${collapsed ? 'justify-center p-2.5' : 'px-3 py-2.5'}`}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span>Log Out</span>}
        </button>
        {!collapsed && (() => {
          const userEmail = "developer201041@gmail.com"
          const firstLetter = userEmail.charAt(0).toUpperCase()
          
          return (
            <div className="flex items-center gap-2.5 rounded-lg text-sm text-neutral-400 px-3 py-2.5">
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-white">
                {firstLetter}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] text-neutral-400 truncate">{userEmail}</p>
              </div>
            </div>
          )
        })()}
      </div>
    </motion.aside>
  )
}
