import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, Quaternion, type InstancedMesh } from 'three'
import { batPosition, flightDuration, flockSize, guardDuration, taps } from '../life/castleFun'
import { sleeper } from '../life/castleGuard'
import { fortress, random, smooth } from './field'
import { wallFog } from './fortressFog'
import { Batch, tau } from './geometry'

const flocks = 3
// A few bats always circle the crown, so there is something to notice.
const strays = 6
const bats = strays + flocks * flockSize

function wing() {
  const b = new Batch()
  const body = '#5b3a86', skin = '#a56be0'
  b.tri([0, 0.05, 0.42], [0.95, 0.12, 0.16], [0, 0, -0.34], skin)
  b.tri([0.95, 0.12, 0.16], [1.55, 0, -0.42], [0.6, 0, -0.2], skin)
  b.tri([0.95, 0.12, 0.16], [0.6, 0, -0.2], [0, 0, -0.34], skin)
  b.tri([0, 0.17, 0.3], [0.17, 0, 0.1], [0, 0, -0.42], body)
  b.tri([0, 0.13, 0.5], [0.15, 0, 0.3], [0, 0.1, 0.1], body)
  b.tri([0.03, 0.12, 0.44], [0.15, 0.36, 0.4], [0.14, 0.09, 0.36], body)
  return b.geometry()
}

export function Bats() {
  const mesh = useRef<InstancedMesh>(null!)
  const geometry = useMemo(wing, [])
  const pose = useMemo(() => new Object3D(), [])
  const seen = useRef(taps.bats)
  const starts = useRef<number[]>(Array(flocks).fill(-Infinity))
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    const time = clock.elapsedTime, m = mesh.current
    if (seen.current !== taps.bats) {
      seen.current = taps.bats
      const free = starts.current.findIndex(start => time - start > flightDuration)
      if (free >= 0) starts.current[free] = time
    }
    m.count = 0
    const put = (x: number, y: number, z: number, heading: number, size: number, i: number) => {
      const flap = 0.75 * Math.sin(time * (13 + (i % 4)) + i * 1.9)
      pose.position.set(x, y, z)
      for (const side of [-1, 1]) {
        pose.rotation.set(0, heading, side * flap, 'YXZ')
        pose.scale.set(side * size, size, size)
        pose.updateMatrix()
        m.setMatrixAt(m.count++, pose.matrix)
      }
    }
    for (let i = 0; i < strays; i++) {
      const a = time * 0.42 + (i * tau) / strays + 0.3 * Math.sin(time * 0.6 + i)
      const r = 11.5 + (i % 3) * 1.8
      put(Math.sin(a) * r, 35 + 2.4 * Math.sin(time * 0.7 + i * 2), Math.cos(a) * r - 5, a + Math.PI / 2, 1.3, i)
    }
    starts.current.forEach((start, n) => {
      const age = time - start
      if (age > flightDuration) return
      for (let i = 0; i < flockSize; i++) {
        const p = batPosition(i + n * 3, age)
        if (p.size) put(p.x, p.y, p.z, p.heading, 2.1 * p.size, i)
      }
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, bats * 2]} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial vertexColors side={DoubleSide} />
    </instancedMesh>
  )
}

