import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { bank, riverBank, random, smooth, LIMIT, SOUTH, SEA } from './field'
import { splitIntoTiles } from './tiles'
import { useGame } from '../store'
import { foothillFog } from './volcanoFog'

// Draw directly on both surfaces so the dashes follow the banks without
// floating, flickering or intercepting a tap. Keep them legible at low zoom.
function useFieldMaterial(kind: 'ground' | 'water') {
  const building = useGame((s) => s.paletteOpen || s.action.mode !== 'explore')
  const boundary = useRef({ value: 0 })
  const density = useRef({ value: 1 })
  useFrame(({ gl }, dt) => {
    density.current.value = gl.getPixelRatio()
    const opacity = boundary.current
    const target = building ? 1 : 0
    opacity.value += (target - opacity.value) * Math.min(1, dt * 12)
    if (Math.abs(target - opacity.value) < 0.001) opacity.value = target
  })
  const material = useMemo(() => {
    const material = new SurfaceMaterial({ kind, vertexColors: true })
    material.onBeforeCompile = (shader) => {
      foothillFog(shader)
      shader.uniforms.boundary = boundary.current
      shader.uniforms.density = density.current
      shader.vertexShader = 'varying vec2 field;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfield = position.xz;',
      )
      shader.fragmentShader = 'varying vec2 field;\nuniform float boundary, density;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
        #include <fog_fragment>
        if (boundary > 0.) {
          vec2 p = abs(field);
          float side = p.x - ${LIMIT.toFixed(1)};
          float end = max(-field.y - ${LIMIT.toFixed(1)}, field.y - ${SOUTH.toFixed(1)});
          float edge = max(side, end);
          float along = side > end ? p.y : p.x;
          // Keep the outline legible in screen pixels, including on Retina displays.
          float pixel = max(length(vec2(dFdx(edge), dFdy(edge))), .001);
          float unit = pixel * density;
          float width = max(.085, 2. * unit);
          float dist = abs(edge) - width;
          float rim = 1. - smoothstep(unit, 2. * unit, dist);
          float ink = 1. - smoothstep(-pixel, pixel, dist);
          float dash = abs(mod(along + 2., 4.) - 2.);
          float aa = clamp(fwidth(along), .01, .7);
          float stripe = 1. - smoothstep(1.3 - aa, 1.3 + aa, dash);
          float outside = smoothstep(0., unit, edge);
          // Painted in linear light. The post chain applies the tone curve.
          vec3 surface = mix(gl_FragColor.rgb, vec3(.16, .018, .014), .38 * outside);
          surface = mix(surface, vec3(.03, .009, .003), .94 * rim);
          vec3 paint = mix(vec3(1.5, .30, .015), vec3(1.7, 1.5, .55), stripe);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(surface, paint, ink), boundary);
        }`,
      )
    }
    return material
  }, [kind])
  useEffect(() => () => material.dispose(), [material])
  return material
}

export function Terrain({ geometry }: { geometry: BufferGeometry }) {
  const material = useFieldMaterial('ground')
  const tiles = useMemo(() => splitIntoTiles(geometry, 64), [geometry])
  useEffect(() => () => {
    geometry.dispose()
    for (const tile of tiles) tile.dispose()
  }, [geometry, tiles])
  return tiles.map((tile, i) => (
    <mesh key={i} name="terrain" geometry={tile} material={material} receiveShadow />
  ))
}

export function Water({ lake }: { lake?: (x: number, z: number) => number }) {
  const water = useGame((s) => s.world.water)
  const material = useFieldMaterial('water')
  const half = (LIMIT + 4) * 2
  const riverBed = useMemo(() => {
    const width = 2 * half + 1
    const depths = new Float32Array(761 * width)
    for (let j = 0; j <= 760; j++)
      for (let i = 0; i < width; i++)
        depths[j * width + i] = -riverBank((i - half) * 0.5, j * 0.5 - 190)
    return depths
  }, [half])
  const river = useMemo(() => {
    const vertices: number[] = [],
      colors: number[] = [],
      indices: number[] = []
    const shallow = new Color('#80ebce'),
      deep = new Color('#189bd1'),
      foam = new Color('#e3fff6')
    const paint = new Color()
    const rand = random(177)
    // Share vertices across the river and painted channels. Keep a dry margin
    // under the banks so the terrain, not the mesh cutoff, defines the shore.
    const row = new Int32Array(2 * half + 1).fill(-1)
    for (let j = 0; j <= 760; j++) {
      const z = j * 0.5 - 190
      let left = -1, aboveLeft = -1
      for (let i = 0; i < row.length; i++) {
        const x = (i - half) * 0.5
        const base = riverBed[j * row.length + i]
        const depth = lake ? Math.max(base, -lake(x, z)) : water?.length ? -bank(x, z) : base
        const above = row[i]
        const tint = 0.92 + rand() * 0.14
        if (depth < -2) {
          left = row[i] = -1
          aboveLeft = above
          continue
        }
        paint
          .copy(shallow)
          .lerp(deep, smooth(0.14, 4.8, depth) * 0.94)
          .lerp(foam, 1 - smooth(-0.04, 0.4, depth))
          .multiplyScalar(tint)
        const a = vertices.length / 3
        vertices.push(x, 0, z)
        colors.push(paint.r, paint.g, paint.b)
        if (aboveLeft >= 0 && left >= 0 && above >= 0)
          indices.push(aboveLeft, left, above, left, a, above)
        left = row[i] = a
        aboveLeft = above
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }, [water, lake, riverBed, half])
  useEffect(() => () => river.dispose(), [river])
  return (
    <group position-y={SEA}>
      <mesh geometry={river} material={material} receiveShadow />
    </group>
  )
}
