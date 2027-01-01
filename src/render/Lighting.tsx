import { useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, DirectionalLight, Fog } from 'three'
import { gloom, townScale } from '../life/eruption'
import type { Raids } from '../life/raids'
import { target } from '../save'
import { siteOf, useGame } from '../store'
import { bloodMoonIntensity } from '../world/bloodMoon'
import { focusHeight, fortress, goron, LIMIT, SOUTH, lookout } from '../world/field'
import { blizzard } from '../world/ritoLand'
import { stormShade } from '../world/storm'
import { shared, sunOffset } from './shared'
import { budget } from './quality'

const daylight = new Color('#ffe9c4'), moonlight = new Color('#ffb08c')
const dustHaze = new Color('#a8a2bd'), sandHaze = new Color('#cdbfa8')
const snowHaze = new Color('#b6d6ef')
const blueHaze = new Color('#82c4f8'), redHaze = new Color('#c4574d')
const ashlight = new Color('#ffa873'), ashHaze = new Color('#9c6463')
const stormlight = new Color('#c9b4ff'), stormHaze = new Color('#5b4287')
// A little lighter than at the castle, so that the town stays easy to read.
const landDusk = 0.62
const resolution = budget.shadow
// Redrawing the shadow map takes longer than a whole frame on a tablet, so each
// district has a fixed one. Panning within a district never redraws it.
const districts = {
  meadow: { x: 0, z: (SOUTH - LIMIT) / 2, extent: 164 },
  goron: { x: goron.x, z: goron.z, extent: 92 },
  fortress: { x: fortress.x + 16, z: fortress.z, extent: 84 },
}
// Keep the current district until the focus is clearly past the border.
const slack = 5
function districtAt(x: number, z: number, current: keyof typeof districts | null) {
  if (z < -LIMIT - (current === 'goron' ? -slack : slack)) return 'goron'
  if (x < -LIMIT - (current === 'fortress' ? -slack : slack)) return 'fortress'
  return 'meadow'
}
// Redraw every few frames while a building collapses or rises.
const animationInterval = 6
const direction = sunOffset.clone().normalize()

export function Lighting({ raids }: { raids: Raids }) {
  const scene = useThree(s => s.scene)
  const sun = useRef<DirectionalLight>(null!)
  const fog = useRef<Fog>(null!)
  const wasAnimating = useRef(false)
  const district = useRef<keyof typeof districts | null>(null)
  const ticks = useRef(0)
  const bearing = useRef(0)
  // It is always dusk in Ganondorf's own land.
  const storm = useRef(useGame.getState().activeMap === 'shadow' ? landDusk : 0)

  useFrame(({ camera, size, clock }, delta) => {
    // On Goron's red ground the full light of the blood moon would hide the attackers.
    const t = bloodMoonIntensity(raids) * (raids.mountain ? 0.5 : raids.desert ? 0.75 : raids.shadow ? 0.3 : 1)
    // Choose a spot in view at the warning, then anchor it to the world as the camera turns.
    if (!shared.blood.value && t)
      bearing.current = camera.rotation.y - Math.min(0.39, 0.26 * size.width / size.height)
    shared.blood.value = t
    shared.seconds.value = clock.elapsedTime
    if (t) {
      const rise = raids.phase === 'warning' ? t : 1
      shared.moon.value.set(-Math.sin(bearing.current), -0.07 + 0.211 * rise, -Math.cos(bearing.current)).normalize()
    }
    // An eruption never overlaps a raid, so the two moods simply add up.
    const ash = gloom(raids.eruption.age)
    shared.eruption.value = ash
    // Dusk falls only for those who visit the castle. The blood moon and the ash
    // already darken the sky, so the storm yields to them.
    const near = useGame.getState().activeMap === 'shadow' ? landDusk : useGame.getState().activeMap !== 'hyrule' ? 0 : stormShade(Math.hypot(target.x - lookout.x, target.z - lookout.z))
    storm.current += (near - storm.current) * (1 - Math.exp(-2.2 * Math.min(delta, 0.1)))
    if (Math.abs(near - storm.current) < 0.002) storm.current = near
    const dusk = storm.current * (1 - Math.max(t, ash))
    shared.storm.value = dusk
    // The volcano and the falls lie beyond the haze that softens the meadow's horizon.
    const map = useGame.getState().activeMap
    const snow = map === 'rito' ? blizzard(clock.elapsedTime) : 0
    fog.current.far = map === 'hyrule' ? 236 : 400 - 250 * snow
    fog.current.color.lerpColors(({ goron: dustHaze, desert: sandHaze, rito: snowHaze } as Record<string, Color>)[useGame.getState().activeMap] ?? blueHaze, redHaze, t).lerp(ashHaze, 0.8 * ash).lerp(stormHaze, 0.85 * dusk)
    sun.current.color.lerpColors(daylight, moonlight, t).lerp(ashlight, 0.7 * ash).lerp(stormlight, 0.75 * dusk)
    sun.current.intensity = 5.4 - snow * 1.8 - 1.7 * t - 2.1 * ash - 2.2 * dusk
    scene.environmentIntensity = 0.95 + 0.33 * t - 0.25 * ash - 0.2 * dusk

    const { shadow } = sun.current
    const next = districtAt(target.x, target.z, district.current)
    if (next !== district.current) {
      district.current = next
      const { x, z, extent } = districts[next]
      sun.current.target.position.set(x, focusHeight(x, z), z)
      sun.current.position.copy(sun.current.target.position).addScaledVector(direction, 190)
      sun.current.target.updateMatrixWorld()
      const frustum = shadow.camera
      frustum.left = frustum.bottom = -extent
      frustum.right = frustum.top = extent
      frustum.updateProjectionMatrix()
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
    const { eruption } = raids
    animating ||= eruption.bombs.some(({ plot }) => {
      const scale = plot ? townScale(eruption.bombs, plot, eruption.age) : 1
      return scale > 0 && scale < 1
    })
    if (animating ? ticks.current++ % animationInterval === 0 : wasAnimating.current) shadow.needsUpdate = true
    wasAnimating.current = animating
  })
  const world = useGame(siteOf)
  const draft = useGame(s => s.action.mode === 'water' ? s.action.preview : null)
  const moving = useGame(s => (s.action.mode === 'build' ? s.action.moving : null))
  // Only what casts a shadow matters here. Delivered wood and raid progress
  // also replace the world, several times a minute.
  const { buildings, roads, removed, water, floodedTrees, clearedCamps } = world
  const saplings = world.forestry?.planted.length
  useLayoutEffect(() => {
    sun.current.shadow.needsUpdate = true
  }, [buildings, roads, removed, water, floodedTrees, clearedCamps,
    saplings, moving, draft])
  return (
    <>
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[resolution, resolution]}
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
