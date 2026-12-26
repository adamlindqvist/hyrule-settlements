import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferAttribute, BufferGeometry, Color, Curve, DoubleSide, IcosahedronGeometry, MeshBasicMaterial, Object3D,
  TubeGeometry, Vector3, type InstancedMesh, type Mesh,
} from 'three'
import {
  bombPosition, crater, fountain, gesture, maxBombs, spellArrival, spellPoint, spellProgress, type Bomb, type Eruption,
} from '../life/eruption'
import { goron, height, random, smooth, volcano } from './field'
import { Batch, tau } from './geometry'

const rgb = (r: number, g: number, b: number) => new Color().setRGB(r, g, b)
const white = rgb(5.5, 3.1, 0.8), orange = rgb(3.4, 0.85, 0.08), ember = rgb(1.1, 0.12, 0.02), rock = rgb(0.07, 0.045, 0.05)
const violet = rgb(2.4, 0.5, 4.6)
const dustColor = new Color('#d9bf98')

const drops = 210
const flashes = 18
const cinders = 80
const chips = 12
const dust = 7
const gravity = 13
const up = new Vector3(0, 1, 0)

// Uneven facets, so the unlit blobs keep some shape.
function clod() {
  const geometry = new IcosahedronGeometry(1, 0)
  const rand = random(911)
  const colors = new Float32Array(geometry.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 9) colors.fill(0.62 + 0.38 * rand(), i, i + 9)
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

const cool = (color: Color, t: number) =>
  t < 0.35 ? color.lerpColors(white, orange, t / 0.35) : color.lerpColors(orange, ember, Math.min(1, (t - 0.35) / 0.65))

// The lava fountain, the bombs and everything that breaks off them share one
// draw call. Positions follow from the age alone, so nothing accumulates.
function Molten({ eruption }: { eruption: Eruption }) {
  const mesh = useRef<InstancedMesh>(null!)
  const geometry = useMemo(clod, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const { pose, color, velocity, jets, debris } = useMemo(() => {
    const rand = random(77123)
    return {
      pose: new Object3D(), color: new Color(), velocity: new Vector3(),
      jets: Array.from({ length: drops }, (_, i) => {
        const a = tau * rand(), spread = 1.2 + 8.3 * rand() ** 1.3
        const z = Math.cos(a) * spread
        return {
          phase: rand(), threshold: 0.85 * (i / drops),
          // Spare the town, which sits right below the southern rim.
          x: Math.sin(a) * spread, z: z > 0 ? z * 0.45 : z,
          y: 17 + 17 * rand() * (1 - spread / 15), size: 0.6 + 0.95 * rand() ** 2,
        }
      }),
      debris: Array.from({ length: Math.max(chips, flashes) }, (_, i) => ({
        angle: tau * (i + 0.7 * rand()) / chips, out: 2.4 + 3.4 * rand(), y: 5 + 6 * rand(), size: 0.16 + 0.26 * rand(),
      })),
    }
  }, [])
  useFrame(({ clock }) => {
    const { age, active, bombs } = eruption
    const m = mesh.current
    m.count = 0
    if (!active) return
    const put = (size: number) => {
      pose.scale.multiplyScalar(size)
      pose.updateMatrix()
      m.setMatrixAt(m.count, pose.matrix)
      m.setColorAt(m.count++, color)
      pose.scale.setScalar(1)
      pose.rotation.set(0, 0, 0)
    }

    const arrival = (age - spellArrival) / 1.1
    if (arrival > 0 && arrival < 1) for (let i = 0; i < flashes; i++) {
      const d = debris[i], a = tau * i / flashes, r = 13 * (1 - (1 - arrival) ** 2)
      pose.position.set(crater.x + Math.sin(a) * r, crater.y + 1 + d.y * arrival * 1.4, crater.z + Math.cos(a) * r)
      color.copy(violet)
      put((0.8 + d.size * 2) * Math.sin(Math.PI * Math.sqrt(arrival)))
    }

    for (const p of jets) {
      const life = (2 * p.y + 9) / gravity
      const t = ((age / life + p.phase) % 1) * life
      // The pressure when this drop left the crater decides if it exists.
      const pressure = fountain(age - t)
      if (pressure <= p.threshold) continue
      const lift = p.y * (0.72 + 0.28 * pressure)
      velocity.set(p.x, lift - gravity * t, p.z)
      pose.position.set(volcano.x + p.x * t, 40.5 + lift * t - gravity * t * t / 2, volcano.z + p.z * t)
      const speed = velocity.length()
      pose.quaternion.setFromUnitVectors(up, velocity.divideScalar(speed))
      pose.scale.set(1, 1 + speed * 0.045, 1)
      cool(color, t / life)
      put(p.size * smooth(0, 0.12, t) * (1 - 0.45 * t / life))
    }

    // Glowing cinders drift down over the terraces in Goron.
    for (let i = 0; i < cinders; i++) {
      const life = 4.4 + (i % 7) * 0.3, t = (age / life + i * 0.618) % 1
      const born = fountain(age - t * life)
      if (born < 0.1) continue
      const a = i * 2.4, r = 25 * Math.sqrt((i + 0.5) / cinders)
      pose.position.set(goron.x + Math.sin(a) * r + 1.3 * Math.sin(t * 7 + i), 45 - 30 * t, goron.z - 5 + 0.8 * Math.cos(a) * r)
      pose.rotation.set(age * 2 + i, i, 0)
      cool(color, 0.25 + 0.75 * t)
      put(0.17 * born * smooth(0, 0.1, t) * (1 - smooth(0.85, 1, t)))
    }

    for (const [n, b] of bombs.entries()) {
      const flight = age - b.launch, after = age - b.lands
      if (flight < 0) continue
      if (after < 0) {
        const p = bombPosition(b, age)
        pose.position.set(p.x, p.y, p.z)
        pose.rotation.set(age * 3.1 + n, age * 2.3, n)
        color.lerpColors(orange, white, 0.35 + 0.25 * Math.sin(clock.elapsedTime * 17 + n))
        put((b.direct ? 2 : 1.25) * smooth(0, 0.3, flight))
        // Sparks shed along the last stretch of the arc.
        for (let i = 1; i <= 5; i++) {
          if (flight < i * 0.055) break
          const q = bombPosition(b, age - i * 0.055)
          pose.position.set(q.x, q.y, q.z)
          cool(color, 0.15 + i * 0.13)
          put((b.direct ? 1.6 : 1) * (0.95 - i * 0.14))
        }
        continue
      }
      if (after < 1.5) for (let i = 0; i < chips; i++) {
        const d = debris[i]
        const y = d.y * after - gravity * after * after / 2
        if (y < -1) continue
        pose.position.set(b.x + Math.sin(d.angle + n) * d.out * after, b.y + 1.2 + y, b.z + Math.cos(d.angle + n) * d.out * after)
        cool(color, after / 1.4)
        put(d.size * (1 - smooth(0.7, 1.5, after)) * (b.direct ? 2.4 : 1.5))
      }
      if (b.building || b.plot) continue
      // On open ground it stays where it fell, and cools into a stone.
      pose.position.set(b.x, b.y + 0.35, b.z)
      pose.rotation.set(n, n * 2, 0)
      color.lerpColors(orange, rock, smooth(0.4, 8, after))
      put(1.05 * (1 - smooth(39, 42, age)))
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })
  const capacity = drops + flashes + cinders + maxBombs * (6 + chips)
  useEffect(() => {
    // Create the colour buffer up front, so the first eruption does not recompile.
    for (let i = 0; i < capacity; i++) mesh.current.setColorAt(i, orange)
  }, [capacity])
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, capacity]} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial vertexColors fog={false} />
    </instancedMesh>
  )
}

