import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { zoraLanding } from './build/planning'
import { focusHeight, height, lerp, zora } from './world/field'
import type { LandscapeSurface } from './world/surface'
import { viewPose, roof, treeMarker } from './view'
import { bindInput, home, orbit, pan, target } from './input'
import { useGame, connectStorage, scheduleSave } from './store'

const viewKeys = Object.keys(home) as (keyof typeof home)[]

export function CameraController({ surface }: { surface: LandscapeSurface }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const canvas = useThree((s) => s.gl.domElement)
  const size = useThree((s) => s.size)
  const current = useRef({ ...target })
  const keys = useRef(new Set<string>())
  const markerPoint = useRef(new Vector3())
  const slowFrames = useRef(0)
  const elevation = useRef(focusHeight(target.x, target.z))
  const projection = useRef({ width: 0, height: 0, offset: 0 })
  useEffect(connectStorage, [])
  useEffect(() => bindInput(canvas, camera, scene, keys.current), [camera, scene, canvas])

  useFrame(({ performance }, delta) => {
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
    slowFrames.current = delta > 0.022 ? slowFrames.current + 1 : 0
    if (moving && (slowFrames.current > 2 || performance.current < 1)) performance.regress()
    const { x, z, heading, fov } = v
    elevation.current = lerp(elevation.current, focusHeight(x, z), 1 - Math.exp(-dt * 6))
    const pose = viewPose(v, elevation.current, useGame.getState().world, surface)
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(-pose.pitch, heading, 0, 'YXZ')
    const { offset } = pose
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
