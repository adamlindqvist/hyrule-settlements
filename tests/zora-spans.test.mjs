import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { hasGangway, lakeProblem, radial, zoraKinds } from '../src/build/zoraPlots.ts'
import { attach, planBridge, readSpans } from '../src/build/zoraSpans.ts'
import { distance } from '../src/build/planning.ts'
import { commute } from '../src/life/zoraTrip.ts'
import { readSave } from '../src/save.ts'
import { flushSave, onDemolition, travel, useGame } from '../src/store.ts'
import { focusHeight, seaDistance } from '../src/world/field.ts'
import { home, viewPose } from '../src/view.ts'
import { spanModel, zoraModel } from '../src/world/zoraModel.ts'
import { islands, lakeWalks, posts, ringHeight, ringRadius, toLake, toWorld } from '../src/world/zoraWalks.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('zora')
})

// Polar around the palace. Angle 2 looks out over the open southern bay.
const at = (angle, radius) => toWorld({ x: radius * Math.sin(angle), z: radius * Math.cos(angle) })
function draw(...stops) {
  if (game().action.mode !== 'span') game().choose('span')
  game().position(stops[0])
  for (let i = 1; i < stops.length; i++) for (let t = 0.05; t < 1.001; t += 0.05) {
    const a = stops[i - 1], b = stops[i]
    game().position({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) }, true)
  }
  game().finishStroke()
}
function bridge(...stops) {
  draw(...stops.length ? stops : [at(2, ringRadius), at(2, 62)])
  game().confirm()
  return game().world.zoraSpans.at(-1)
}
function place(p, kind = 'shellHouse') {
  game().choose(kind)
  game().position(p)
  game().confirm()
  return game().world.zoraPlots?.at(-1)
}
const walks = () => lakeWalks(game().world.zoraSpans)

test('buildings stand anywhere on open water, and a bridge drawn later reaches them', () => {
  const far = [at(2.05, 66), at(1.75, 64), at(-1.85, 60), at(-2.05, 68)]
  far.forEach((p, i) => place(p, zoraKinds[i]))
  assert.equal(game().world.zoraPlots.length, 4)
  const house = game().world.zoraPlots[0]
  assert.equal(hasGangway(radial(house, walks())), false)
  bridge(at(2, ringRadius), house)
  assert.equal(game().world.zoraPlots[0], house)
  const site = radial(house, walks())
  assert.ok(hasGangway(site) && site.distance < 6)
  assert.ok(walks().spanAt(site.walkway.edge))
  // Removing the bridge leaves the house standing on its own again.
  game().selectPlot(game().world.zoraSpans[0].id)
  game().remove()
  assert.equal(game().world.zoraPlots[0], house)
  assert.equal(hasGangway(radial(house, walks())), false)
})

test('buildings still keep clear of the shore, the bridges and one another', () => {
  const house = place(at(2, 60))
  for (const p of [house, at(2, 95), at(2, 24), toWorld(islands[0]), toWorld({ x: 0, z: -8 })])
    assert.ok(lakeProblem(game().world.zoraPlots, p))
  bridge(at(2.25, 40), at(2.25, 60))
  assert.equal(lakeProblem([], at(2.25, 50), undefined, walks()), 'Lämna plats för bron')
})

test('a curved bridge starts anywhere, survives travel and a reload, and undoes in one step', () => {
  const span = bridge(at(1.95, 56), at(2.1, 62), at(2.3, 58))
  assert.equal(game().action.mode, 'explore')
  assert.ok(span.points.length > 3)
  travel('hyrule')
  travel('zora')
  place(at(-1.95, 60))
  flushSave()
  const save = readSave()
  assert.deepEqual(save.world.zoraSpans, [span])
  assert.deepEqual(save.zoraHistory, [{ spans: null }, null])
  useGame.setState({ world: save.world, zoraHistory: save.zoraHistory })
  game().undo()
  assert.equal(game().world.zoraPlots, undefined)
  assert.equal(game().world.zoraSpans.length, 1)
  game().undo()
  assert.equal(game().world.zoraSpans, undefined)
})

test('strokes collect like roads: draw several, undo the last, confirm them together', () => {
  draw(at(2, 23), at(2, 62))
  draw(at(1.8, 52), at(2.2, 52))
  assert.equal(game().action.completed.length, 2)
  game().undo()
  assert.equal(game().action.completed.length, 1)
  draw(at(1.8, 52), at(2.2, 52))
  game().confirm()
  assert.equal(game().world.zoraSpans.length, 2)
  assert.equal(game().zoraHistory.length, 1)
  // They cross in the middle and share a junction there.
  const [a, b] = game().world.zoraSpans
  assert.ok(walks().course(b.id).meets.some(p => distance(p, toLake(at(2, 52))) < 3))
  const end = walks().nearest(...Object.values(toLake(at(2.2, 52))))
  assert.equal(walks().spanAt(end.edge), b)
  const route = walks().route(end, { edge: 0, s: 1 })
  assert.ok(Number.isFinite(route.length))
  assert.ok(route.legs.some(leg => walks().spanAt(leg.edge) === a))
})

