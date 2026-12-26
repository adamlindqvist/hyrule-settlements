import { useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, DirectionalLight, Fog, Vector3 } from 'three'
import type { Raids } from '../life/raids'
import { target } from '../save'
import { useGame } from '../store'
import { bloodMoonIntensity } from '../world/bloodMoon'
import { focusHeight } from '../world/field'
import { shared, sunOffset } from './shared'

const daylight = new Color('#ffe9c4'), moonlight = new Color('#ffb08c')
const blueHaze = new Color('#82c4f8'), redHaze = new Color('#c4574d')
const extent = 118
const resolution = 4096
// Recentre the cached shadow map only after the focus has moved this far.
const slack = 26
const direction = sunOffset.clone().normalize()

export function Lighting({ raids }: { raids: Raids }) {
  const scene = useThree(s => s.scene)
  const sun = useRef<DirectionalLight>(null!)
  const fog = useRef<Fog>(null!)
  const wasAnimating = useRef(false)
  const center = useRef(new Vector3(Infinity, 0, 0))
  const bearing = useRef(0)

  useFrame(({ camera, size, clock }) => {
    const t = bloodMoonIntensity(raids)
    // Choose a spot in view at the warning, then anchor it to the world as the camera turns.
    if (!shared.blood.value && t)
      bearing.current = camera.rotation.y - Math.min(0.39, 0.26 * size.width / size.height)
    shared.blood.value = t
    shared.seconds.value = clock.elapsedTime
    if (t) {
      const rise = raids.phase === 'warning' ? t : 1
      shared.moon.value.set(-Math.sin(bearing.current), -0.07 + 0.211 * rise, -Math.cos(bearing.current)).normalize()
    }
    fog.current.color.lerpColors(blueHaze, redHaze, t)
    sun.current.color.lerpColors(daylight, moonlight, t)
    sun.current.intensity = 5.4 - 1.7 * t
    scene.environmentIntensity = 0.95 + 0.33 * t

    const { shadow } = sun.current
    if (Math.hypot(target.x - center.current.x, target.z - center.current.z) > slack) {
      center.current.set(target.x, focusHeight(target.x, target.z), target.z)
      sun.current.target.position.copy(center.current)
      sun.current.position.copy(center.current).addScaledVector(direction, 190)
      sun.current.target.updateMatrixWorld()
      shadow.needsUpdate = true
    }
    // The shadow map is cached. Refresh through the final frame of a collapse or rebuild.
    let animating = false
    for (const id of raids.damage.keys()) {
      const scale = raids.buildingScale(id)
      if (scale > 0 && scale < 1) {
        animating = true
        break
      }
    }
    if (animating || wasAnimating.current) shadow.needsUpdate = true
    wasAnimating.current = animating
  })
  const world = useGame(s => s.world)
  const draft = useGame(s => s.action.mode === 'water' ? s.action.preview : null)
  const moving = useGame(s => (s.action.mode === 'build' ? s.action.moving : null))
  useLayoutEffect(() => {
    sun.current.shadow.needsUpdate = true
  }, [world, moving, draft])
  return (
    <>
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[resolution, resolution]}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={360}
        shadow-bias={-0.0003}
        shadow-normalBias={0.1}
        shadow-radius={1.7}
        shadow-autoUpdate={false}
        shadow-needsUpdate={true}
      />
      <fog ref={fog} attach="fog" args={['#82c4f8', 4, 236]} />
    </>
  )
}
