import { isGoronKind, starterPlots, terraceAt, type GoronKind } from './build/goronPlots.ts'
import { deckHeight, isZoraKind, lakeStart, type ZoraKind } from './build/zoraPlots.ts'
import { PerspectiveCamera, Raycaster, Scene, Vector2, Vector3 } from 'three'
import { clamp, LIMIT, height, fortress, lookout, eastLimit, zora, goron, northLimit } from './world/field.ts'
import { useGame } from './store.ts'

import { isTower, footprint, type Model, type Point, type Road, type World } from './build/planning.ts'
import { home, target } from './save.ts'
import { limits } from './view.ts'
import { ride } from './spellRide.ts'
import { taps, type CastleToy } from './life/castleFun.ts'
export { home, target }
export function reset() {
  // Always take the shorter arc back to north.
  Object.assign(target, home, { heading: Math.round(target.heading / (2 * Math.PI)) * Math.PI * 2 })
  useGame.getState().select(null)
}
export function visitFortress(aspect = 1) {
  const turn = Math.PI / 2 - target.heading
  Object.assign(target, {
    x: lookout.x, z: lookout.z, distance: clamp(84 / aspect, 78, limits.distance[1]),
    pitch: Math.PI / 30, fov: clamp(66 / aspect, 64, 76),
    heading: target.heading + Math.atan2(Math.sin(turn), Math.cos(turn)),
  })
  useGame.getState().select(null)
}
export function visitGoron(aspect = 1) {
  const turn = 0.065 - target.heading
  Object.assign(target, {
    x: goron.x + 2, z: goron.z + (aspect < 0.9 ? 6 : 1.9), distance: clamp(48 / aspect, 41, limits.distance[1]),
    pitch: aspect < 0.9 ? 0.55 : 0.36, fov: clamp(50 / aspect, 48, 64),
    heading: target.heading + Math.atan2(Math.sin(turn), Math.cos(turn)),
  })
  const game = useGame.getState()
  game.cancel()
  game.setPaletteOpen(false)
}
// Look up at the whole mountain from the meadow, with room for the fountain.
export function visitVolcano(aspect = 1) {
  const turn = -0.62 - target.heading
  Object.assign(target, {
    x: 52, z: -62, distance: 88, pitch: 0.15, fov: clamp(58 / aspect, 55, 72),
    heading: target.heading + Math.atan2(Math.sin(turn), Math.cos(turn)),
  })
  useGame.getState().select(null)
}
// Fly along with the spell, and end up in the same view of the mountain.
export function followSpell(aspect = 1) {
  visitVolcano(aspect)
  ride.active = !matchMedia('(prefers-reduced-motion: reduce)').matches
}
export function visitZora(aspect = 1) {
  const turn = -Math.PI / 2 - target.heading
  const open = useGame.getState().world.zoraBridge
  Object.assign(target, {
    x: zora.x - (open ? 18 : 23), z: zora.z, distance: clamp(54 / aspect, open ? 65 : 67, limits.distance[1]),
    pitch: Math.PI * (open ? 0.222 : 0.215), fov: clamp(56 / aspect, 53, 65),
    heading: target.heading + Math.atan2(Math.sin(turn), Math.cos(turn)),
  })
  useGame.getState().select(null)
}
export function visitZoraBridge() {
  const turn = -Math.PI / 6 - target.heading
  const x = useGame.getState().world.zoraBridge ? zora.x - 32 : LIMIT - 2
  Object.assign(target, {
    x, z: zora.z, distance: 36, pitch: Math.PI / 3, fov: 55,
    heading: target.heading + Math.atan2(Math.sin(turn), Math.cos(turn)),
  })
  useGame.getState().select(null)
}
export function zoom(by: number) {
  target.distance = clamp(target.distance * by, ...limits.distance)
}
export function pan(side: number, forward: number) {
  const c = Math.cos(target.heading),
    s = Math.sin(target.heading)
  target.x = clamp(target.x + side * c - forward * s, fortress.x, eastLimit)
  target.z = clamp(target.z - side * s - forward * c, northLimit(target.x), LIMIT)
}
export function orbit(horizontal: number, vertical: number) {
  target.heading += horizontal
  target.pitch = clamp(target.pitch + vertical, ...limits.pitch)
}
// A short tap or keyboard activation picks up the model at the camera focus.
export function pickBuilding(kind: Model | ZoraKind | GoronKind) {
  const game = useGame.getState()
  if ((game.action.mode === 'build' || game.action.mode === 'zora' || game.action.mode === 'goron') && game.action.kind === kind) return game.cancel()
  game.choose(kind)
  if (isGoronKind(kind)) return
  game.position(isZoraKind(kind) ? lakeStart(game.world.zoraPlots, target) : target)
}

