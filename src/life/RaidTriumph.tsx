import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  CanvasTexture, Color, DoubleSide, Float32BufferAttribute, RingGeometry, SRGBColorSpace,
  type Group, type Mesh, type MeshBasicMaterial,
} from 'three'
import { height, SEA, smooth } from '../world/field'
import type { Raids } from './raids'

// Cross-section from the trailing glow to the raised, white-violet crest.
// Each band samples the ground separately so it bends over banks and hills.
const bands = [
  [-1, .02, '#6310ff', 0],
  [-.7, .05, '#7314ff', .35],
  [-.4, .11, '#801aff', .68],
  [-.2, .22, '#ac44ff', .95],
  [-.07, .42, '#dc94ff', 1],
  [0, .52, '#fff1ff', 1],
  [.08, .35, '#d875ff', .95],
  [.17, .14, '#8624ff', .72],
  [.35, .02, '#6810ff', 0],
] as const
const segments = 256
const directions = Array.from({ length: segments + 1 }, (_, i) => {
  const angle = 2 * Math.PI * i / segments
  return { x: Math.cos(angle), z: Math.sin(angle) }
})

function waveGeometry() {
  const geometry = new RingGeometry(.5, 1, segments, bands.length - 1)
  const colors = []
  for (const [, , tint, alpha] of bands) {
    const color = new Color(tint)
    for (let i = 0; i <= segments; i++) colors.push(color.r, color.g, color.b, alpha)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  return geometry
}

// Echo the gold scrolls and garnet on the leader's breastplate.
function standard(heroes: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = heroes ? '#23568f' : '#ae122b'
  c.fillRect(0, 0, 384, 256)
  c.strokeStyle = '#ffcf60'
  c.lineWidth = 6
  c.strokeRect(10, 10, 364, 236)
  c.translate(192, 128)
  if (heroes) {
    // A rising sun over two hills, for the allies who march together.
    c.fillStyle = '#ffcf60'
    for (let i = 0; i < 9; i++) {
      c.save()
      c.rotate(i * Math.PI / 8 - Math.PI / 2)
      c.fillRect(-5, -92, 10, 32)
      c.restore()
    }
    c.fill(new Path2D('M-50 20 A50 50 0 0 1 50 20Z'))
    c.fillStyle = '#f2ead2'
    c.fill(new Path2D('M-130 82 Q-70 -4 0 52 Q70 -4 130 82Z'))
    return paint(canvas)
  }
  c.lineWidth = 14
  c.lineJoin = 'round'
  for (const side of [-1, 1]) {
    c.setTransform(side, 0, 0, 1, 192, 128)
    c.stroke(new Path2D('M0 85 L0 22 L36 -18 L0 -61 M0 22 Q108 15 121 -79 Q94 -48 60 -49 Q29 -45 53 -21 L71 -30 M0 85 L41 43 L76 57'))
  }
  c.fillStyle = '#3a0c37'
  c.fill(new Path2D('M0 -49 L26 -18 L0 11 L-26 -18Z'))
  return paint(canvas)
}
function paint(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

// Three horns answer each other when the heroes have won.
function horns(audio: AudioContext) {
  for (const [i, pitch] of [196, 247, 294].entries()) {
    const horn = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + i * 0.28
    horn.type = 'triangle'
    horn.frequency.value = pitch
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.09, start + 0.08)
    gain.gain.linearRampToValueAtTime(0, start + 1.5)
    horn.connect(gain).connect(audio.destination)
    horn.start(start)
    horn.stop(start + 1.5)
  }
}

// A short chorus of low voices, unlocked by the first player interaction.
function roar(audio: AudioContext) {
  for (let i = 0; i < 7; i++) {
    const voice = audio.createOscillator()
    const throat = audio.createBiquadFilter()
    const gain = audio.createGain()
    const start = audio.currentTime + i * .09
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(64 + i * 6, start)
    voice.frequency.linearRampToValueAtTime(117 + i * 9, start + .36)
    voice.frequency.linearRampToValueAtTime(51 + i * 4, start + 1.65)
    throat.type = 'bandpass'
    throat.frequency.value = 510 + i * 45
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(.055, start + .18)
    gain.gain.linearRampToValueAtTime(0, start + 1.65)
    voice.connect(throat).connect(gain).connect(audio.destination)
    voice.start(start)
    voice.stop(start + 1.65)
  }
}

export function RaidTriumph({ raids }: { raids: Raids }) {
  const flag = useRef<Group>(null!)
  const cloth = useRef<Mesh>(null!)
  const wave = useRef<Mesh>(null!)
  const geometry = useMemo(waveGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const texture = useMemo(() => standard(raids.shadow), [raids])
  const audio = useRef<AudioContext | null>(null)
  const cheering = useRef(false)
  useEffect(() => {
    function unlock() {
      if (!window.AudioContext) return
      audio.current ??= new AudioContext()
      void audio.current.resume()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      void audio.current?.close()
      audio.current = null
      texture.dispose()
    }
  }, [texture])
  useFrame(({ clock }) => {
    const { banner, cheerAge, boss, phase } = raids
    if (phase === 'triumph' && !cheering.current && audio.current?.state === 'running') (raids.shadow ? horns : roar)(audio.current)
    cheering.current = phase === 'triumph'
    flag.current.visible = !!banner
    wave.current.visible = false
    if (!banner) return
    flag.current.position.set(banner.x, banner.y, banner.z)
    flag.current.scale.setScalar(phase === 'triumph' ? smooth(.35, 1.1, cheerAge) : 1)
    const pos = cloth.current.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 1.8
      pos.setZ(i, .09 * x * Math.sin(3 * x - clock.elapsedTime * 5 + pos.getY(i) * .5))
    }
    pos.needsUpdate = true
    if (phase !== 'triumph' || cheerAge < .95) return
    const center = boss ?? banner
    const ring = wave.current
    ring.visible = true
    const progress = smooth(.95, 4.45, cheerAge)
    const radius = 1 + 44 * progress
    const width = Math.min(radius * .85, 2.8 + progress * 2)
    const points = geometry.attributes.position
    let index = 0
    for (const [offset, lift] of bands) {
      const r = radius + offset * width
      for (const dir of directions) {
        const x = center.x + dir.x * r
        const z = center.z + dir.z * r
        points.setXYZ(index++, x, Math.max(SEA, height(x, z)) + .38 + lift, z)
      }
    }
    points.needsUpdate = true
    const material = ring.material as MeshBasicMaterial
    material.opacity = smooth(.95, 1.15, cheerAge) * (1 - smooth(3.55, 4.45, cheerAge))
  })
  return <>
    <group ref={flag} visible={false}>
      <mesh position-y={3.6}>
        <cylinderGeometry args={[.075, .12, 7.2, 8]} />
        <meshStandardMaterial color="#492637" />
      </mesh>
      <mesh position-y={7.4}>
        <octahedronGeometry args={[.32]} />
        <meshStandardMaterial color="#ffca59" />
      </mesh>
      <mesh ref={cloth} position={[1.84, 5.84, 0]}>
        <planeGeometry args={[3.6, 2.4, 24, 6]} />
        <meshBasicMaterial map={texture} side={DoubleSide} />
      </mesh>
    </group>
    <mesh ref={wave} geometry={geometry} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial vertexColors transparent depthWrite={false} side={DoubleSide}
        forceSinglePass fog={false} toneMapped={false} />
    </mesh>
  </>
}
