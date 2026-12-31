import { GameIcon } from '../GameIcon'
import { cartRoutes } from '../life/cartRoutes'
import { reachable } from '../life/forestry'
import { memo, useEffect, useMemo, useState } from 'react'
import * as volcanic from '../world/goronLand'
import * as lakes from '../world/zoraLand'
import * as snow from '../world/ritoLand'
import * as sands from '../world/desertLand'
import type { MapId } from '../maps'
import { pickBuilding, target } from '../input'
import { historyOf, siteOf, useGame } from '../store'
import { alreadyBuilt, categories, goronCategories, roadWidths, nameOf, hasBridge, itemName, boatCount, berths, canEnchant, hasMagic, isFort, zoraCategories, desertCategories, ritoCategories, spells, type Tool } from './planning'
import { useThumbnails } from './thumbnails'
import axeUrl from './axe.svg'

const paths = {
  check: 'M5 15l7 7L26 7',
  cancel: 'M7 7l16 16M23 7 7 23',
  rotate: 'M5 12A11 11 0 1 1 7 22 M4 4v9h9',
  undo: 'M3 12l8-8M3 12l8 8M4 12h13q10 0 10 12',
  snap: 'M5 6v11a10 10 0 0 0 20 0V6h-6v11a4 4 0 0 1-8 0V6z M5 11h6m8 0h6',
  remove: 'M4 8h22M11 7V4h8v3M7 9l2 18h12l2-18M13 13v9m4-9v9',
}
function Icon({ type }: { type: keyof typeof paths }) {
  return (
    <svg className={'action-' + type} viewBox="0 0 30 30" aria-hidden="true">
      <path d={paths[type]} />
    </svg>
  )
}

function AxeIcon({ cancel }: { cancel: boolean }) {
  return (
    <svg className="axe-icon" viewBox="0 0 40 40" aria-hidden="true">
      <image href={axeUrl} width="40" height="40" />
      {cancel && (
        <g strokeWidth="2.5">
          <circle cx="30" cy="30" r="8.5" fill="#ad3028" stroke="#fff3cb" />
          <path d="m27 27 6 6m0-6-6 6" stroke="white" />
        </g>
      )}
    </svg>
  )
}

const shortNames: Partial<Record<Tool, string>> = { market: 'Torg', linkHouse: 'Link', castle: 'Slott',
  rockHouse: 'Bostad', caveHome: 'Grotta', chiefHall: 'Hövding', lavaForge: 'Smedja', road: 'Väg',
  shellHouse: 'Bostad', villa: 'Villa', fishMarket: 'Fisktorg',
  grainMill: 'Kvarn', fletcher: 'Pilar', wingHall: 'Garde',
  travelTent: 'Tält', sunHall: 'Palats', camelYard: 'Kameler', dateGarden: 'Dadlar', amberMine: 'Bärnsten', wellHouse: 'Brunn', mirrorTower: 'Spegel' }
// The other maps have fewer tools, and pictures of their own for what they share.
const styles = new Map<unknown, { name: Exclude<MapId, 'hyrule'>; look: string }>([[goronCategories, { name: 'goron', look: ' goron-palette' }],
  [zoraCategories, { name: 'zora', look: ' goron-palette zora-palette' }], [ritoCategories, { name: 'rito', look: ' goron-palette rito-palette' }],
  [desertCategories, { name: 'desert', look: ' goron-palette desert-palette' }]])