// Ignore tiny changes in the other two axes during a deliberate gesture.
function threshold(value: number, slop: number) {
  return Math.sign(value) * Math.max(0, Math.abs(value) - slop)
}
function pinch(a: Finger, b: Finger, panBy?: (dx: number, dy: number) => void) {
  const origin = { ...target }
  const span = () => Math.max(24, Math.hypot(a.x - b.x, a.y - b.y))
  const angle = () => Math.atan2(b.y - a.y, b.x - a.x)
  const startSpan = span(),
    startA = a.y,
    startB = b.y,
    ax = a.x,
    bx = b.x
  let mode: 'tilt' | 'pan' | 'pinch' | undefined
  let previousAngle = angle(),
    turn = 0
  return (height: number) => {
    const currentAngle = angle(),
      delta = currentAngle - previousAngle
    turn += Math.atan2(Math.sin(delta), Math.cos(delta))
    previousAngle = currentAngle
    const scale = threshold(Math.log(startSpan / span()), 0.024)
    const dyA = startA - a.y,
      dyB = startB - b.y
    // Both fingers must slide together to tilt. An off-centre pinch often
    // moves one finger much farther than the other, especially on iPad.
    const together = Math.sign(dyA) === Math.sign(dyB) && Math.min(Math.abs(dyA), Math.abs(dyB)) > 10
    const vertical = Math.abs(dyA + dyB) > Math.abs(a.x - ax) + Math.abs(b.x - bx)
    if (!mode && panBy) {
      // Pointer events arrive one finger at a time. Wait for both before
      // distinguishing parallel travel from a pinch or twist.
      const dxA = a.x - ax, dxB = b.x - bx
      const travel = Math.hypot(dxA + dxB, dyA + dyB)
      const spread = Math.hypot(dxA - dxB, dyA - dyB)
      if (travel > 14 && travel > 2 * spread) mode = 'pan'
      else if (Math.max(travel, spread) < 14 || Math.min(Math.hypot(dxA, dyA), Math.hypot(dxB, dyB)) < 3) {
        if (spread < 36) return
      }
    } else if (!mode && together && vertical && Math.abs(dyA + dyB) > 2 * Math.abs(dyA - dyB)) {
      mode = 'tilt'
    }
    if (
      !mode &&
      (Math.abs(scale) > 0.05 || Math.abs(turn) > 0.09) &&
      Math.hypot(a.x - ax, dyA) > 3 &&
      Math.hypot(b.x - bx, dyB) > 3
    )
      mode = 'pinch'
    if (mode === 'pan' && panBy) {
      target.distance = origin.distance
      target.heading = origin.heading
      panBy((a.x - ax + b.x - bx) / 2, -(dyA + dyB) / 2)
    } else if (mode === 'tilt') {
      target.distance = origin.distance
      target.heading = origin.heading
      target.pitch = clamp(
        origin.pitch + (threshold((dyA + dyB) / 2, 10) / height) * 1.6,
        ...limits.pitch,
      )
    } else {
      target.distance = clamp(origin.distance * Math.exp(scale), ...limits.distance)
      target.heading = origin.heading + threshold(turn, 0.045)
    }
  }
}

