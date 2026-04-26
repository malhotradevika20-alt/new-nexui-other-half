import Image from 'next/image'

interface NexuiLogoProps {
  className?: string
  size?: number
}

export function NexuiLogo({ className = '', size = 32 }: NexuiLogoProps) {
  return (
    <Image
      src="/nexui-logo.png"
      alt="NEXUI AI"
      width={size}
      height={size}
      className={`rounded-lg object-contain ${className}`}
      style={{ width: 'auto', height: 'auto' }}
      priority
    />
  )
}