const Palette = memo(function Palette({ tool, groups = categories }: { tool?: Tool | 'water'; groups?: { name: string; icon: Tool; items: Tool[] }[] }) {
  const [category, setCategory] = useState(groups[0])
  const open = useGame((s) => s.paletteOpen)
  const setOpen = useGame((s) => s.setPaletteOpen)
  const dragging = useGame((s) => s.action.mode === 'build' && s.action.dragging)
  const choose = useGame((s) => s.choose)
  const cancel = useGame((s) => s.cancel)
  const world = useGame(siteOf)
  const images = useThumbnails((s) => s.images)
  const style = styles.get(groups)
  const picture = (kind: Tool) => images[style && isFort(kind) ? `${style.name}-${kind}` as const
    : groups === zoraCategories && kind === 'road' ? 'zora-road' : kind]
  return (
    <section
      className={'palette' + (style?.look ?? '')}
      aria-label="Byggmeny"
      inert={dragging}
      data-open={open}
      data-editing={!!tool && !dragging}
    >
      <div className="tray categories">
        <i className="tip left" />
        <i className="tip right" />
        {groups.map((group) => (
          <button
            key={group.name}
            aria-expanded={open && category === group}
            aria-controls="build-options"
            aria-pressed={group.items.length === 1 ? tool === group.items[0] : undefined}
            onClick={() => {
              // A single tool needs no tray of its own.
              if (group.items.length === 1) {
                setOpen(false)
                return tool === group.items[0] ? cancel() : choose(group.items[0])
              }
              setOpen(!open || category !== group)
              setCategory(group)
            }}
          >
            {picture(group.icon) && <img src={picture(group.icon)} draggable="false" alt="" />}
            <span>{group.name}</span>
          </button>
        ))}
      </div>
      <div className="tray options" id="build-options" role="group" aria-label={category.name} inert={!open}>
        {category.items.map((kind) => {
          return (
            <button
              key={kind}
              disabled={alreadyBuilt(world, kind)}
              aria-pressed={kind === tool}
              aria-label={nameOf(kind)}
              data-building={kind === 'road' || kind === 'rail' || kind === 'wall' ? undefined : kind}
              onClick={(event) => {
                if (kind === 'road' || kind === 'rail' || kind === 'wall') return kind === tool ? cancel() : choose(kind)
                // Pointer gestures are captured by the canvas. Keep keyboard and
                // assistive activation available without replaying a drop as a click.
                if (event.detail === 0) pickBuilding(kind)
              }}
            >
              {picture(kind) && <img src={picture(kind)} draggable="false" alt="" />}
              <span>{shortNames[kind] ?? nameOf(kind)}</span>
            </button>
          )
        })}
        {groups === categories && category.icon === 'road' && (
          <button
            aria-pressed={tool === 'water'}
            onClick={() => tool === 'water' ? cancel() : useGame.getState().startWater('brush', 4)}
          >
            {images.water && <img src={images.water} draggable="false" alt="" />}
            <span>Vatten</span>
          </button>
        )}
      </div>
      {open && !tool && (
        <button
          className="palette-close jewel danger"
          aria-label="Stäng byggmenyn"
          aria-controls="build-options"
          onClick={() => setOpen(false)}
        >
          <Icon type="cancel" />
        </button>
      )}
    </section>
  )
})
// The landscape is large. Name the place in view.
const places = { rito: { land: snow, icon: 'snow' }, zora: { land: lakes, icon: 'brush' }, goron: { land: volcanic, icon: 'volcano' }, desert: { land: sands, icon: 'sun' } } as const
function RegionName({ map }: { map: Exclude<MapId, 'hyrule'> }) {
  const { land: { regionAt }, icon } = places[map]
  const [name, setName] = useState<string>(() => regionAt(target.x, target.z).name)
  useEffect(() => {
    const timer = setInterval(() => setName(regionAt(target.x, target.z).name), 250)
    return () => clearInterval(timer)
  }, [regionAt])
  return <div className="magnet jewel goron-count" role="status"><GameIcon name={icon} />{name}</div>
}

const waterTools = { brush: 'Skapa vatten', erase: 'Återställ mark' } as const

