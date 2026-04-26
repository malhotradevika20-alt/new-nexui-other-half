'use client'

import { motion } from 'framer-motion'
import { LayoutTemplate, ImageIcon, PlaySquare, Mic, ImagePlus, Layers } from 'lucide-react'

const features = [
  {
    icon: LayoutTemplate,
    title: 'Instant UI Generation',
    description: 'Generate beautiful, responsive UI components instantly from text descriptions.',
    gradient: 'from-purple-500 to-pink-500',
  },
  {
    icon: ImageIcon,
    title: 'Image to Code',
    description: 'Upload a screenshot of a UI design and our vision models will convert it into working code.',
    gradient: 'from-indigo-500 to-purple-500',
  },
  {
    icon: PlaySquare,
    title: 'Live Code Previews',
    description: 'Instantly preview generated code in a sandboxed live environment.',
    gradient: 'from-green-500 to-emerald-500',
  },
  {
    icon: Mic,
    title: 'Voice Commands',
    description: 'Tired of typing? Use the built-in microphone to simply describe what you want to build.',
    gradient: 'from-yellow-500 to-orange-500',
  },
  {
    icon: ImagePlus,
    title: 'AI Image Generation',
    description: 'Generate assets, placeholders, and illustrations directly in the chat using Stable Diffusion.',
    gradient: 'from-rose-500 to-red-500',
  },
  {
    icon: Layers,
    title: 'Multiple AI Models',
    description: 'Switch seamlessly between Gemini, Mistral, DeepSeek, and Qwen to find the perfect model for the job.',
    gradient: 'from-amber-500 to-yellow-500',
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="relative py-32 bg-black">
      {/* Background */}
      <div className="absolute inset-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-purple-600/5 rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="text-center max-w-3xl mx-auto mb-20"
        >
          <span className="inline-block px-4 py-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-300 text-sm font-medium mb-6">
            Capabilities
          </span>
          <h2 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400">
            Everything you need to build faster
          </h2>
          <p className="mt-6 text-lg text-neutral-400">
            A complete platform for generating, previewing, and exporting user interfaces. 
            From simple components to complete web pages.
          </p>
        </motion.div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group relative p-6 rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/10 transition-all duration-500"
            >
              {/* Glow on hover */}
              <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-5 transition-opacity duration-500 blur-xl`} />
              
              <div className={`inline-flex p-3 rounded-xl bg-gradient-to-br ${feature.gradient} mb-4`}>
                <feature.icon className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">{feature.title}</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">{feature.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
