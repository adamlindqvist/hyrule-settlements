import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { FrameStats, showFrameStats } from './FrameStats'
import { Pipeline } from './Pipeline'

// The first frames compile shaders, upload textures and settle the anti-aliasing.
const settlingFrames = 4

// Fade the crest in index.html out over the finished scene.
function dismissSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  splash.classList.add('done')
  setTimeout(() => splash.remove(), 700)
}

// A positive priority hands rendering over from the canvas to the pipeline.
export function PostProcessing() {
  const pipeline = useMemo(() => new Pipeline(), [])
  useEffect(() => () => pipeline.dispose(), [pipeline])
  const frames = useRef(0)
  useFrame(({ gl, scene, camera }, delta) => {
    pipeline.render(gl, scene, camera as PerspectiveCamera, delta)
    if (++frames.current === settlingFrames) dismissSplash()
  }, 1)
  return showFrameStats ? <FrameStats pipeline={pipeline} /> : null
}