// The dust thrown up where a bomb lands.
function Dust({ eruption }: { eruption: Eruption }) {
  const mesh = useRef<InstancedMesh>(null!)
  const capacity = maxBombs * dust
  const { geometry, pose } = useMemo(() => {
    const b = new Batch()
    b.blob(0, 0, 0, 1.15, 0.9, 1, 6, '#ffffff', random(5521))
    return { geometry: b.geometry(), pose: new Object3D() }
  }, [])
  useEffect(() => {
    for (let i = 0; i < capacity; i++) mesh.current.setColorAt(i, dustColor)
    return () => geometry.dispose()
  }, [geometry, capacity])
  useFrame(() => {
    const { age, active, bombs } = eruption
    const m = mesh.current
    m.count = 0
    if (!active) return
    for (const [n, b] of bombs.entries()) {
      const t = (age - b.lands) / 1.3
      if (t <= 0 || t >= 1) continue
      for (let i = 0; i < dust; i++) {
        const a = tau * i / dust + n, r = b.radius * (0.35 + 0.75 * (1 - (1 - t) ** 3))
        pose.position.set(b.x + Math.sin(a) * r, b.y + 0.5 + 1.7 * t, b.z + Math.cos(a) * r)
        pose.rotation.set(0, a, 0)
        pose.scale.setScalar((0.6 + 0.7 * t) * smooth(0, 0.15, t) * (1 - smooth(0.4, 1, t)))
        pose.updateMatrix()
        m.setMatrixAt(m.count++, pose.matrix)
      }
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, capacity]} frustumCulled={false} raycast={() => null}>
      <surfaceMaterial kind="plaster" vertexColors flatShading />
    </instancedMesh>
  )
}

const bands = [0, 0.3, 0.6, 0.84, 1]
const sectors = 40

