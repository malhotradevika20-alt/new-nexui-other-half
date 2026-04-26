'use client'

import { motion } from 'framer-motion'
import { CheckCircle2 } from 'lucide-react'

const steps = [
  { step: '01', title: 'Describe Your Vision', description: 'Type a prompt, speak into the microphone, or upload a screenshot of a UI design.' },
  { step: '02', title: 'Generate Code', description: 'Our AI models instantly write the exact production-ready code needed to build your project.' },
  { step: '03', title: 'Preview & Export', description: 'Test the UI in the live preview, refine the design, and export the files as a ZIP.' },
]

const benefits = [
  'Multiple leading AI models', 'Modern UI framework support', 'Real-time live previews',
  'Voice-to-code transcription', 'Export files as ZIP', 'Image asset generation',
]

export function AboutSection() {
  return (
    <section id="about" className="relative py-32 bg-black">
      <div className="absolute inset-0">
        <div className="absolute bottom-0 left-0 w-[600px] h-[400px] bg-cyan-600/5 rounded-full blur-[100px]" />
      </div>
      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
          <motion.div initial={{ opacity: 0, x: -40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }}>
            <span className="inline-block px-4 py-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-sm font-medium mb-6">How It Works</span>
            <h2 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400 mb-12">Three steps from idea to code</h2>
            <div className="space-y-10">
              {steps.map((item, i) => (
                <motion.div key={item.step} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: i * 0.15 }} className="flex gap-6">
                  <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-white/10 flex items-center justify-center">
                    <span className="text-sm font-bold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-cyan-400">{item.step}</span>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">{item.title}</h3>
                    <p className="text-sm text-neutral-400 leading-relaxed">{item.description}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }} className="relative">
            <div className="p-8 lg:p-10 rounded-3xl border border-white/5 bg-white/[0.02] backdrop-blur-sm">
              <h3 className="text-2xl font-bold text-white mb-2">Why NEXUI AI?</h3>
              <p className="text-neutral-400 mb-8">The ultimate multimodal workspace for developers and designers to build software fast.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {benefits.map((b, i) => (
                  <motion.div key={b} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: i * 0.1 }} className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                    <span className="text-sm text-neutral-300">{b}</span>
                  </motion.div>
                ))}
              </div>
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-purple-500/10 via-transparent to-cyan-500/10 pointer-events-none" />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
