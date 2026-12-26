import {
  BufferGeometry, Color, DepthTexture, Float32BufferAttribute, Fog, GLSL3, HalfFloatType, LinearFilter, Matrix4, Mesh,
  NearestFilter, NoBlending, AdditiveBlending, OrthographicCamera, RawShaderMaterial, RGBAFormat, RGFormat, Scene,
  Texture, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type IUniform, type Object3D, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { MotionVectors } from './motion'
import * as shaders from './passes'
import { Governor, levels } from './quality'
import { shared, sunDirection } from './shared'

const bloomLevels = 4
// Beyond this the temporal filter hides the difference, but a tablet feels it.
const pixelBudget = 2e6
const halton = (i: number, base: number) => {
  let f = 1, r = 0
  for (; i; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}
const jitters = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5])

function pass(fragmentShader: string, uniforms: Record<string, IUniform>) {
  return new RawShaderMaterial({
    glslVersion: GLSL3, fragmentShader, uniforms,
    vertexShader: 'in vec3 position;\n' + shaders.fullscreenVertex,
    depthTest: false, depthWrite: false, blending: NoBlending,
  })
}
const target = (options = {}) => new WebGLRenderTarget(1, 1, {
  type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter,
  depthBuffer: false, generateMipmaps: false, ...options,
})

export class Pipeline {
  readonly governor = new Governor()
  private scene = target({ depthBuffer: true, minFilter: NearestFilter, magFilter: LinearFilter })
  private occlusion = [target(), target()]
  private composite = target()
  private history = [target(), target()]
  private velocity = target({ format: RGFormat, minFilter: NearestFilter, magFilter: NearestFilter })
  private bloom = Array.from({ length: bloomLevels }, () => target())
  private motion = new MotionVectors()
  private triangle = new Mesh(new BufferGeometry())
  private stage = new Scene()
  private flat = new OrthographicCamera()
  private size = new Vector2()
  private jitter = new Vector2()
  private frame = 0
  private stale = true
  private drawn = new Vector2()
  private clearColor = new Color()

  private projection = new Matrix4()
  private viewProjection = new Matrix4()
  private previousViewProjection = new Matrix4()
  private common = {
    depthMap: { value: null as Texture | null },
    inverseProjection: { value: new Matrix4() },
    projection: { value: new Matrix4() },
    cameraWorld: { value: new Matrix4() },
    clip: { value: new Vector2() },
    frame: { value: 0 },
    reproject: { value: new Matrix4() },
    jitterOffset: { value: new Vector2() },
    velocityMap: { value: this.velocity.texture },
    surfaces: shared.surfaces, seconds: shared.seconds, blood: shared.blood,
  }
  private uniforms = {
    sunView: { value: new Vector3() }, half: { value: new Vector2() }, pixelScale: { value: 1 },
    source: { value: null as Texture | null }, first: { value: 0 }, history: { value: null as Texture | null },
    samples: { value: 8 }, contact: { value: true }, steps: { value: 16 },
    reset: { value: 1 }, shutter: { value: 0 }, exposure: { value: 1.06 }, fogColor: { value: new Color() },
  }
  private ao = pass(shaders.occlusionFragment, {
    ...this.common, sunView: this.uniforms.sunView, size: this.uniforms.half, pixelScale: this.uniforms.pixelScale,
    samples: this.uniforms.samples, contact: this.uniforms.contact,
  })
  private denoise = pass(shaders.denoiseFragment, { source: this.uniforms.source })
  private combine = pass(shaders.compositeFragment, {
    ...this.common, scene: { value: this.scene.texture }, occlusion: { value: this.occlusion[1].texture },
    fogColor: this.uniforms.fogColor, steps: this.uniforms.steps,
  })
  private temporal = pass(shaders.temporalFragment, {
    ...this.common, scene: { value: this.composite.texture }, history: this.uniforms.history,
    jitter: { value: this.jitter }, reset: this.uniforms.reset,
  })
  private down = pass(shaders.downsampleFragment, { source: this.uniforms.source, first: this.uniforms.first })
  private up = pass(shaders.upsampleFragment, { source: this.uniforms.source })
  private finish = pass(shaders.finishFragment, {
    ...this.common, scene: this.uniforms.source, bloom: { value: this.bloom[0].texture },
    shutter: this.uniforms.shutter, exposure: this.uniforms.exposure,
  })
  private still = matchMedia('(prefers-reduced-motion: reduce)')

  constructor() {
    this.triangle.geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.triangle.frustumCulled = false
    this.stage.add(this.triangle)
    this.scene.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    this.common.depthMap.value = this.scene.depthTexture
    this.up.blending = AdditiveBlending
    this.motion.material.uniforms.depthMap = this.common.depthMap
    this.motion.material.uniforms.clip = this.common.clip
    this.motion.material.uniforms.size = this.uniforms.half
  }

  // The internal resolution, before the final pass scales it to the canvas.
  get width() {
    return this.size.x
  }
  get height() {
    return this.size.y
  }

