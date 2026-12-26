import { glow as fierce } from '../render/glow'
import '../render/SurfaceMaterial'
import { GoronBuildings } from '../build/GoronBuildings'
import { facing, starterPlots, terraceAt } from '../build/goronPlots'
import { useGame } from '../store'
import { target } from '../save'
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
function Embers({ forge = false }: { forge?: boolean }) {
  const mesh = useRef<InstancedMesh>(null!)
  const mote = useMemo(() => new Object3D(), [])
  useFrame(({ clock, camera }) => {
    mesh.current.visible = Math.hypot(camera.position.x - goron.x, camera.position.z - goron.z) < 100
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

export function GoronCity({ model }: { model: ReturnType<typeof goronModel> }) {
  const plots = useGame(s => s.world.goronPlots ?? starterPlots)
  const time = useRef({ value: 0 })
  useFrame(({ clock }) => {
    time.current.value = clock.elapsedTime
    const game = useGame.getState()
    const nearby = Math.hypot(target.x - goron.x, target.z - goron.z) < 33
    if (nearby !== game.inGoron) {
      if (game.action.mode === 'goron' || (game.action.mode === 'explore' && (nearby || game.action.goron !== undefined))) game.cancel()
      useGame.setState({ inGoron: nearby, paletteOpen: false })
    }
  })
  useEffect(
    () => () => {
      for (const geo of Object.values(model)) geo.dispose()
    },
    [model],
  )
  return (
    <group position={[goron.x, 0, goron.z]}>
      <GoronBuildings />
      <GoronLife />
      <PlazaFire />
      <Embers />
      {plots.map((p, i) => p.kind === 'lavaForge' &&
        <group key={i} position={[p.x, terraceAt(p), p.z]} rotation-y={facing(p)}><Embers forge /></group>)}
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
            shader.vertexShader =
              'attribute float across; varying vec2 stream;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\nstream = vec2(across,position.z-position.y);',
              )
            shader.fragmentShader =
              'varying vec2 stream; uniform float flowTime;\n' +
              shader.fragmentShader.replace(
                '#include <color_fragment>',
                `
            #include <color_fragment>
            float u = stream.x;
            float v = stream.y*.87-flowTime*1.65;
            float vein = u + .20*sin(v*.65) + .09*sin(v*1.33+u*5.);
            float width = .20 + .095*cos(v*1.31);
            float hot = 1.-smoothstep(width-.035,width,abs(vein));
            float streak = 1.-smoothstep(.03,.07,abs(vein-.53-.1*cos(v*1.8)));
            vec3 magma = mix(vec3(1.,.22,.004),vec3(.82,.043,.005),smoothstep(.46,1.,abs(u)));
            diffuseColor.rgb = mix(magma * 1.5,vec3(4.2,1.9,.12),max(hot,.65*streak));
          `,
              )
          }}
        />
      </mesh>
    </group>
  )
}
