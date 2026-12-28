import {
  BufferGeometry, Color, DepthTexture, DirectionalLight, Float32BufferAttribute, Fog, GLSL3, HalfFloatType, Light, LinearFilter, Matrix4, Mesh,
  NearestFilter, NoBlending, AdditiveBlending, OrthographicCamera, RawShaderMaterial, RGBAFormat, RGFormat, Scene,
  Texture, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type IUniform, type Object3D, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { MotionVectors } from './motion'
import * as shaders from './passes'
import { budget, Governor, levels } from './quality'
import { shared, sunDirection } from './shared'

const bloomLevels = 4
// Temporal upscaling recovers the detail beyond this from earlier frames.
const pixelBudget = budget.pixels
// Objects visit this otherwise unused layer while they are being prepared.
const warmUpLayer = 31
const halton = (i: number, base: number) => {
  let f = 1, r = 0
  for (; i; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}
const jitters = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5])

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
  private occlusion = target()
  private occlusionHistory = [target(), target()]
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
  private ready = false
  private pending: { objects: Object3D[]; total: number; since: number } | null = null
  private drawn = new Vector2()
  private output = new Vector2()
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
  private denoise = pass(shaders.denoiseFragment, {
    ...this.common, source: { value: this.occlusion.texture }, history: this.uniforms.history,
    historyWeight: { value: 0 },
  })
  private combine = pass(shaders.compositeFragment, {
    ...this.common, scene: { value: this.scene.texture }, occlusion: this.uniforms.source,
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

  // The internal resolution, before temporal upscaling to the canvas.
  get width() {
    return this.size.x
  }
  get height() {
    return this.size.y
  }

  private resize(gl: WebGLRenderer) {
    const { scale, output, samples, steps, contact } = levels[this.governor.level]
    gl.getDrawingBufferSize(this.drawn)
    const fit = scale * Math.min(1, Math.sqrt(pixelBudget / (this.drawn.x * this.drawn.y)))
    const w = Math.max(16, Math.round(this.drawn.x * fit)), h = Math.max(16, Math.round(this.drawn.y * fit))
    const outW = Math.max(w, Math.round(this.drawn.x * output)), outH = Math.max(h, Math.round(this.drawn.y * output))
    if (this.size.x === w && this.size.y === h && this.output.x === outW && this.output.y === outH) return
    this.output.set(outW, outH)
    // Textures may keep the detail that the output will resolve.
    shared.detailBias.value = Math.log2(w / outW) - 0.35
    this.size.set(w, h)
    this.uniforms.half.value.set(Math.ceil(w / 2), Math.ceil(h / 2))
    for (const t of [this.scene, this.composite]) t.setSize(w, h)
    for (const t of this.history) t.setSize(outW, outH)
    for (const t of [this.velocity, this.occlusion, ...this.occlusionHistory]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.bloom.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))))
    // Uniforms rather than defines: recompiling here would cause a visible hitch.
    this.uniforms.samples.value = samples
    this.uniforms.contact.value = contact
    this.uniforms.steps.value = steps
    this.stale = true
  }

  // Compile every shader and draw every object once behind the loading screen,
  // in view or not. Otherwise that happens the first time each area appears.
  // Call once per frame until it returns 1. Lower values are the share done.
  prepare(gl: WebGLRenderer, world: Scene, camera: PerspectiveCamera) {
    if (this.ready) return 1
    this.resize(gl)
    if (!this.pending) {
      // Browsers that support it compile these in parallel, off this thread.
      gl.setRenderTarget(this.scene)
      gl.compile(world, camera)
      for (const material of [this.ao, this.denoise, this.combine, this.temporal, this.down, this.up, this.finish]) {
        gl.setRenderTarget(material === this.finish ? null : this.composite)
        this.triangle.material = material
        gl.compile(this.stage, this.flat)
      }
      gl.setRenderTarget(null)
      const pending: Object3D[] = []
      world.traverseVisible((object) => {
        if ('material' in object) pending.push(object)
      })
      this.pending = { objects: pending, total: Math.max(1, pending.length), since: performance.now() }
      return 0
    }
    const { objects, total, since } = this.pending
    const programs = gl.info.programs as unknown as { isReady(): boolean }[]
    const compiled = programs.filter(p => p.isReady()).length
    // Drawing waits for unfinished shaders anyway, so never hold out for long.
    if (compiled < programs.length && performance.now() - since < 20000) return 0.7 * compiled / programs.length

    const lights: Light[] = [], stale: DirectionalLight[] = []
    world.traverseVisible((object) => {
      if (!(object instanceof Light)) return
      lights.push(object)
      object.layers.enable(warmUpLayer)
      // The shadow map needs the whole scene, so leave it for the first real frame.
      if (object instanceof DirectionalLight && object.shadow.needsUpdate) {
        object.shadow.needsUpdate = false
        stale.push(object)
      }
    })
    const { mask } = camera.layers, { autoClear } = gl
    camera.layers.set(warmUpLayer)
    gl.autoClear = false
    gl.setRenderTarget(this.scene)
    const deadline = performance.now() + 24
    try {
      do {
        const batch = objects.splice(-10).map(object => ({ object, mask: object.layers.mask, culled: object.frustumCulled }))
        for (const { object } of batch) {
          object.layers.set(warmUpLayer)
          object.frustumCulled = false
        }
        gl.render(world, camera)
        for (const { object, mask, culled } of batch) {
          object.layers.mask = mask
          object.frustumCulled = culled
        }
        // Wait for the graphics process, so the bar reflects finished work.
        gl.getContext().getError()
      } while (objects.length && performance.now() < deadline)
    } finally {
      camera.layers.mask = mask
      gl.autoClear = autoClear
      gl.setRenderTarget(null)
      for (const light of lights) light.layers.disable(warmUpLayer)
      for (const light of stale) light.shadow.needsUpdate = true
    }
    this.ready = !objects.length
    return this.ready ? 1 : 0.7 + 0.3 * (1 - objects.length / total)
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
    shared.focalPixels.value = 0.5 * h * this.projection.elements[5]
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
      gl.render(world, camera)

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

      this.draw(gl, this.ao, this.occlusion)
      const [previous, filtered] = this.occlusionHistory
      uniforms.history.value = previous.texture
      // Keep the response to moving shadows short even at low frame rates.
      this.denoise.uniforms.historyWeight.value = this.stale ? 0 : Math.exp(-10 * delta)
      this.draw(gl, this.denoise, filtered)
      uniforms.source.value = filtered.texture
      this.draw(gl, this.combine, this.composite)
      this.occlusionHistory = [filtered, previous]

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
    for (const t of [this.scene, this.composite, this.velocity, this.occlusion, ...this.occlusionHistory, ...this.history, ...this.bloom]) t.dispose()
    this.scene.depthTexture?.dispose()
    for (const m of [this.ao, this.denoise, this.combine, this.temporal, this.down, this.up, this.finish]) m.dispose()
    this.triangle.geometry.dispose()
    this.motion.dispose()
  }
}
