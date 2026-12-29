import { InstancedBufferAttribute, type InstancedMesh, type Matrix4, type WebGLProgramParametersWithUniforms } from 'three'

// Project height in CSS pixels. The render governor can change the internal
// resolution without triggering a second change in model detail.
export class ActorLod {
  private states = new WeakMap<object, { near: boolean; fade: number }>()
  private step = 0
  private depth = [0, 0, 0, 0]
  private focal = 0

  setView(projection: Matrix4, inverse: Matrix4, height: number, dt: number) {
    this.step = dt / .25
    this.focal = height * projection.elements[5] / 2
    for (let i = 0; i < 4; i++) this.depth[i] = -inverse.elements[4 * i + 2]
  }

  detail(actor: object, x: number, y: number, z: number, height: number) {
    const [a, b, c, d] = this.depth
    const depth = a*x + b*y + c*z + d
    const pixels = this.focal * height / Math.max(0.1, depth)
    let state = this.states.get(actor)
    if (!state) {
      state = { near: pixels > 72, fade: pixels > 72 ? 1 : 0 }
      this.states.set(actor, state)
    }
    if (pixels > 72) state.near = true
    else if (pixels < 55) state.near = false
    state.fade = state.near ? Math.min(1, state.fade + this.step) : Math.max(0, state.fade - this.step)
    return state.fade
  }
}

// Both levels use the same screen-space noise and opposite comparisons.
// A signed threshold selects the level without blending or sorting surfaces.
type Shader = WebGLProgramParametersWithUniforms
function dither(shader: Shader, declaration: string) {
  shader.fragmentShader = declaration + '\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
    #include <clipping_planes_fragment>
    if (abs(lodFade) < 1.) {
      float noiseValue = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      if (lodFade > 0. ? noiseValue >= lodFade : noiseValue < 1. + lodFade) discard;
    }`)
}

export function instanceFade(shader: Shader) {
  shader.vertexShader = 'attribute float detailWeight; flat varying float lodFade;\n' +
    shader.vertexShader.replace('#include <project_vertex>', 'lodFade = detailWeight;\n#include <project_vertex>')
  dither(shader, 'flat varying float lodFade;')
}

export function uniformFade(weight: { value: number }) {
  return (shader: Shader) => {
    shader.uniforms.lodFade = weight
    dither(shader, 'uniform float lodFade;')
  }
}

function append(mesh: InstancedMesh, matrix: Matrix4, weight: number) {
  let attribute = mesh.geometry.getAttribute('detailWeight')
  if (!attribute) {
    attribute = new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1)
    mesh.geometry.setAttribute('detailWeight', attribute)
  }
  if (!mesh.count) attribute.needsUpdate = true
  attribute.setX(mesh.count, weight)
  mesh.setMatrixAt(mesh.count++, matrix)
}

export function drawLod(near: InstancedMesh, far: InstancedMesh, fade: number, matrix: Matrix4) {
  if (fade > 0) append(near, matrix, fade)
  if (fade < 1) append(far, matrix, fade - 1)
}