// Red circles that follow the ground and fill up until the bomb arrives.
function Warnings({ eruption }: { eruption: Eruption }) {
  const shown = useRef<Bomb[] | null>(null)
  const { geometry, material, age } = useMemo(() => {
    const geometry = new BufferGeometry()
    const vertices = maxBombs * bands.length * sectors
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3))
    // Distance from the middle, launch and landing time.
    geometry.setAttribute('target', new BufferAttribute(new Float32Array(vertices * 3), 3))
    const index: number[] = []
    for (let n = 0; n < maxBombs; n++) for (let j = 1; j < bands.length; j++) for (let i = 0; i < sectors; i++) {
      const at = (band: number, sector: number) => (n * bands.length + band) * sectors + sector % sectors
      index.push(at(j - 1, i), at(j, i), at(j, i + 1), at(j - 1, i), at(j, i + 1), at(j - 1, i + 1))
    }
    geometry.setIndex(index)
    geometry.setDrawRange(0, 0)
    const age = { value: 0 }
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.age = age
      shader.vertexShader = 'attribute vec3 target; varying vec3 vTarget;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTarget = target;')
      shader.fragmentShader = 'varying vec3 vTarget; uniform float age;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `
          float wait = (age - vTarget.y) / (vTarget.z - vTarget.y);
          if (wait < 0. || wait > 1.) discard;
          float edge = smoothstep(.83, .86, vTarget.x);
          float fill = 1. - smoothstep(wait * .84 - .03, wait * .84, vTarget.x);
          float beat = .75 + .25 * sin(age * mix(6., 15., wait));
          diffuseColor.rgb = mix(vec3(.9, .01, .01), vec3(1.5, .015, .015), edge);
          diffuseColor.a = max(edge * .92 * beat, .42 * fill) * smoothstep(0., .07, wait);
        `)
    }
    return { geometry, material, age }
  }, [])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])
  useFrame(() => {
    age.value = eruption.age
    const { bombs } = eruption
    if (shown.current === bombs) return
    shown.current = bombs
    const position = geometry.getAttribute('position'), target = geometry.getAttribute('target')
    let i = 0
    for (const b of bombs) for (const band of bands) for (let s = 0; s < sectors; s++) {
      const a = tau * s / sectors, r = band * b.radius
      const x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r
      position.setXYZ(i, x, (b.town ? b.y : Math.max(0, height(x, z))) + 0.12, z)
      target.setXYZ(i++, band, b.launch, b.lands)
    }
    position.needsUpdate = target.needsUpdate = true
    geometry.setDrawRange(0, bombs.length * (bands.length - 1) * sectors * 6)
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

class SpellCurve extends Curve<Vector3> {
  constructor() {
    super()
  }
  getPoint(t: number, out = new Vector3()) {
    return out.copy(spellPoint(t))
  }
}

// Ganondorf gathers dark energy above his hands and hurls it at the crater.
function Spell({ eruption }: { eruption: Eruption }) {
  const orb = useRef<Mesh>(null!)
  const { curve, tube, material, head, point } = useMemo(() => {
    const curve = new SpellCurve()
    const head = { value: -1 }
    const material = new MeshBasicMaterial({ fog: false })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.head = head
      shader.vertexShader = 'uniform float head; varying float behind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        behind = (head - uv.x) / .34;
        float girth = behind < 0. || behind > 1. ? 0. : pow(1. - behind, .8) * smoothstep(0., .04, behind);
        // Narrow beside Ganondorf, and wide enough to follow from the village.
        transformed -= normal * (1. - girth * mix(.5, 1.25, smoothstep(0., .3, uv.x)));
      `)
      shader.fragmentShader = 'varying float behind;\n' + shader.fragmentShader.replace('#include <color_fragment>',
        'diffuseColor.rgb = mix(vec3(3.2, 1.1, 5.4), vec3(.62, .03, 1.7), smoothstep(0., .75, behind));')
    }
    return { curve, tube: new TubeGeometry(curve, 110, 1, 7), material, head, point: new Vector3() }
  }, [])
  useEffect(() => () => {
    tube.dispose()
    material.dispose()
  }, [tube, material])
  useFrame(({ clock }) => {
    const { age } = eruption
    const progress = spellProgress(age)
    // Let the tail follow the head into the crater.
    head.value = eruption.active && progress > 0 ? progress : -1
    const flying = Math.min(1, Math.max(0, progress))
    curve.getPoint(flying, point)
    orb.current.position.copy(point)
    orb.current.rotation.set(clock.elapsedTime * 2.1, clock.elapsedTime * 3.3, 0)
    const size = progress <= 0 ? 0.62 * gesture(age) * smooth(0.25, 1, age) : (0.62 + 1.1 * smooth(0, 0.3, flying))
    orb.current.scale.setScalar(eruption.active && progress < 1 ? size * (1 + 0.1 * Math.sin(clock.elapsedTime * 21)) : 0)
  })
  return <>
    <mesh geometry={tube} material={material} frustumCulled={false} raycast={() => null} />
    <mesh ref={orb} scale={0} frustumCulled={false} raycast={() => null}>
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial color={violet} fog={false} />
    </mesh>
  </>
}

export function EruptionEffects({ eruption }: { eruption: Eruption }) {
  return <>
    <Spell eruption={eruption} />
    <Molten eruption={eruption} />
    <Dust eruption={eruption} />
    <Warnings eruption={eruption} />
  </>
}
