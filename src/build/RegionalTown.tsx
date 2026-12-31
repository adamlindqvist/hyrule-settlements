import { useEffect, useMemo, type ComponentType } from 'react'
import { siteOf, useGame } from '../store'
import type { Raids } from '../life/raids'
import type { Structure } from './planning'
import { Plot, RoadPreview, RoadStrip, RoadSurface, rubbleGeometry, WallPreview } from './Settlement'
import { Walls } from './VillageBuildings'

// Keep the colours of a home when others are moved or torn down.
const variantOf = (id: string) => [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % 30

type Props = {
  raids: Raids
  palette: [string, string, string, string]
  make: NonNullable<Parameters<typeof Walls>[0]['make']>
  Building: ComponentType<{ item: Structure; variant: number; selected: boolean; raids: Raids }>
  Preview: ComponentType<{ kind: Structure['kind'] }>
}

export function RegionalTown({ raids, palette, make, Building, Preview }: Props) {
  const rubble = useMemo(() => rubbleGeometry(palette), [palette])
  useEffect(() => () => rubble.dispose(), [rubble])
  const { buildings, roads } = useGame(siteOf)
  const selected = useGame(s => s.selection?.id)
  const resize = useGame(s => s.action.mode === 'resize' ? s.action : null)
  const kind = useGame(s => s.action.mode === 'build' ? s.action.kind : null)
  const moving = useGame(s => s.action.mode === 'build' ? s.action.moving : null)
  return <>
    <RoadSurface roads={roads} exclude={resize ? selected : undefined} />
    {roads.map(road => {
      const preview = selected === road.id ? resize : null
      return <RoadStrip key={road.id} points={road.points} width={preview?.width ?? road.width} item={preview ? undefined : road}
        selected={selected === road.id} problem={preview?.problem} />
    })}
    <Walls walls={buildings.filter(b => b.kind === 'wall')} moving={moving} raids={raids} rubble={rubble} make={make} look="auto" />
    <WallPreview />
    {buildings.map(b => b.kind !== 'wall' && b.id !== moving && <Plot key={b.id} item={b} raids={raids} rubble={rubble}>
      <Building item={b} variant={variantOf(b.id)} selected={selected === b.id} raids={raids} />
    </Plot>)}
    {kind && kind !== 'wall' && <Preview key={kind} kind={kind} />}
    <RoadPreview />
  </>
}
