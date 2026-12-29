import {
  DoubleSide, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, RawShaderMaterial, Scene, type Material, type Object3D,
} from 'three'
import { motionFragment, motionVertex } from './passes'

type Track = {
  proxy: Mesh<InstancedBufferGeometry>
  current: InstancedBufferAttribute
  previous: InstancedBufferAttribute
  version: number
  geometry: Mesh['geometry']
  settled: boolean
}
const scratch = new Matrix4()
const largestCrowd = 512

// Finds whatever moved since the last frame, without each owner having to
// opt in, and draws just those meshes with their own screen-space velocity.
export class MotionVectors {
  readonly scene = new Scene()
  readonly material = new RawShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'precision highp float;\nin vec3 position;\n' + motionVertex,
    fragmentShader: motionFragment,
    uniforms: {
      depthMap: { value: null }, clip: { value: null }, size: { value: null },
      currentView: { value: new Matrix4() }, previousView: { value: new Matrix4() }, jittered: { value: new Matrix4() },
    },
  })
  private tracks = new Map<Object3D, Track>()
  active = false

  constructor() {
    this.scene.matrixWorldAutoUpdate = false
  }

  update(root: Scene) {
    this.active = false
    for (const track of this.tracks.values()) track.proxy.visible = false
    root.traverseVisible((object) => {
      if (!(object instanceof Mesh)) return
      const material = object.material as Material | Material[]
      if (Array.isArray(material) || !material.visible || material.transparent || !material.depthWrite) return
      const crowd = object instanceof InstancedMesh ? object : null
      if (crowd && (crowd.instanceMatrix.count > largestCrowd || !crowd.count)) return
      const count = crowd ? crowd.count : 1
      let track = this.tracks.get(object)
      if (track && track.geometry !== object.geometry) {
        this.drop(object, track)
        track = undefined
      }
      if (!track) {
        track = this.track(object, crowd ? crowd.instanceMatrix.count : 1)
        this.write(object, crowd, count, track.current.array as Float32Array)
        ;(track.previous.array as Float32Array).set(track.current.array as Float32Array)
        return
      }
      if (crowd ? crowd.instanceMatrix.version === track.version && track.settled : this.still(object, track)) return
      const moved = !crowd || crowd.instanceMatrix.version !== track.version
      track.settled = !moved
      track.version = crowd ? crowd.instanceMatrix.version : 0
      ;(track.previous.array as Float32Array).set(track.current.array as Float32Array)
      this.write(object, crowd, count, track.current.array as Float32Array)
      track.previous.needsUpdate = track.current.needsUpdate = true
      track.proxy.geometry.instanceCount = count
      track.proxy.geometry.setDrawRange(object.geometry.drawRange.start, object.geometry.drawRange.count)
      track.proxy.visible = moved
      this.active ||= moved
    })
    for (const [object, track] of this.tracks) if (!object.parent) this.drop(object, track)
  }

  private still(object: Object3D, track: Track) {
    const a = object.matrixWorld.elements, b = track.current.array
    for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-5) return false
    return true
  }
  private write(object: Mesh, crowd: InstancedMesh | null, count: number, out: Float32Array) {
    if (!crowd) object.matrixWorld.toArray(out)
    else for (let i = 0; i < count; i++) {
      scratch.fromArray(crowd.instanceMatrix.array, i * 16).premultiply(object.matrixWorld).toArray(out, i * 16)
    }
  }
  private track(object: Mesh, capacity: number): Track {
    const geometry = new InstancedBufferGeometry()
    const source = object.geometry
    geometry.setAttribute('position', source.getAttribute('position'))
    if (source.index) geometry.setIndex(source.index)
    const attribute = () => new InstancedBufferAttribute(new Float32Array(capacity * 16), 16).setUsage(DynamicDrawUsage)
    const current = attribute(), previous = attribute()
    geometry.setAttribute('current', current)
    geometry.setAttribute('previous', previous)
    const proxy = new Mesh(geometry, this.material)
    proxy.frustumCulled = false
    proxy.visible = false
    this.scene.add(proxy)
    const track = {
      proxy, current, previous, geometry: source, settled: false,
      version: object instanceof InstancedMesh ? object.instanceMatrix.version : 0,
    }
    this.tracks.set(object, track)
    return track
  }
  private drop(object: Object3D, { proxy }: Track) {
    // Detach shared attributes first. The visible mesh still owns their buffers.
    proxy.geometry.deleteAttribute('position')
    proxy.geometry.setIndex(null)
    proxy.geometry.dispose()
    this.scene.remove(proxy)
    this.tracks.delete(object)
  }
  dispose() {
    for (const [object, track] of [...this.tracks]) this.drop(object, track)
    this.material.dispose()
  }
}