function WaterControls() {
  const tool = useGame(s => s.action.mode === 'water' ? s.action.tool : null)
  const radius = useGame(s => s.action.mode === 'water' ? s.action.radius : null)
  const startWater = useGame(s => s.startWater)
  if (!tool || !radius) return null
  return (
    <div className="width-tray jewel water-controls">
      <div role="group" aria-label="Vattenverktyg">
        {(['brush', 'erase'] as const).map(mode => (
          <button key={mode} aria-label={waterTools[mode]} title={waterTools[mode]}
            aria-pressed={tool === mode} onClick={() => startWater(mode, radius)}>
            <GameIcon name={mode} />
          </button>
        ))}
      </div>
      <div role="group" aria-label="Radie">
        {[2, 4, 7].map(size => (
          <button key={size} aria-label={`Radie ${size}`} title={`Radie ${size}`}
            aria-pressed={radius === size} onClick={() => startWater(tool, size)}>
            <i style={{ width: size * 3, height: size * 3 }} />
            {size}
          </button>
        ))}
      </div>
    </div>
  )
}

function RoadWidths() {
  const width = useGame((s) =>
    s.action.mode === 'road' || s.action.mode === 'resize'
      ? s.action.width
      : s.selection?.kind === 'road' ? s.selection.width : undefined,
  )
  const setWidth = useGame((s) => s.setRoadWidth)
  return (
    <div className="road-widths" role="group" aria-label="Vägbredd">
      {roadWidths.map((option) => (
        <button
          key={option.width}
          aria-pressed={option.width === (width ?? 1)}
          onClick={() => setWidth(option.width)}
        >
          <i aria-hidden="true" style={{ height: Math.round(6 * option.width) }} />
          {option.name}
        </button>
      ))}
    </div>
  )
}

function RotateSelection() {
  const turn = useGame((s) => s.turnSelected)
  const [problem, setProblem] = useState('')
  return (
    <>
      <button className="turn" onClick={() => setProblem(turn())} aria-label="Rotera 90°">
        <Icon type="rotate" />
        Rotera
      </button>
      {problem && <div className="turn-problem jewel bad" role="status">{problem}</div>}
    </>
  )
}