const stones = 22
// Broken pieces of the desert keep circling the island, clear of the bridge.
export function Stones() {
  const mesh = useRef<InstancedMesh>(null!)
  const pose = useMemo(() => new Object3D(), [])
  const { geometry, orbits } = useMemo(() => {
    const rand = random(4471), b = new Batch()
    b.blob(0, 0, 0, 1, 0.8, 0.9, 6, '#ffffff', rand)
    return {
      geometry: b.geometry(),
      orbits: Array.from({ length: stones }, (_, i) => {
        const low = i % 3 !== 0
        return {
          low, angle: (i * tau) / stones + rand() * 0.2, radius: low ? 20.5 + rand() * 6 : 23 + rand() * 5,
          y: low ? -11 - rand() * 5 : 17 + rand() * 13, size: low ? 0.6 + rand() * 1.4 : 0.35 + rand() * 0.7, spin: rand() * tau,
        }
      }),
    }
  }, [])
  useEffect(() => {
    const colors = ['#5a4660', '#473850', '#a4573f'].map(c => new Color(c))
    for (let i = 0; i < stones; i++) mesh.current.setColorAt(i, colors[i % 3])
    return () => geometry.dispose()
  }, [geometry])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    orbits.forEach((o, i) => {
      const a = o.angle + t * (o.low ? 0.035 : -0.024)
      pose.position.set(Math.sin(a) * o.radius, o.y + 0.7 * Math.sin(t * 0.55 + o.spin), Math.cos(a) * o.radius)
      pose.rotation.set(o.spin + t * 0.09, a, o.spin)
      pose.scale.setScalar(o.size)
      pose.updateMatrix()
      mesh.current.setMatrixAt(i, pose.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, stones]} frustumCulled={false} raycast={() => null}>
      <surfaceMaterial kind="rock" vertexColors flatShading onBeforeCompile={wallFog} />
    </instancedMesh>
  )
}

function letter() {
  const b = new Batch()
  b.box(0, 0.42, 0, 0.8, 0.17, 0.1, '#ffffff')
  b.box(0, -0.42, 0, 0.8, 0.17, 0.1, '#ffffff')
  b.box(0, 0, 0, 1, 0.17, 0.1, '#ffffff', 0.84)
  return b.geometry()
}

// Snores drift up from the sleeping guard.
function Snores() {
  const mesh = useRef<InstancedMesh>(null!)
  const geometry = useMemo(letter, [])
  const { pose, turn } = useMemo(() => ({ pose: new Object3D(), turn: new Quaternion() }), [])
  const seen = useRef({ count: taps.guard, at: -Infinity })
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock, camera }) => {
    const time = clock.elapsedTime
    if (seen.current.count !== taps.guard)
      seen.current = { count: taps.guard, at: time - seen.current.at > guardDuration ? time : seen.current.at }
    const quiet = smooth(guardDuration, guardDuration + 1, time - seen.current.at)
    turn.setFromAxisAngle(pose.up, -Math.PI / 2).multiply(camera.quaternion)
    for (let i = 0; i < 3; i++) {
      const t = (time * 0.3 + i / 3) % 1
      pose.position.set(sleeper.x + 0.5 + 0.9 * t + 0.2 * Math.sin(t * 7), 1.9 + 2.3 * t, sleeper.z + 0.4)
      pose.quaternion.copy(turn)
      pose.rotateZ(0.25 * Math.sin(t * 6 + i))
      pose.scale.setScalar(quiet * (0.3 + 0.5 * t) * smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t)))
      pose.updateMatrix()
      mesh.current.setMatrixAt(i, pose.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, 3]} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial color={[1.5, 1.35, 1.9]} vertexColors fog={false} />
    </instancedMesh>
  )
}

// Generous, invisible targets for small fingers. `worldHit` finds them by name.
function Targets() {
  const hidden = <meshBasicMaterial visible={false} depthWrite={false} />
  return <>
    <mesh userData={{ castle: 'boss' }} position={[0, 2.5, fortress.terrace]}><boxGeometry args={[3.6, 5.4, 2.6]} />{hidden}</mesh>
    <mesh userData={{ castle: 'guard' }} position={[sleeper.x, 1.5, sleeper.z]}><boxGeometry args={[3.2, 3.6, 2.6]} />{hidden}</mesh>
    <mesh userData={{ castle: 'bats' }} position={[0, 18, -4]}><boxGeometry args={[29, 37, 22]} />{hidden}</mesh>
  </>
}

export function CastleToys() {
  return <><Bats /><Stones /><Snores /><Targets /></>
}
