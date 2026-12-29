import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { FrameStats, showFrameStats } from './FrameStats'
import { Pipeline } from './Pipeline'
import { dismissSplash, mounted, showProgress } from '../splash'

// The first frames draw the shadow map and settle the anti-aliasing.
const settlingFrames = 4

// A positive priority hands rendering over from the canvas to the pipeline.
export function PostProcessing({ onReady }: { onReady: () => void }) {
  const pipeline = useMemo(() => new Pipeline(), [])
  useEffect(() => () => pipeline.dispose(), [pipeline])
  const frames = useRef(0)
  useFrame(({ gl, scene, camera }, delta) => {
    const progress = pipeline.prepare(gl, scene, camera as PerspectiveCamera)
    showProgress(mounted + (0.96 - mounted) * progress)
    if (progress < 1) return
    pipeline.render(gl, scene, camera as PerspectiveCamera, delta)
    if (++frames.current === settlingFrames) {
      showProgress(1, 150)
      dismissSplash()
      onReady()
    }
  }, 1)
  return showFrameStats ? <FrameStats pipeline={pipeline} /> : null
}