export function Toolbar() {
  const map = useGame(s => s.activeMap)
  const zora = useGame(s => s.activeMap === 'zora')
  const magic = useGame(s => s.activeMap === 'hyrule' && hasMagic(s.zora))
  const selection = useGame((s) => s.selection)
  const mode = useGame((s) => s.action.mode)
  const tool = useGame((s) =>
    s.action.mode === 'build' ? s.action.kind
      : s.action.mode === 'road' && s.action.rail ? 'rail'
      : s.action.mode === 'road' || s.action.mode === 'wall' || s.action.mode === 'water' ? s.action.mode : undefined,
  )
  const waterTool = useGame(s => s.action.mode === 'water' ? s.action.tool : null)
  const waterBlocked = useGame(s => s.action.mode === 'water' && s.action.preview.blocked.length > 0)
  const problem = useGame(s => 'problem' in s.action ? s.action.problem : '')
  const placementBlocked = useGame(s => 'blocked' in s.action && !!s.action.blocked)
  const ready = useGame((s) =>
    s.action.mode === 'water' ? s.action.preview.allowed.length > 0 :
    'parts' in s.action ? s.action.parts.some(part => part.valid) :
      s.action.mode === 'build' && !!s.action.preview,
  )
  const partial = ready && placementBlocked
  const canUndoStroke = useGame(({ action }) =>
    'completed' in action && (action.completed.length > 0 || action.points.length > 0),
  )
  const crossing = useGame(({ action }) =>
    action.mode === 'road' && action.parts.some(part => part.valid && hasBridge(part.points, action.width)),
  )
  const snap = useGame((s) => s.snap)
  const dragging = useGame((s) => s.action.mode === 'build' && s.action.dragging)
  const moving = useGame((s) => s.action.mode === 'build' && !!s.action.moving)
  const canUndo = useGame(s => historyOf(s).length > 0)
  const failed = useGame((s) => s.saveFailed)
  const { rotate, cancel, confirm, undo, toggleSnap, remove, setBoats, prioritize } = useGame.getState()
  const world = useGame(siteOf)
  const building = world.buildings.find(b => b.id === selection?.id)
  const forest = world.forestry
  const tree = selection?.kind === 'Oak' || selection?.kind === 'Pine' ? selection.id : undefined
  const mill = world.buildings.some(b => b.kind === 'sawmill')
  const priority = tree !== undefined && forest?.priority.includes(tree)
  const growing = forest?.planted.some(p => p.tree === tree)
  const assigned = forest?.jobs.some(j => j.tree === tree)
  const blocked = useMemo(() => {
    if (!mill || !selection) return false
    if (selection.kind === 'Oak' || selection.kind === 'Pine')
      return !assigned && !growing && !reachable(world, selection)
  }, [world, mill, selection, assigned, growing])
  const treeStatus = growing ? 'Växer' : assigned ? 'Avverkning pågår'
    : !mill ? 'Bygg ett sågverk först' : blocked && !priority ? 'Ingen väg från sågverket' : ''
  const waterHint = waterBlocked
    ? ready ? 'Blockerade områden lämnas orörda' : 'Området är blockerat'
    : ready ? 'Fortsätt dra eller bekräfta'
    : waterTool === 'erase' ? 'Dra för att återställa marken' : 'Dra för att skapa vatten'
  // The hint tells when the rails drawn so far bring another cart into motion.
  const runs = useGame(({ action, goron }) => action.mode === 'road' && !!action.rail &&
    cartRoutes({ ...goron, roads: [...goron.roads, ...action.parts.filter(part => part.valid).map((part, i) => ({ id: 'draft-' + i, kind: 'road' as const, points: part.points, rail: true as const }))] }).length > cartRoutes(goron).length)
  const hint = waterTool ? waterHint :
    (partial && 'Bygg den gröna delen') || problem ||
    (mode === 'wall'
      ? !ready
        ? 'Dra muren fritt'
        : 'Dra en ny del eller bekräfta muren'
      : tool === 'rail'
        ? !ready ? 'Dra räls från en gruva till en smedja eller malmkross' : runs ? 'Bekräfta så rullar gruvvagnen!' : 'Dra vidare till en smedja eller malmkross'
      : mode === 'road'
        ? !ready
          ? 'Dra vägen fritt'
          : crossing
            ? 'Dra en ny del eller bekräfta bron'
            : 'Dra en ny del eller bekräfta vägen'
        : !ready
          ? zora ? 'Dra ut på land eller vatten' : 'Dra ut på marken'
          : dragging
            ? moving ? 'Släpp för att flytta' : 'Släpp för att bygga'
            : 'Dra byggnaden eller tryck på ✓')
  return (
    <>
      {placementBlocked && <div id="placement-blocked" aria-hidden="true"><Icon type="cancel" /></div>}
      {failed && (
        <div className="warning" role="alert">
          Det går inte att spara lokalt
        </div>
      )}
      {mode === 'explore' && canUndo && (
        <button className="undo jewel" title="Ångra (⌘/Ctrl Z)" aria-label="Ångra" onClick={undo}>
          <Icon type="undo" />
        </button>
      )}
      {map !== 'hyrule' ? <RegionName key={'place-' + map} map={map} /> : <button
        className="magnet jewel"
        aria-pressed={snap}
        onClick={toggleSnap}
        title="Slå på eller av automatisk inpassning"
      >
        <Icon type="snap" />
        Fäst {snap ? 'på' : 'av'}
      </button>}
      {tool && (
        <div className={problem && !partial ? 'hint jewel bad' : 'hint jewel'} role="status">
          {partial ? <Icon type="check" /> : placementBlocked ? <Icon type="cancel" /> : <GameIcon name={moving || mode !== 'build' || !ready ? 'hand' : 'build'} />}
          {hint}
        </div>
      )}
      {tool && !dragging && (
        <>
          <div className="edit left">
            {mode === 'build' ? (
              <button
                className="jewel"
                aria-label="Rotera 90°"
                title="Rotera 90° (R)"
                onClick={() => rotate(Math.PI / 2)}
              >
                <Icon type="rotate" />
              </button>
            ) : (
              <button
                className="jewel"
                disabled={!canUndoStroke}
                aria-label="Ångra senaste draget"
                title="Ångra senaste draget (⌘/Ctrl Z)"
                onClick={undo}
              >
                <Icon type="undo" />
              </button>
            )}
          </div>
          <div className="edit right">
            <button
              className="jewel accept"
              title="Bekräfta"
              aria-label="Bekräfta"
              disabled={!ready || (!!problem && !partial)}
              onClick={confirm}
            >
              <Icon type="check" />
            </button>
            <button className="jewel danger" title="Avbryt" aria-label="Avbryt" onClick={cancel}>
              <Icon type="cancel" />
            </button>
          </div>
        </>
      )}
      {mode === 'water' && <WaterControls />}
      {tool === 'road' && (
        <div className="width-tray jewel">
          <RoadWidths />
        </div>
      )}
      {mode === 'resize' && problem && (
        <div className="hint jewel bad" role="status">{problem}</div>
      )}
      {selection ? (
        <div className="management jewel" role="group" aria-label="Hantera markerat föremål">
          {'rotation' in selection && <GameIcon name="hand" />}
          {selection.kind === 'road' && !selection.rail ? <RoadWidths /> : <span>{itemName(selection)}</span>}
          {selection.kind === 'crystalSpire' && <strong><GameIcon name="magic" /> Magi i byn</strong>}
          {building && map === 'hyrule' && canEnchant(building, magic) && (
            <button className="magic" aria-pressed={building.enchanted} onClick={useGame.getState().enchant}
              title={spells[building.kind]} aria-label={building.enchanted !== undefined ? spells[building.kind] : 'Uppgradera med magi – ' + spells[building.kind]}>
              <GameIcon name="magic" />
              {building.enchanted === undefined ? 'Magi' : <><b>{spells[building.kind]}</b><i aria-hidden="true" /></>}
            </button>
          )}
          {tree !== undefined && mill && (
            treeStatus ? <strong>{treeStatus}</strong> :
            <button className="turn" aria-pressed={!!priority} onClick={prioritize}>
              <AxeIcon cancel={!!priority} />
              {priority ? 'Ta bort prioritet' : 'Prioritera'}
            </button>
          )}
          {'rotation' in selection && <RotateSelection key={selection.id} />}
          {'rotation' in selection && selection.kind === 'harbor' && (
            <span className="boats" role="group" aria-label="Fiskebåtar">
              <button
                aria-label="Färre båtar"
                disabled={boatCount(selection) <= 1}
                onClick={() => setBoats(boatCount(selection) - 1)}
              >
                <GameIcon name="boat" />−
              </button>
              <b aria-live="polite">{boatCount(selection)}</b>
              <button
                aria-label="Fler båtar"
                disabled={boatCount(selection) >= berths(selection)}
                onClick={() => setBoats(boatCount(selection) + 1)}
              >
                <GameIcon name="boat" />+
              </button>
              {boatCount(selection) === 1 ? 'båt' : 'båtar'}
            </span>
          )}
          {mode === 'resize' ? (
            <button className="accept" aria-label="Bekräfta" disabled={!!problem} onClick={confirm}>
              <Icon type="check" />
            </button>
          ) : (
            <button className="remove" onClick={remove}>
              <Icon type="remove" />
              {selection.kind === 'wall' ? 'Riv muren' : 'rotation' in selection ? 'Riv' : 'Ta bort'}
            </button>
          )}
          <button
            aria-label={mode === 'resize' ? 'Avbryt' : 'Avmarkera'}
            className={mode === 'resize' ? 'danger' : undefined}
            onClick={cancel}
          >
            <Icon type="cancel" />
          </button>
        </div>
      ) : map !== 'hyrule' ? <Palette key={'tools-' + map} tool={tool} groups={{ goron: goronCategories, zora: zoraCategories, desert: desertCategories, rito: ritoCategories }[map]} /> : (
        <Palette tool={tool} />
      )}
    </>
  )
}
