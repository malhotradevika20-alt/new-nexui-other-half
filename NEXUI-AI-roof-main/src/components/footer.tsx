'use client'

import Link from 'next/link'

export function Footer() {
  const year = new Date().getFullYear()
    const links = {
    Product: ['Features', 'UI Generation', 'Code Previews', 'AI Models'],
    Company: ['About Us', 'Contact'],
    Legal: ['Privacy Policy', 'Terms of Service'],
  }

  return (
    <footer className="relative bg-black border-t border-white/5">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2.5 mb-4">
              <span className="text-xl font-bold text-white tracking-tight">NEXUI AI</span>
            </Link>
            <p className="text-sm text-neutral-500 leading-relaxed">
              The ultimate multimodal workspace for developers and designers to build software fast.
            </p>
          </div>
          {Object.entries(links).map(([title, items]) => (
            <div key={title}>
              <h4 className="text-sm font-semibold text-white mb-4">{title}</h4>
              <ul className="space-y-3">
                {items.map((item) => (
                  <li key={item}>
                    <a href="#" className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors">{item}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 pt-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-neutral-600">
            © {year} NEXUI AI. All Rights Reserved.
          </p>
          <div className="flex items-center gap-6">
            {['Twitter', 'GitHub', 'LinkedIn', 'Discord'].map((s) => (
              <a key={s} href="#" className="text-sm text-neutral-600 hover:text-neutral-400 transition-colors">{s}</a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