type Finger = {
  x: number
  y: number
  startX: number
  startY: number
  button: number
  drag: boolean
  power?: import('./life/powers').Power
  grip?: Point & { y: number }
  source?: { kind: Model | ZoraKind | GoronKind; tray: HTMLElement }
}
const ray = new Raycaster()
const direction = new Vector3()
const previous = new Vector3()
// Use the wall's centre plane so a drop halfway up the stonework also
// connects, even while the preview is carving out a temporary opening.
function wallHit(world: World, ground: Vector3) {
  const { origin, direction } = ray.ray
  let nearest = origin.distanceTo(ground) + 0.01
  let result: Point = ground
  for (const wall of world.buildings) {
    if (wall.kind !== 'wall') continue
    const s = Math.sin(wall.rotation),
      c = Math.cos(wall.rotation)
    const den = direction.x * s + direction.z * c
    if (Math.abs(den) < 0.001) continue
    const t = ((wall.x - origin.x) * s + (wall.z - origin.z) * c) / den
    if (t < 0 || t >= nearest) continue
    const x = origin.x + t * direction.x,
      z = origin.z + t * direction.z
    if (Math.abs((x - wall.x) * c - (z - wall.z) * s) > footprint(wall).width / 2 + 0.12) continue
    const y = origin.y + t * direction.y - height(x, z)
    if (y >= -0.1 && y <= 3.15) {
      nearest = t
      result = { x, z }
    }
  }
  return result
}
function aim(
  e: Pick<PointerEvent, 'clientX' | 'clientY'>,
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
) {
  const rect = canvas.getBoundingClientRect()
  ray.setFromCamera(
    new Vector2(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    ),
    camera,
  )
}
function worldHit(scene: Scene, selected?: Road) {
  const roots: Scene['children'] = []
  scene.traverseVisible((m) => {
    if (m.userData.features || m.userData.item || m.userData.zoraSite !== undefined || m.userData.goronSite !== undefined || m.userData.goronPreview || m.userData.castle ||
      m.name === 'terrain' || m.name === 'zora-bridge') roots.push(m)
  })
  const hits = ray.intersectObjects(roots, false)
  // Axe markers draw above overlapping tree crowns and take the same priority on tap.
  const first = hits.find(hit => hit.object.userData.treeMarker) ?? hits[0]
  if (!selected || first?.object.userData.item?.kind !== 'road') return first
  // A click in a shared patch cycles through the original strips. Ignore
  // multiple triangles of one strip and roads farther behind the hit.
  const roads = new Map<string, typeof first>()
  for (const hit of hits) {
    if (hit.distance - first.distance > 0.25) break
    const item = hit.object.userData.item
    if (item?.kind === 'road' && !roads.has(item.id)) roads.set(item.id, hit)
  }
  const next = [...roads.keys()].indexOf(selected.id) + 1
  return [...roads.values()][next] ?? first
}
function interact(
  e: Pick<PointerEvent, 'clientX' | 'clientY'>,
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  scene: Scene,
  drag = false,
  grip?: Point & { y: number },
) {
  aim(e, canvas, camera)
  const state = useGame.getState()
  if (state.action.mode === 'goron') {
    // Intersect the actual shelf under the pointer. Account for the point
    // grabbed on a roof when carrying an existing building up or down a level.
    const { direction, origin } = ray.ray
    if (direction.y >= -0.01) return
    const point = new Vector3()
    for (const y of [goron.upper, goron.middle, goron.plaza]) {
      const t = (y + (grip?.y ?? 0) - origin.y) / direction.y
      if (t <= 0 || t > 280) continue
      ray.ray.at(t, point)
      const x = point.x + (grip?.x ?? 0), z = point.z + (grip?.z ?? 0)
      if (y !== goron.plaza && terraceAt({ x: x - goron.x, z: z - goron.z }) !== y) continue
      state.position({ x, z })
      return true
    }
    return
  }
  if (grip && (state.action.mode === 'build' || state.action.mode === 'zora')) {
    // Keep the grabbed screen point anchored to the model, including its roof.
    if (ray.ray.direction.y < -0.01) {
      const point = ray.ray.at((grip.y - ray.ray.origin.y) / ray.ray.direction.y, new Vector3())
      state.position({ x: point.x + grip.x, z: point.z + grip.z })
      return true
    }
    return
  }
  if (state.action.mode === 'zora') {
    if (ray.ray.direction.y >= -0.01 || ray.ray.origin.y <= deckHeight) return
    const point = ray.ray.at((deckHeight - ray.ray.origin.y) / ray.ray.direction.y, new Vector3())
    state.position({ x: point.x, z: point.z })
    return true
  }
  if (state.action.mode !== 'explore') {
    // March over the same analytic field used for construction. Picking the
    // terrain mesh directly would test a quarter million triangles per drag.
    const point = new Vector3()
    const above = (d: number) => {
      ray.ray.at(d, point)
      return point.y > Math.max(0, height(point.x, point.z))
    }
    for (let d = 0.5; d <= 280; d += 0.5) {
      if (above(d)) continue
      let low = d - 0.5,
        high = d
      for (let i = 0; i < 9; i++) {
        const mid = (low + high) * 0.5
        if (above(mid)) low = mid
        else high = mid
      }
      const a = state.action
      if (a.mode === 'water') {
        const p = { x: point.x, z: point.z }
        if (drag) state.waterMove(p)
        else state.waterDown(p)
        return true
      }
      const onWall = state.snap && a.mode === 'build' && (a.kind === 'gate' || isTower(a.kind))
      const hit = onWall ? wallHit(state.world, point) : point
      state.position({ x: hit.x, z: hit.z }, drag)
      return true
    }
    return
  }
  if (state.paletteOpen) state.setPaletteOpen(false)
  const hit = worldHit(scene, state.selection?.kind === 'road' ? state.selection : undefined)
  if (state.inGoron) {
    state.selectGoron(hit?.object.userData.goronSite)
    return
  }
  const toy = hit?.object.userData.castle as CastleToy | undefined
  if (toy) {
    // From the village, a tap on the skyline goes there first.
    state.select(null)
    if (state.inFortress) taps[toy]++
    else visitFortress(canvas.clientWidth / canvas.clientHeight)
    return
  }
  const site = hit?.object.userData.zoraSite
  if (site !== undefined && state.world.zoraBridge) {
    if (!state.inZora) visitZora(canvas.clientWidth / canvas.clientHeight)
    state.selectPlot(site)
    return
  }
  if (hit?.object.name === 'zora-bridge') {
    state.select(null)
    if (!state.world.zoraBridgeBroken) state.showHelp('zora')
    return
  }
  state.select(hit?.object.userData.item ?? hit?.object.userData.features?.[hit.instanceId!] ?? null)
}
export function bindInput(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  scene: Scene,
  keys: Set<string>,
) {
  const pointers = new Map<number, Finger>()
  let beforeStroke: ReturnType<typeof useGame.getState>['action'] | undefined
  function interruptStroke() {
    const previous = beforeStroke
    beforeStroke = undefined
    if (previous && useGame.getState().action.mode === previous.mode)
      useGame.setState({ action: previous })
  }
  let multiTouch = false
  let gesture: ReturnType<typeof pinch> | undefined
  const controller = new AbortController()
  const opts = { passive: false, signal: controller.signal }
  const prevent = (e: Event) => e.preventDefault()
  function interruptDrop() {
    const game = useGame.getState()
    if ((game.action.mode === 'build' || game.action.mode === 'zora' || game.action.mode === 'goron') && game.action.dragging) game.cancel()
  }
  const clear = () => {
    interruptStroke()
    interruptDrop()
    pointers.clear()
    gesture = undefined
    keys.clear()
    canvas.style.cursor = 'grab'
  }
  function down(e: PointerEvent, source?: Finger['source']) {
    if (pointers.size >= 2 || useGame.getState().help) return
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    const { clientX: x, clientY: y } = e
    if (!pointers.size) multiTouch = false
    const finger: Finger = { x, y, startX: x, startY: y, button: e.button, drag: false, source }
    const { action, aimPower } = useGame.getState()
    if (aimPower && !source && action.mode === 'explore') finger.power = aimPower
    if (!source && (action.mode === 'build' || action.mode === 'zora') && action.preview && pointers.size === 0 && e.button === 0) {
      const model = scene.getObjectByName('placement')
      aim(e, canvas, camera)
      const hit = model && ray.intersectObject(model, false)[0]
      // Check once at pickup so scenery in front of the preview still pans.
      if (
        hit &&
        ray.ray.direction.y < -0.01 &&
        hit.distance <= (worldHit(scene)?.distance ?? Infinity)
      ) {
        const { point } = hit
        finger.grip = { x: action.preview.x - point.x, y: point.y, z: action.preview.z - point.z }
      }
    }
    pointers.set(e.pointerId, finger)
    if (action.mode === 'water' && pointers.size === 1 && !source && !e.button) {
      finger.drag = true
      beforeStroke = action
      interact(e, canvas, camera, scene)
    }
    if (pointers.size === 2) {
      const [a, b] = pointers.values()
      interruptStroke()
      interruptDrop()
      multiTouch = true
      a.drag = b.drag = true
      const { x, z } = target
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2
      gesture = pinch(a, b, 'points' in action ? (dx, dy) => {
        dragGround(cx, cy, cx + dx, cy + dy, x, z)
      } : undefined)
    }
    canvas.style.cursor = 'grabbing'
  }
  // Transfer capture from the thumbnail to the canvas. Subsequent events use
  // the same ray and two-finger gesture handling as an in-world drag.
  function pickup(e: PointerEvent) {
    if (pointers.size || e.button !== 0) return
    const button = (e.target as Element)?.closest?.<HTMLButtonElement>('button[data-building]')
    const tray = button?.closest<HTMLElement>('.palette')
    if (button && !button.disabled && tray) down(e, { kind: button.dataset.building as Model | ZoraKind | GoronKind, tray })
  }
  function beginDrag(p: Finger) {
    const game = useGame.getState()
    if (p.source) game.choose(p.source.kind)
    else if (game.inGoron && (game.action.mode === 'explore' || game.action.mode === 'goron')) {
      aim({ clientX: p.startX, clientY: p.startY }, canvas, camera)
      const hit = worldHit(scene)
      if (!hit) return
      const site = hit.object.userData.goronSite
      const plot = game.action.mode === 'goron'
        ? hit.object.name === 'placement' && game.action.preview
        : (game.world.goronPlots ?? starterPlots)[site]
      if (!plot) return
      if (game.action.mode === 'explore') game.moveGoron(site)
      p.grip = { x: goron.x + plot.x - hit.point.x, y: hit.point.y - terraceAt(plot), z: goron.z + plot.z - hit.point.z }
    } else if (game.action.mode === 'explore' && (game.world.buildings.length || game.world.zoraPlots?.length)) {
      // Pick at the original contact, even if the first move is a long swipe.
      aim({ clientX: p.startX, clientY: p.startY }, canvas, camera)
      const hit = worldHit(scene)
      const plot = hit && game.world.zoraPlots?.find(b => b.id === hit.object.userData.zoraSite)
      const item = plot ?? hit?.object.userData.item
      if (!item || !('rotation' in item) || ray.ray.direction.y >= -0.01) return
      p.grip = { x: item.x - hit.point.x, y: hit.point.y, z: item.z - hit.point.z }
      if (plot) game.movePlot(plot)
      else game.move(item)
    }
    const { action } = useGame.getState()
    if ((action.mode === 'build' || action.mode === 'zora' || action.mode === 'goron') && (p.source || p.grip))
      useGame.setState({ action: { ...action, dragging: true } })
  }
  function carry(e: PointerEvent, p: Finger) {
    const { action } = useGame.getState()
    if ((action.mode !== 'build' && action.mode !== 'zora' && action.mode !== 'goron') || !action.dragging) return false
    const tray = p.source?.tray ?? canvas.ownerDocument?.querySelector('.palette')
    const rect = tray?.getBoundingClientRect()
    const overTray = rect && e.clientX >= rect.left && e.clientX <= rect.right &&
      e.clientY >= rect.top && e.clientY <= rect.bottom
    const inside = e.clientX >= 0 && e.clientY >= 0 &&
      e.clientX < canvas.clientWidth && e.clientY < canvas.clientHeight
    if (inside && !overTray && interact(e, canvas, camera, scene, true, p.grip)) return true
    // Never leave a stale green plot active over the palette or sky.
    if (action.mode === 'goron') useGame.setState({ action: { ...action, preview: undefined, problem: '' } })
    else if (action.preview)
      useGame.setState({ action: { ...action, raw: null, preview: null, problem: '', snapped: false } })
    return false
  }
  function project(out: Vector3, x: number, y: number) {
    out
      .set((2 * x) / canvas.clientWidth - 1, 1 - (2 * y) / canvas.clientHeight, 0.5)
      .unproject(camera)
      .sub(camera.position)
    // Keep a useful drag speed even when starting above the horizon.
    const forward = out.dot(camera.getWorldDirection(directionScratch))
    const yComponent = -out.y / forward
    const minSlope = Math.min(0.33, Math.max(0.12, Math.sin(target.pitch) * 0.85))
    const distance = target.distance * Math.max(0.12, Math.sin(target.pitch))
    out.multiplyScalar(distance / (forward * Math.max(minSlope, yComponent)))
    if (yComponent < minSlope) {
      const extra = (minSlope - yComponent) * distance * 5
      out.x -= Math.sin(target.heading) * extra
      out.z -= Math.cos(target.heading) * extra
    }
    return out
  }
  const directionScratch = new Vector3()
  function dragGround(x0: number, y0: number, x: number, y: number, fromX: number, fromZ: number) {
    project(previous, x0, y0)
    project(direction, x, y)
    target.x = clamp(fromX + previous.x - direction.x, fortress.x, eastLimit)
    target.z = clamp(fromZ + previous.z - direction.z, northLimit(target.x), LIMIT)
  }
  function move(e: PointerEvent) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const x = e.clientX,
      y = e.clientY
    const threshold = e.pointerType === 'touch' ? 9 : 5
    if (!p.drag && Math.hypot(x - p.startX, y - p.startY) < threshold) return
    const dx = x - p.x,
      dy = y - p.y,
      h = canvas.clientHeight
    if (!p.power && !p.drag && !multiTouch && !p.button) beginDrag(p)
    const action = useGame.getState().action
    if (!p.source && !p.drag && !multiTouch && !p.button) {
      const start = { clientX: p.startX, clientY: p.startY }
      if ('points' in action) {
        beforeStroke = action
        interact(start, canvas, camera, scene)
      }
    }
    p.drag = true
    if (gesture) {
      p.x = x
      p.y = y
      gesture(h)
    } else if (p.source || p.grip) {
      if (!multiTouch) carry(e, p)
    } else if (p.button === 2) {
      orbit((-dx / h) * 3.5, (-dy / h) * 1.35)
    } else if (multiTouch && 'points' in action) {
      // Wait for both fingers to lift before resuming the drawing.
      return
    } else if (!p.button && beforeStroke) {
      if (!multiTouch) interact(e, canvas, camera, scene, true)
    } else {
      dragGround(p.x, p.y, x, y, target.x, target.z)
    }
    p.x = x
    p.y = y
  }
  function up(e: PointerEvent) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    if (beforeStroke) {
      if (e.type === 'pointerup') interact(e, canvas, camera, scene, true)
      const { action } = useGame.getState()
      if (e.type === 'pointerup' && action.mode === 'water') {
        beforeStroke = undefined
        useGame.getState().waterUp()
      } else if (e.type !== 'pointerup' || !('points' in action) || action.points.length < 2)
        interruptStroke()
      else {
        beforeStroke = undefined
        useGame.getState().finishStroke()
      }
    } else if ((p.source || p.grip) && p.drag && !multiTouch) {
      if (e.type === 'pointerup' && carry(e, p)) useGame.getState().confirm()
      // Invalid, interrupted and off-canvas drops restore the original world.
      interruptDrop()
    } else if (p.power) {
      const game = useGame.getState()
      if (!p.drag && !p.button && e.type === 'pointerup' && game.aimPower === p.power)
        game.castPower?.(p.power, e.clientX, e.clientY)
    } else if (p.source && !p.drag && e.type === 'pointerup') {
      pickBuilding(p.source.kind)
    } else if (!p.drag && !p.button && !p.grip && e.type === 'pointerup') {
      const { action } = useGame.getState()
      if (action.mode === 'explore' || ((action.mode === 'build' || action.mode === 'zora' || action.mode === 'goron') && !action.preview))
        interact(e, canvas, camera, scene)
    }
    pointers.delete(e.pointerId)
    gesture = undefined
    if (!pointers.size) canvas.style.cursor = 'grab'
  }
  window.addEventListener('pointerdown', pickup, opts)
  canvas.addEventListener('pointerdown', down, opts)
  canvas.addEventListener('pointermove', move, opts)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, up, opts)
  for (const name of ['contextmenu', 'gesturestart', 'gesturechange', 'gestureend', 'selectstart'])
    canvas.addEventListener(name, prevent, opts)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(
        Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.009 : 0.0016), -0.38, 0.38)),
      )
    },
    opts,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      const game = useGame.getState()
      if (
        game.help || game.choosingRaid ||
        (e.target instanceof HTMLInputElement && (e.code.startsWith('Arrow') || e.code === 'Enter'))
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
        e.preventDefault()
        if (beforeStroke) clear()
        else game.undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Escape') {
        game.cancel()
        if (game.paletteOpen) game.setPaletteOpen(false)
      }
      if (e.code === 'KeyR') {
        if (game.action.mode === 'build' || game.action.mode === 'zora') game.rotate(Math.PI / 2)
        else reset()
      }
      if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) game.confirm()
      keys.add(e.code)
    },
    opts,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  window.addEventListener('blur', clear, opts)
  const unsubscribe = useGame.subscribe(({ help, action }) => {
    if (beforeStroke && action.mode !== beforeStroke.mode) beforeStroke = undefined
    if (help) clear()
  })
  return () => {
    unsubscribe()
    controller.abort()
    clear()
  }
}