test('a bridge can leave from any side of the ring deck', () => {
  game().toggleSnap()
  for (let a = 0.4; a < 5.9; a += 0.1) for (const r of [21.8, 23, 24.2]) {
    if (Math.min(Math.abs(a - 2.356), Math.abs(a - 3.927)) < 0.25) continue
    const plan = planBridge([], [at(a, r), at(a, 40)])
    // The shore lies closer in front of the palace.
    if (plan.problem !== 'Bron måste stanna på sjön') assert.equal(plan.problem, '', a + ' ' + r)
  }
})

test('only the green stretches of a blocked stroke are built', () => {
  const house = place(at(2, 50))
  draw(at(1.75, 50), at(2.25, 50))
  const { action } = game()
  assert.deepEqual(action.parts.map(p => p.valid), [true, false, true])
  assert.equal(action.problem, 'Dra bron runt byggnaden')
  assert.ok(distance(action.blocked, house) < 6)
  game().confirm()
  assert.equal(game().world.zoraSpans.length, 2)
  for (const span of game().world.zoraSpans) for (const p of span.points) assert.ok(distance(p, house) > 4.9)
  const reason = (a, b) => planBridge([], [a, b]).problem
  assert.equal(reason(at(2, 60), at(2, 95)), 'Bron måste stanna på sjön')
  const [{ x, z }] = islands
  assert.equal(reason(toWorld({ x: x - 12, z: z - 6 }), toWorld({ x: x + 14, z: z - 6 })), 'Dra bron runt träden')
  assert.equal(reason(toWorld({ x: 22, z: 8 }), toWorld({ x: -22, z: 8 })), 'Lämna plats för palatset och fontänen')
  assert.equal(reason(at(2, 50), at(2, 51)), 'Dra bron längre')
})

test('drawn bridges can be demolished in any order', () => {
  const inner = bridge(at(2, 23), at(2, 58))
  const outer = bridge(at(2, 58), at(2.25, 60))
  const removed = []
  const stop = onDemolition(items => removed.push(...items))
  game().selectPlot(inner.id)
  assert.equal(game().action.zora, inner.id)
  game().remove()
  stop()
  assert.deepEqual(removed, [inner])
  assert.deepEqual(game().world.zoraSpans, [outer])
  game().undo()
  assert.deepEqual(game().world.zoraSpans, [inner, outer])
})

test('residents walk drawn bridges without jumping at the junctions', () => {
  bridge(at(2, 23), at(1.95, 50), at(2.1, 64))
  bridge(at(1.85, 56), at(2.2, 56))
  const house = place(at(2.18, 63)), pool = place(at(1.3, 30), 'fishPool')
  const route = commute(house, pool, walks())
  assert.ok(Number.isFinite(route.duration))
  let last = route.pose(-route.duration), crossed = false
  for (let t = -route.duration; t < 0; t += 0.05) {
    const p = route.pose(t)
    assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 0.2)
    crossed ||= !!walks().spanAt(walks().nearest(p.x, p.z).edge)
    last = p
  }
  assert.ok(crossed)
  // Without a way there on foot, nobody commutes.
  assert.equal(commute(house, pool).duration, Infinity)
})

test('a loose bridge between two houses never costs them their gangway to the city', () => {
  const house = place(at(1.75, 38)), pool = place(at(2.3, 38), 'fishPool')
  assert.ok(walks().linked(radial(house, walks()).walkway.edge))
  const before = commute(house, pool, walks())
  bridge(house, at(2.02, 46), pool)
  const span = game().world.zoraSpans[0]
  const { walkway, beside } = radial(house, walks())
  assert.equal(walks().spanAt(beside.edge), span)
  assert.equal(walks().spanAt(walkway.edge), undefined)
  // Residents still take the direct way between the two.
  const after = commute(house, pool, walks())
  assert.ok(after.duration < before.duration)
  let crossed = false
  for (let t = -after.duration; t < 0; t += 0.1) {
    const p = after.pose(t)
    assert.ok(Number.isFinite(p.x + p.z + p.heading))
    crossed ||= walks().spanAt(walks().nearest(p.x, p.z).edge) === span
  }
  assert.ok(crossed)
})

