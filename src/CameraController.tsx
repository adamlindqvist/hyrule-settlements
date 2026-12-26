import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { zoraLanding } from './build/planning'
import { focusHeight, height, lerp, smooth, volcano, zora } from './world/field'
import type { LandscapeSurface } from './world/surface'
import { viewPose, roof, treeMarker } from './view'
import { bindInput, home, orbit, pan, target } from './input'
import { quake, type Eruption } from './life/eruption'
import { ride, rideEnd, rideFov, ridePose, rideRelease } from './spellRide'
import { useGame, connectStorage, scheduleSave } from './store'

const viewKeys = Object.keys(home) as (keyof typeof home)[]

const up = new Vector3(0, 1, 0)
// Fly to Ganondorf from nearby, but cut to him from further away.
const cutDistance = 75

const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export function CameraController({ surface, eruption }: { surface: LandscapeSurface; eruption: Eruption }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const canvas = useThree((s) => s.gl.domElement)
  const size = useThree((s) => s.size)
  const current = useRef({ ...target })
  const keys = useRef(new Set<string>())
  const markerPoint = useRef(new Vector3())
  const elevation = useRef(focusHeight(target.x, target.z))
  const projection = useRef({ width: 0, height: 0, offset: 0 })
  const shot = useRef({
    running: false, time: 0, cut: false, stopped: 0, offset: 0, fov: 0,
    from: new Vector3(), turn: new Quaternion(), eye: new Vector3(), look: new Vector3(), facing: new Quaternion(), matrix: new Matrix4(),
  })
  useEffect(connectStorage, [])
  useEffect(() => {
    const stop = () => { ride.active = false }
    const events = ['pointerdown', 'wheel', 'keydown'] as const
    for (const e of events) window.addEventListener(e, stop, { capture: true, passive: true })
    return () => {
      stop()
      for (const e of events) window.removeEventListener(e, stop, { capture: true })
    }
  }, [])
  useEffect(() => bindInput(canvas, camera, scene, keys.current), [camera, scene, canvas])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(0.06, delta)
    const axis = (positive: string, negative: string) =>
      Number(keys.current.has(positive)) - Number(keys.current.has(negative))
    const speed = dt * target.distance * 0.52
    pan(axis('KeyD', 'KeyA') * speed, axis('KeyW', 'KeyS') * speed)
    orbit(axis('KeyE', 'KeyQ') * dt * 1.52, axis('ArrowUp', 'ArrowDown') * dt)
    const v = current.current
    const response = 1 - Math.exp(-dt * 12.5)
    let moving = false
    for (const k of viewKeys) {
      if (Math.abs(v[k] - target[k]) > 0.0001) {
        moving = true
        v[k] = lerp(v[k], target[k], response)
      } else v[k] = target[k]
    }
    if (moving) scheduleSave()
    const { x, z, heading } = v
    let { fov } = v
    elevation.current = lerp(elevation.current, focusHeight(x, z), 1 - Math.exp(-dt * 6))
    const s = shot.current
    if (ride.active && !s.running) {
      s.from.copy(camera.position)
      s.turn.copy(camera.quaternion)
      s.offset = projection.current.offset
      s.fov = camera.fov
      s.time = s.stopped = 0
      s.running = true
    }
    const pose = viewPose(v, elevation.current, useGame.getState().world, surface)
    camera.position.set(pose.x, pose.y, pose.z)
    // The ground trembles, more so close to the volcano.
    const near = 1 - 0.55 * smooth(40, 220, Math.hypot(pose.x - volcano.x, pose.z - volcano.z))
    const tremor = reduced.matches ? 0 : 0.0042 * near * quake(eruption.age), t = clock.elapsedTime
    camera.rotation.set(
      -pose.pitch + tremor * (Math.sin(t * 39) + 0.6 * Math.sin(t * 61 + 1)),
      heading + 0.7 * tremor * (Math.sin(t * 34 + 2) + 0.6 * Math.sin(t * 53)), 0, 'YXZ')
    let { offset } = pose
    if (s.running) {
      const { eye, look } = ridePose(eruption.age)
      s.eye.copy(eye as Vector3)
      s.look.copy(look as Vector3)
      if (!s.time) s.cut = s.from.distanceTo(s.eye) > cutDistance
      s.time += dt
      if (!ride.active) s.stopped += dt
      const enter = s.cut ? 1 : smooth(0, 1, s.time)
      const leave = Math.max(rideRelease(eruption.age), smooth(0, 0.6, s.stopped))
      s.facing.setFromRotationMatrix(s.matrix.lookAt(s.eye, s.look, up))
      s.eye.lerpVectors(s.from, s.eye, enter).lerp(camera.position, leave)
      s.facing.slerp(s.turn, 1 - enter).slerp(camera.quaternion, leave)
      camera.position.copy(s.eye)
      camera.quaternion.copy(s.facing)
      fov = lerp(lerp(s.fov, rideFov, enter), fov, leave)
      offset = lerp(s.offset * (1 - enter), offset, leave)
      if (leave >= 1 || eruption.age >= rideEnd) s.running = ride.active = false
    }
    const last = projection.current
    if (
      camera.fov !== fov ||
      last.offset !== offset ||
      last.width !== size.width ||
      last.height !== size.height
    ) {
      camera.fov = fov
      projection.current = { width: size.width, height: size.height, offset }
      camera.setViewOffset(size.width, size.height, 0, -offset * size.height, size.width, size.height)
    }
    camera.updateMatrixWorld()
    const compass = document.getElementById('compass-ring')
    if (compass) {
      const rotation = 'rotate(' + heading + 'rad)'
      if (compass.style.transform !== rotation) compass.style.transform = rotation
    }
    const { selection, world, action } = useGame.getState()
    const bridge = document.getElementById('zora-marker')
    if (bridge) {
      const road = action.mode === 'road'
      const point = road ? zoraLanding(action.width) : { x: zora.x - 31, z: zora.z }
      const p = markerPoint.current.set(point.x, road ? 1.7 : 5, point.z).project(camera)
      const visible = x > 45 && Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.98 && Math.abs(p.z) < 1
      bridge.style.visibility = visible ? 'visible' : 'hidden'
      bridge.style.transform = `translate(${(1 + p.x) * size.width / 2}px, ${(1 - p.y) * size.height / 2}px) translate(-50%, -100%)`
    }
    const blocked = 'blocked' in action && action.blocked
    if (blocked) {
      const pin = document.getElementById('placement-blocked')
      if (pin) {
        const { x, z, deck } = blocked
        const y = action.mode === 'wall' ? height(x, z) + 2.8 : deck ?? Math.max(0, height(x, z))
        const p = markerPoint.current.set(x, y, z).project(camera)
        pin.style.visibility = Math.abs(p.z) > 1 ? 'hidden' : 'visible'
        pin.style.transform = `translate(${(1 + p.x) * size.width / 2}px, ${(1 - p.y) * size.height / 2}px) translate(-50%,-50%)`
      }
    }
    const marker = document.getElementById('selection')
    if (selection && marker) {
      const { x: sx, z: sz } =
        selection.kind === 'road' ? selection.points[Math.floor(selection.points.length / 2)] : selection
      const marked = typeof selection.id === 'number' && world.forestry?.priority.includes(selection.id)
      const lift =
        'scale' in selection
          ? selection.scale * (selection.kind === 'Boulder' ? 1.31 : marked ? treeMarker.height : 5.97)
          : selection.kind === 'road'
            ? 0.4
            : roof[selection.kind] + (selection.enchanted ? 2 : 0)
      const p = markerPoint.current.set(sx, height(sx, sz) + lift, sz).project(camera)
      marker.style.visibility = p.z > 1 || p.z < 0 ? 'hidden' : 'visible'
      marker.style.transform =
        'translate(' +
        (1 + p.x) * size.width * 0.5 +
        'px,' +
        ((1 - p.y) * size.height * 0.5 - (marked ? treeMarker.pixels + 6 : 0)) +
        'px) translate(-50%,-100%)'
    }
  })
  return null
}