  private resize(gl: WebGLRenderer) {
    const { scale, samples, steps, contact } = levels[this.governor.level]
    gl.getDrawingBufferSize(this.drawn)
    const fit = scale * Math.min(1, Math.sqrt(pixelBudget / (this.drawn.x * this.drawn.y)))
    const w = Math.max(16, Math.round(this.drawn.x * fit)), h = Math.max(16, Math.round(this.drawn.y * fit))
    if (this.size.x === w && this.size.y === h) return
    this.size.set(w, h)
    this.uniforms.half.value.set(Math.ceil(w / 2), Math.ceil(h / 2))
    for (const t of [this.scene, this.composite, ...this.history]) t.setSize(w, h)
    for (const t of [this.velocity, ...this.occlusion]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.bloom.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))))
    // Uniforms rather than defines: recompiling here would cause a visible hitch.
    this.uniforms.samples.value = samples
    this.uniforms.contact.value = contact
    this.uniforms.steps.value = steps
    this.stale = true
  }

  // Draw everything once behind the loading screen, in view or not. Otherwise
  // shaders compile and buffers upload the first time each area appears.
  private warmUp(gl: WebGLRenderer, world: Scene, camera: PerspectiveCamera) {
    const culled: Object3D[] = []
    world.traverseVisible((object) => {
      if (!object.frustumCulled) return
      object.frustumCulled = false
      culled.push(object)
    })
    gl.render(world, camera)
    for (const object of culled) object.frustumCulled = true
  }

  private draw(gl: WebGLRenderer, material: RawShaderMaterial, to: WebGLRenderTarget | null) {
    this.triangle.material = material
    gl.setRenderTarget(to)
    gl.render(this.stage, this.flat)
  }

  render(gl: WebGLRenderer, world: Scene, camera: PerspectiveCamera, delta: number) {
    this.governor.tick(delta)
    this.resize(gl)
    const { common, uniforms, size, frame } = this
    const { x: w, y: h } = size
    camera.updateMatrixWorld()
    this.projection.copy(camera.projectionMatrix)
    this.viewProjection.multiplyMatrices(this.projection, camera.matrixWorldInverse)
    if (this.stale) this.previousViewProjection.copy(this.viewProjection)

    // Offset the frustum by a fraction of a pixel. Input and markers read the
    // same camera, so its real projection goes back before this returns.
    const [jx, jy] = jitters[frame % jitters.length]
    this.jitter.set(jx, jy)
    camera.projectionMatrix.elements[8] -= (2 * jx) / w
    camera.projectionMatrix.elements[9] -= (2 * jy) / h
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    const autoClear = gl.autoClear
    gl.autoClear = false
    try {
      gl.setRenderTarget(this.scene)
      gl.clear()
      if (frame) gl.render(world, camera)
      else this.warmUp(gl, world, camera)

      common.projection.value.copy(camera.projectionMatrix)
      common.inverseProjection.value.copy(camera.projectionMatrixInverse)
      common.cameraWorld.value.copy(camera.matrixWorld)
      common.clip.value.set(camera.near, camera.far)
      common.frame.value = frame
      common.jitterOffset.value.set(jx / w, jy / h)
      common.reproject.value.copy(this.previousViewProjection)
        .multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
      if (world.fog instanceof Fog) uniforms.fogColor.value.copy(world.fog.color)
      uniforms.sunView.value.copy(sunDirection).transformDirection(camera.matrixWorldInverse)
      uniforms.pixelScale.value = this.projection.elements[0] * 0.5

      // Mark still pixels with a full-screen leap, which no real object makes.
      gl.getClearColor(this.clearColor)
      const alpha = gl.getClearAlpha()
      this.motion.update(world)
      gl.setRenderTarget(this.velocity)
      gl.setClearColor(0xffffff, 1)
      gl.clear()
      gl.setClearColor(this.clearColor, alpha)
      if (this.motion.active) {
        const motion = this.motion.material.uniforms
        motion.currentView.value.copy(this.viewProjection)
        motion.previousView.value.copy(this.previousViewProjection)
        motion.jittered.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        gl.render(this.motion.scene, camera)
      }

      this.draw(gl, this.ao, this.occlusion[0])
      uniforms.source.value = this.occlusion[0].texture
      this.draw(gl, this.denoise, this.occlusion[1])
      this.draw(gl, this.combine, this.composite)

      const [past, next] = this.history
      uniforms.history.value = past.texture
      uniforms.reset.value = this.stale ? 1 : 0
      this.draw(gl, this.temporal, next)
      this.history = [next, past]

      this.bloom.forEach((to, i) => {
        uniforms.source.value = (i ? this.bloom[i - 1] : next).texture
        uniforms.first.value = i ? 0 : 1
        this.draw(gl, this.down, to)
      })
      for (let i = bloomLevels - 1; i > 0; i--) {
        uniforms.source.value = this.bloom[i].texture
        this.draw(gl, this.up, this.bloom[i - 1])
      }

      uniforms.source.value = next.texture
      // A quarter-open shutter at 60 fps, independent of the display rate.
      uniforms.shutter.value = this.still.matches || !levels[this.governor.level].blur
        ? 0 : 0.25 * Math.min(1, 1 / 60 / Math.max(delta, 0.001))
      this.draw(gl, this.finish, null)
    } finally {
      gl.autoClear = autoClear
      gl.setRenderTarget(null)
      camera.projectionMatrix.copy(this.projection)
      camera.projectionMatrixInverse.copy(this.projection).invert()
    }
    this.previousViewProjection.copy(this.viewProjection)
    this.stale = false
    this.frame++
  }

  dispose() {
    for (const t of [this.scene, this.composite, this.velocity, ...this.occlusion, ...this.history, ...this.bloom]) t.dispose()
    this.scene.depthTexture?.dispose()
    for (const m of [this.ao, this.denoise, this.combine, this.temporal, this.down, this.up, this.finish]) m.dispose()
    this.triangle.geometry.dispose()
    this.motion.dispose()
  }
}
