import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useGame } from '../store'
import { createTrolls } from './ForestLife'
import { Ganondorf, type Host } from './Ganondorf'
import { underAttack } from './GoronLife'
import type { Raider, Raids } from './raids'
import { sample, type Routine } from './routines'
import { shadowFolk, type Monster } from './shadowFolk'
import type { Troll } from './trolls'
import { raiderTypes } from './waves'

// Everyone on foot, for the gates to open to.
export const shadowCrowd: Pick<ReturnType<typeof sample>, 'x' | 'y' | 'z' | 'heading' | 'activity'>[] = []
export const lordSize = 2

// Armed monsters are drawn as the fighters they are, with a weapon in hand.
type Actor = { person: Monster; troll: Troll; body: Raider & Host; scale: number }

export function DuskFolk({ raids }: { raids: Raids }) {
  const { buildings, roads } = useGame(s => s.shadow)
  const { actors, defenders, lord, giants } = useMemo(() => {
    const actors = shadowFolk(useGame.getState().shadow).map((person): Actor => ({
      person, scale: person.scale,
      troll: { ...person, role: 'troll', variant: raiderTypes[person.troop].variant ?? 0 } as Troll,
      body: { kind: person.troop, hp: 1, swing: 0 } as Actor['body'],
    }))
    return {
      actors, lord: actors.find(a => a.person.troop === 'ganondorf'),
      giants: actors.filter(a => a.person.troop === 'hinox' || a.person.troop === 'stone').length,
      defenders: actors.filter(a => a.person.duty).map(a => a.person as unknown as Routine),
    }
  }, [buildings, roads])
  const cast = useMemo(() => createTrolls(Math.max(1, actors.length), Math.max(1, giants)), [actors.length, giants])
  useEffect(() => () => cast.dispose(), [cast])
  const shelter = useRef(0)
  useFrame(({ clock, camera, size }, dt) => {
    const game = useGame.getState(), { shadowWins: wins, action } = game, t = clock.elapsedTime
    raids.wins = wins
    shadowCrowd.length = 0
    if (!game.choosingRaid) raids.tick(game.shadow, defenders, t, Math.min(dt, 0.15))
    if (raids.wins !== wins) useGame.setState({ shadowWins: raids.wins })
    const alarm = underAttack(raids)
    // Those who don't fight hide until it is over.
    shelter.current += Math.max(-dt * 1.4, Math.min(dt * 1.4, Number(alarm) - shelter.current))
    cast.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    for (const mesh of cast.meshes) mesh.count = 0
    // Homes and workplaces disappear with whoever carries them.
    const moving = action.mode === 'build' ? action.moving : undefined
    for (const [i, { person, troll, body, scale }] of actors.entries()) {
      const fighter = raids.poses.get(person as unknown as Routine), day = sample(person, t), hiding = person.duty ? 0 : shelter.current
      const away = hiding >= 1 || (fighter && !fighter.hp) || (!fighter && raids.buildingScale(person.owner) < 0.6) || (!!moving && person.owner === moving)
      body.hp = away ? 0 : 1
      if (away) continue
      const { x, y, z, heading, stride } = fighter ?? day, walking = fighter ? fighter.walking : day.activity === 'walk'
      Object.assign(body, { x, y, z, heading, stride, walking, swing: fighter?.swing ?? 0, strike: fighter?.slam })
      shadowCrowd.push({ x, y, z, heading, activity: walking ? 'walk' : 'rest' })
      if (person.troop === 'ganondorf') continue
      if (person.troop === 'hinox') cast.drawHinox(body, t + i, 0)
      else if (person.troop === 'stone') cast.drawGiant(body, 0)
      else if (fighter || person.duty === 'guard' || (person.duty && alarm)) cast.draw(troll, t, i, body)
      else {
        troll.scale = scale * (1 - hiding)
        cast.draw(troll, t, i)
      }
    }
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }, -1) // Before the gates and the attackers read where everybody is.
  return <>
    {cast.meshes.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}
    {lord && <Ganondorf raids={raids} host={lord.body} size={lordSize} />}
  </>
}
