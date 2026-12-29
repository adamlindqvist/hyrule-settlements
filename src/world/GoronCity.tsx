import { glow as fierce } from '../render/glow'
import '../render/SurfaceMaterial'
import { GoronBuildings } from '../build/GoronBuildings'
import { facing, starterPlots, terraceAt } from '../build/goronPlots'
import { useGame } from '../store'
import { GoronLife } from '../life/GoronLife'
import { fireModel } from '../life/campModel'
import { goron } from './field'
import type { goronModel } from './goronModel'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh, type Mesh, type PointLight } from 'three'
import { anvil, hammerTempo, hearth } from './goronLayout'
import { tau } from './geometry'
import { lavaFog, volcanoFog } from './volcanoFog'
import { magmaGLSL } from './lava'
import { heat, planTownBombs, type Eruption } from '../life/eruption'

function PlazaFire() {
  const fire = useMemo(fireModel, [])
  const flames = useRef<Mesh>(null!)
  const glow = useRef<PointLight>(null!)
  useEffect(() => () => fire.dispose(), [fire])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const flicker = 0.12 * Math.sin(t * 7) + 0.07 * Math.cos(t * 13)
    flames.current.scale.y = 3.2 * (1 + flicker)
    flames.current.rotation.y = 0.32 * Math.sin(t * 3)
    glow.current.intensity = 8 * (1 + flicker)
  })
  return (
    <group position={hearth}>
      <mesh ref={flames} geometry={fire} position-y={0.17} scale={[1.65, 3.2, 1.65]}>
        <meshBasicMaterial vertexColors color={fierce.fire} onBeforeCompile={volcanoFog} />
      </mesh>
      <pointLight ref={glow} position-y={1.15} color="#ff8529" distance={4.6} intensity={8} />
    </group>
  )
}

// Spark bursts share the hammer's clock. A second, slower stream of embers
// rises above the furnace, the lava channel and the plaza fire.
function Embers({ forge = false, eruption }: { forge?: boolean; eruption: Eruption }) {
  const mesh = useRef<InstancedMesh>(null!)
  const mote = useMemo(() => new Object3D(), [])
  useFrame(({ clock, camera }) => {
    mesh.current.visible = Math.hypot(camera.position.x - goron.x, camera.position.z - goron.z) < 100 &&
      // Nobody hammers during an eruption.
      !(forge && eruption.active && eruption.age > 6)
    if (!mesh.current.visible) return
    const t = clock.elapsedTime
    for (let slot = 0; slot < mesh.current.count; slot++) {
      const i = forge ? slot : slot + 30
      const a = i * 2.4
      if (i < 14) {
        const f = Math.min(1, ((t * hammerTempo) % tau) / 2.4)
        const r = f * (0.62 + 0.58 * Math.sin(i * 17))
        mote.position.set(
          anvil.x + Math.cos(a) * r,
          1.15 + f * (1 - f) * (2.5 + i * 0.15),
          anvil.z + Math.sin(a) * r,
        )
        mote.scale.setScalar(0.078 * (1 - f))
      } else if (i < 60) {
        const f = (t * (0.27 + 0.1 * Math.cos(a)) + i * 0.618) % 1
        const furnace = i < 30
        mote.position.set(
          (furnace ? 0 : 22) + Math.sin(a + f * 2) * (furnace ? 0.7 : 1.55),
          (furnace ? 0.67 : 15.5) + f * (furnace ? 2.16 : 6.5),
          furnace ? 0.72 + 0.5 * Math.cos(a) : 4 * Math.cos(a) + f,
        )
        mote.scale.setScalar(0.07 * Math.sin(f * Math.PI))
      } else {
        const f = (t * (0.43 + 0.09 * Math.cos(a)) + i * 0.618) % 1
        mote.position.set(
          hearth[0] + 0.55 * Math.sin(a + f * 3),
          hearth[1] + 0.72 + f * 2.14,
          hearth[2] + 0.48 * Math.cos(a + f * 2),
        )
        mote.scale.setScalar(0.065 * Math.sin(f * Math.PI))
      }
      mote.updateMatrix()
      mesh.current.setMatrixAt(slot, mote.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, forge ? 30 : 42]} frustumCulled={false}>
      <octahedronGeometry />
      <meshBasicMaterial color={[4, 2.4, 0.5]} />
    </instancedMesh>
  )
}

export function GoronCity({ model, eruption }: { model: ReturnType<typeof goronModel>; eruption: Eruption }) {
  const plots = useGame(s => s.world.goronPlots ?? starterPlots)
  const time = useRef({ value: 0 })
  const surge = useRef({ value: 0 })
  useEffect(() => {
    useGame.setState({ startEruption: () => {
      if (eruption.active) return false
      eruption.begin(planTownBombs(useGame.getState().world.goronPlots ?? starterPlots, Math.random))
      return true
    } })
    return () => useGame.setState({ startEruption: null, eruption: null })
  }, [eruption])
  useFrame((_, dt) => {
    eruption.tick(Math.min(dt, 0.15))
    if (useGame.getState().eruption !== eruption.stage) useGame.setState({ eruption: eruption.stage })
    surge.current.value = heat(eruption.age)
    time.current.value += Math.min(dt, 0.1) * (1 + 1.4 * surge.current.value)
  })
  useEffect(
    () => () => {
      for (const geo of Object.values(model)) geo.dispose()
    },
    [model],
  )
  return (
    <group position={[goron.x, 0, goron.z]}>
      <GoronBuildings eruption={eruption} />
      <GoronLife eruption={eruption} />
      <PlazaFire />
      <Embers eruption={eruption} />
      {plots.map((p, i) => p.kind === 'lavaForge' &&
        <group key={i} position={[p.x, terraceAt(p), p.z]} rotation-y={facing(p)}><Embers forge eruption={eruption} /></group>)}
      <mesh geometry={model.city} castShadow receiveShadow>
        <surfaceMaterial kind="natural" vertexColors side={DoubleSide} onBeforeCompile={volcanoFog} />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial vertexColors color={fierce.window} side={DoubleSide} onBeforeCompile={volcanoFog} />
      </mesh>
      <mesh geometry={model.lava}>
        <meshBasicMaterial
          vertexColors
          side={DoubleSide}
          onBeforeCompile={(shader) => {
            lavaFog(shader)
            shader.uniforms.flowTime = time.current
            shader.uniforms.heat = surge.current
            shader.vertexShader =
              'attribute float across; varying vec2 stream;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\nstream = vec2(across,position.z-position.y);',
              )
            shader.fragmentShader =
              'varying vec2 stream; uniform float flowTime, heat;\n' + magmaGLSL +
              shader.fragmentShader.replace(
                '#include <color_fragment>',
                `
            #include <color_fragment>
            diffuseColor.rgb = magma(stream, flowTime) * (1. + .55 * heat);
          `,
              )
          }}
        />
      </mesh>
    </group>
  )
}
