'use client'

import { Suspense, lazy, useRef, useCallback, useEffect } from 'react'
import { motion, useSpring, useMotionValue } from 'framer-motion'
import type { Application as SplineApplication } from '@splinetool/runtime'

const Spline = lazy(() => import('@splinetool/react-spline'))

interface SplineSceneProps {
  scene: string
  className?: string
}

export function SplineScene({ scene, className }: SplineSceneProps) {
  const splineRef = useRef<SplineApplication | null>(null)
  
  // Motion values for normalized mouse position (-1 to 1)
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  // Spring configuration for smooth, responsive motion
  const springConfig = { damping: 25, stiffness: 150, mass: 0.5 }
  const springX = useSpring(mouseX, springConfig)
  const springY = useSpring(mouseY, springConfig)

  // Track global mouse position
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Normalize mouse position relative to window
      const x = (e.clientX / window.innerWidth) * 2 - 1
      const y = (e.clientY / window.innerHeight) * 2 - 1
      
      mouseX.set(x)
      mouseY.set(y)
    }

    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [mouseX, mouseY])

  const onLoad = useCallback((splineApp: SplineApplication) => {
    splineRef.current = splineApp
    
    // Attempt to find relevant objects in the scene
    // Common names for this specific robot model:
    const objects = splineApp.getAllObjects()
    console.log('Available objects:', objects.map(o => o.name))
  }, [])

  // Update Spline objects on every spring change
  useEffect(() => {
    const updateRotation = () => {
      if (!splineRef.current) return

      const app = splineRef.current
      
      // Target names to search for (case-insensitive)
      const headNames = ['Head', 'Robot_Head', 'head', 'NECK', 'Neck']
      const eyeNames = ['Eye', 'Eye_L', 'Eye_R', 'Eyes', 'eye']

      const x = springX.get()
      const y = springY.get()

      // Sensitivity multipliers - Fine-tuned for maximum responsiveness
      const headSensitivity = 0.8
      const eyeSensitivity = 1.2
      const tiltSensitivity = 0.15

      // Find and update objects
      app.getAllObjects().forEach((obj) => {
        const name = obj.name.toLowerCase()
        
        // Update head/neck rotation
        if (headNames.some(hn => name.includes(hn.toLowerCase()))) {
          obj.rotation.y = x * headSensitivity
          obj.rotation.x = -y * headSensitivity
          obj.rotation.z = x * tiltSensitivity // Added subtle tilt
        }
        
        // Update eyes for more micro-expression
        if (eyeNames.some(en => name.includes(en.toLowerCase()))) {
          obj.rotation.y = x * eyeSensitivity
          obj.rotation.x = -y * eyeSensitivity
        }
      })

      requestAnimationFrame(updateRotation)
    }

    const rafId = requestAnimationFrame(updateRotation)
    return () => cancelAnimationFrame(rafId)
  }, [springX, springY])

  return (
    <Suspense 
      fallback={
        <div className="w-full h-full flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin" />
            <span className="text-sm text-neutral-500">Loading 3D Scene...</span>
          </div>
        </div>
      }
    >
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1 }}
        className={className}
      >
        <Spline
          scene={scene}
          className="w-full h-full"
          onLoad={onLoad}
        />
      </motion.div>
    </Suspense>
  )
}