test('an end beside another bridge joins it, with the magnet off as well', () => {
  game().toggleSnap()
  bridge(at(1.85, 25), at(1.85, 60))
  const near = walks().nearest(...Object.values(toLake(at(1.85, 55))))
  assert.ok(Number.isFinite(walks().route(near, { edge: 0, s: 1 }).length))
})

test('damaged bridges are dropped while the rest of the save loads', () => {
  const span = bridge()
  flushSave()
  const data = JSON.parse(saved)
  const [first] = span.points
  data.world.zoraSpans.push(null, { ...span }, { ...span, id: 'dry', points: [first, { x: 0, z: 0 }] },
    { ...span, id: 'nan', points: [first, { x: null, z: 1 }] }, { ...span, id: 'dot', points: [first, first] }, { ...span, id: 'none', points: 3 })
  saved = JSON.stringify(data)
  assert.deepEqual(readSave().world.zoraSpans, [span])
  data.world.zoraSpans = 'broken'
  saved = JSON.stringify(data)
  assert.deepEqual(readSave().world.zoraSpans, [])
  assert.deepEqual(readSpans(undefined), [])
})

test('village edits and undo leave the drawn bridges alone', () => {
  bridge()
  travel('hyrule')
  game().choose('span')
  assert.equal(game().action.mode, 'explore')
  game().choose('cottage')
  game().position({ x: 6, z: 4 })
  game().confirm()
  assert.equal(game().world.buildings.length, 1)
  flushSave()
  assert.ok(!JSON.parse(saved).history.some(w => 'zoraSpans' in w))
  game().undo()
  assert.equal(game().world.buildings.length, 0)
  assert.equal(game().world.zoraSpans.length, 1)
})

test('landings avoid the lamps, which stand where the city model builds them', () => {
  const { city, lights } = zoraModel()
  const pos = city.getAttribute('position')
  for (const post of posts) {
    let lamp = false
    for (let i = 0; i < pos.count && !lamp; i++) {
      const d = Math.hypot(pos.getX(i) - post.x, pos.getZ(i) - post.z)
      lamp = pos.getY(i) > ringHeight + 0.2 && Math.abs(d - 1.36) < 0.45
    }
    assert.ok(lamp, 'no lamp at ' + JSON.stringify(post))
    const p = toLake(attach(lakeWalks(), toWorld(post), 5))
    assert.ok(distance(p, post) > 1.9)
    assert.ok(lakeWalks().nearest(p.x, p.z).distance < 1e-6)
  }
  city.dispose()
  lights.dispose()
  const { line, meets, gap } = walks().course(bridge(at(2, 23), at(1.85, 50), at(2.15, 60)).id) ?? lakeWalks(game().world.zoraSpans).course(game().world.zoraSpans[0].id)
  assert.equal(meets.length, 1)
  for (const mesh of Object.values(spanModel(line, meets, gap))) {
    const { array } = mesh.getAttribute('position')
    assert.ok(array.length && array.every(Number.isFinite))
    mesh.dispose()
  }
})

test('a bridge reaches the islands and gives buildings beside them a way home', () => {
  for (const { x, z, side } of islands) {
    const span = bridge(toWorld({ x: side * 8.8, z: -21.2 }), toWorld({ x, z }))
    assert.equal(game().action.mode, 'explore')
    const [end] = [toLake(span.points.at(-1))]
    assert.ok(distance(end, { x, z }) < 1)
    const beach = place(toWorld({ x: x - side * 19, z: z + 12 }))
    const site = radial(beach, walks())
    assert.ok(hasGangway(site) && walks().linked(site.walkway.edge))
  }
  assert.equal(game().world.zoraSpans.length, 2)
})

test('drawing across a crowded lake stays quick', () => {
  for (let i = 0; i < 6; i++) bridge(at(1.75 + i * 0.1, 40), at(1.75 + i * 0.1, 66))
  game().choose('span')
  const start = performance.now()
  draw(at(1.7, 60), at(2.35, 60), at(2.35, 45), at(1.7, 48))
  assert.ok(performance.now() - start < 1500)
  assert.ok(game().action.completed.length === 1)
})

test('the camera stays above the lamps of a drawn bridge', () => {
  bridge()
  const { x, z } = at(2, 50)
  assert.ok(seaDistance(x, z) < 80)
  const view = { ...home, pitch: 0.1, distance: 5, x, z: z - 5 * Math.cos(0.1) }
  assert.ok(viewPose(view, focusHeight(x, z) - 5, game().world, undefined, 'zora').y > ringHeight + 1.8)
})
