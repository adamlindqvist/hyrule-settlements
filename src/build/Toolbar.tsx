import { goronCatalog, goronKinds, starterPlots } from './goronPlots'
import { goronResidents } from '../life/goronRoutines'
import { zoraCatalog, zoraKinds } from './zoraPlots'
import { repairCost, repairSeconds } from '../life/repairs'
import { zoraHint } from '../world/zoraRoad'
import { GameIcon } from '../GameIcon'
import { reachable, treesOnPlot, withPlans, woodCost } from '../life/forestry'
import { memo, useMemo, useState } from 'react'
import { pickBuilding } from '../input'
import { useGame } from '../store'
import { features, alreadyBuilt, categories, roadWidths, nameOf, hasBridge, itemName, boatCount, berths, canEnchant, spells, type Tool } from './planning'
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

const shortNames: Partial<Record<Tool, string>> = { market: 'Torg', linkHouse: 'Link', zeldaHouse: 'Zelda', castle: 'Slott' }

const Palette = memo(function Palette({ tool }: { tool?: Tool | 'water' }) {
  const [category, setCategory] = useState(categories[0])
  const open = useGame((s) => s.paletteOpen)
  const setOpen = useGame((s) => s.setPaletteOpen)
  const dragging = useGame((s) => (s.action.mode === 'build' || s.action.mode === 'zora') && s.action.dragging)
  const choose = useGame((s) => s.choose)
  const cancel = useGame((s) => s.cancel)
  const world = useGame((s) => s.world)
  const gameMode = useGame(s => s.gameMode)
  const plots = withPlans(world)
  const images = useThumbnails((s) => s.images)
  return (
    <section
      className="palette"
      aria-label="Byggmeny"
      inert={dragging}
      data-open={open}
      data-editing={!!tool && !dragging}
    >
      <div className="tray categories">
        <i className="tip left" />
        <i className="tip right" />
        {categories.map((group) => (
          <button
            key={group.name}
            aria-expanded={open && category === group}
            aria-controls="build-options"
            onClick={() => {
              setOpen(!open || category !== group)
              setCategory(group)
            }}
          >
            {images[group.icon] && <img src={images[group.icon]} draggable="false" alt="" />}
            <span>{group.name}</span>
          </button>
        ))}
      </div>
      <div className="tray options" id="build-options" role="group" aria-label={category.name} inert={!open}>
        {category.items.map((kind) => {
          const cost = woodCost(world, gameMode, kind)
          const price = cost ? cost + ' trä' : kind === 'sawmill' && gameMode === 'resources' ? 'Gratis' : ''
          return (
            <button
              key={kind}
              disabled={alreadyBuilt(plots, kind)}
              aria-pressed={kind === tool}
              aria-label={nameOf(kind)}
              aria-description={price || undefined}
              data-building={kind === 'road' || kind === 'wall' ? undefined : kind}
              onClick={(event) => {
                if (kind === 'road' || kind === 'wall') return kind === tool ? cancel() : choose(kind)
                // Pointer gestures are captured by the canvas. Keep keyboard and
                // assistive activation available without replaying a drop as a click.
                if (event.detail === 0) pickBuilding(kind)
              }}
            >
              {images[kind] && <img src={images[kind]} draggable="false" alt="" />}
              <span>{shortNames[kind] ?? nameOf(kind)}</span>
              {price && <small className="price" data-short={cost > (world.forestry?.wood ?? 0)}>{price}</small>}
            </button>
          )
        })}
        {category.icon === 'road' && (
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
function LakePalette() {
  const lake = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  const images = useThumbnails(s => s.images)
  return (
    <section className="palette" aria-label="Bygg i Zora Domain" data-open="true"
      data-editing="true" inert={lake?.dragging}>
      <div className="tray options">
        {zoraKinds.map(kind => {
          const item = zoraCatalog[kind]
          return (
            <button key={kind} aria-label={item.name} aria-pressed={kind === lake?.kind}
              data-building={kind} onClick={event => { if (!event.detail) pickBuilding(kind) }}>
              {images[kind] && <img src={images[kind]} draggable="false" alt="" />}
              <span>{item.name}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function MountainPalette() {
  const plots = useGame(s => s.world.goronPlots ?? starterPlots)
  const draft = useGame(s => s.action.mode === 'goron' ? s.action : undefined)
  const selected = useGame(s => s.action.mode === 'explore' ? s.action.goron : undefined)
  const images = useThumbnails(s => s.images)
  const population = useMemo(() => goronResidents(plots).length, [plots])
  const { cancel, confirm, remove, moveGoron } = useGame.getState()
  const kind = selected !== undefined && plots[selected]?.kind
  return <>
    <div className="magnet jewel goron-count"><GameIcon name="volcano" />Goron · {population} invånare</div>
    {selected !== undefined && kind ? (
      <div className="management jewel goron-management" role="group" aria-label="Hantera bygge i Goron">
        <span>{goronCatalog[kind].name}</span>
        <button onClick={() => moveGoron(selected)}><GameIcon name="hand" />Flytta</button>
        <button className="remove" onClick={remove}><Icon type="remove" />Riv</button>
        <button aria-label="Avmarkera" onClick={cancel}><Icon type="cancel" /></button>
      </div>
    ) : (
      <section className="palette goron-tray" aria-label="Bygg i Goron" data-open="true" data-editing="true" inert={draft?.dragging}>
        <div className="tray options">
          {goronKinds.map(k => <button key={k} aria-label={goronCatalog[k].name} aria-pressed={draft?.kind === k}
            data-building={k} onClick={e => { if (!e.detail) pickBuilding(k) }}>
            {images[k] && <img src={images[k]} draggable="false" alt="" />}
            <span>{goronCatalog[k].label}</span>
          </button>)}
        </div>
      </section>
    )}
    {draft && <>
      <div className={'hint jewel goron-hint' + (draft.problem ? ' bad' : '')} role="status">
        <GameIcon name="hand" />
        {draft.problem || (draft.dragging ? 'Släpp för att ' + (draft.moving !== undefined ? 'flytta' : 'bygga')
          : 'Dra byggnaden eller tryck på ✓')}
      </div>
      {!draft.dragging && <div className="edit right">
        <button className="jewel accept" title="Bekräfta" aria-label="Bekräfta" disabled={!draft.preview || !!draft.problem} onClick={confirm}>
          <Icon type="check" />
        </button>
        <button className="jewel danger" title="Avbryt" aria-label="Avbryt" onClick={cancel}><Icon type="cancel" /></button>
      </div>}
    </>}
  </>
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
  const goron = useGame(s => s.action.mode === 'goron' ||
    (s.action.mode === 'explore' && s.inGoron && !s.selection))
  const zora = useGame(s => s.world.zoraBridge && (s.action.mode === 'zora' ||
    (s.action.mode === 'explore' && s.inZora && !s.selection)))
  const plot = useGame(s => {
    const id = s.action.mode === 'explore' && s.action.zora
    return id ? s.world.zoraPlots?.find(p => p.id === id) : undefined
  })
  const lake = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  const selection = useGame((s) => s.selection)
  const mode = useGame((s) => s.action.mode)
  const tool = useGame((s) =>
    s.action.mode === 'build' ? s.action.kind
      : s.action.mode === 'road' || s.action.mode === 'wall' || s.action.mode === 'water' ? s.action.mode : undefined,
  )
  const waterTool = useGame(s => s.action.mode === 'water' ? s.action.tool : null)
  const waterBlocked = useGame(s => s.action.mode === 'water' && s.action.preview.blocked.length > 0)
  const problem = useGame(s => 'problem' in s.action ? s.action.problem : '')
  const placementBlocked = useGame(s => 'blocked' in s.action && !!s.action.blocked)
  const ready = useGame((s) =>
    s.action.mode === 'water' ? s.action.preview.allowed.length > 0 :
    'parts' in s.action ? s.action.parts.some(part => part.valid) :
      (s.action.mode === 'build' || s.action.mode === 'zora') && !!s.action.preview,
  )
  const partial = ready && placementBlocked
  const canUndoStroke = useGame(({ action }) =>
    'completed' in action && (action.completed.length > 0 || action.points.length > 0),
  )
  const crossing = useGame(({ action }) =>
    action.mode === 'road' && action.parts.some(part => part.valid && hasBridge(part.points, action.width)),
  )
  const snap = useGame((s) => s.snap)
  const dragging = useGame((s) => (s.action.mode === 'build' || s.action.mode === 'zora') && s.action.dragging)
  const moving = useGame((s) => (s.action.mode === 'build' || s.action.mode === 'zora') && !!s.action.moving)
  const canUndo = useGame((s) => s.history.length > 0)
  const failed = useGame((s) => s.saveFailed)
  const { rotate, cancel, confirm, undo, toggleSnap, remove, setBoats, prioritize } = useGame.getState()
  const world = useGame(s => s.world)
  const draftRoads = useGame(s => s.action.mode === 'road' && !s.action.pointer ? s.action.draft.roads : null)
  const connection = useMemo(() => draftRoads ? zoraHint(world, draftRoads) : '', [world, draftRoads])
  const resources = useGame(s => s.gameMode === 'resources')
  const preview = useGame(s => s.action.mode === 'build' ? s.action.preview : null)
  const building = world.buildings.find(b => b.id === selection?.id)
  const selected = resources && building
  const loss = selected ? world.damage?.[selected.id] ?? 0 : 0
  const job = selected && world.repairs?.[selected.id]
  const cost = selected ? repairCost(world, selected) : 0
  const safe = useGame(s => s.raidStatus?.phase !== 'battle' && s.raidStatus?.phase !== 'warning')
  const repair = useGame(s => s.repair)
  const forest = world.forestry
  const plan = forest?.plans.find(p => p.building.id === selection?.id)
  const tree = selection?.kind === 'Oak' || selection?.kind === 'Pine' ? selection.id : undefined
  const mill = world.buildings.some(b => b.kind === 'sawmill' && (!resources || world.damage?.[b.id] !== 1))
  const priority = tree !== undefined && forest?.priority.includes(tree)
  const growing = forest?.planted.some(p => p.tree === tree)
  const assigned = forest?.jobs.some(j => j.tree === tree)
  const blocked = useMemo(() => {
    if (!mill || !selection) return false
    if (selection.kind === 'Oak' || selection.kind === 'Pine')
      return !assigned && !growing && !reachable(world, selection, resources)
    return plan && plan.building.kind !== 'sawmill' && features(world.seed).some(t =>
      plan.trees.includes(t.id) && !world.removed.includes(t.id) &&
      !forest?.jobs.some(j => j.tree === t.id) && !reachable(world, t, resources))
  }, [world, mill, selection, assigned, growing, plan, forest, resources])
  const treeStatus = growing ? 'Växer' : assigned ? 'Avverkning pågår'
    : !mill ? 'Bygg ett sågverk först' : blocked && !priority ? 'Ingen väg från sågverket' : ''
  const clearing = resources && preview && !moving && !problem && treesOnPlot(world, preview).length > 0
  const waterHint = waterBlocked
    ? ready ? 'Blockerade områden lämnas orörda' : 'Området är blockerat'
    : ready ? 'Fortsätt dra eller bekräfta'
    : waterTool === 'erase' ? 'Dra för att återställa marken' : 'Dra för att skapa vatten'
  const hint = waterTool ? waterHint : connection ||
    (partial && 'Bygg den gröna delen') || problem ||
    (clearing && (mill || preview?.kind === 'sawmill' ? 'Placera ritning · Tomten röjs först' : 'Placera ritning · Kräver sågverk')) ||
    (mode === 'wall'
      ? !ready
        ? 'Dra muren fritt'
        : 'Dra en ny del eller bekräfta muren'
      : mode === 'road'
        ? !ready
          ? 'Dra vägen fritt'
          : crossing
            ? 'Dra en ny del eller bekräfta bron'
            : 'Dra en ny del eller bekräfta vägen'
        : !ready
          ? lake ? 'Dra ut på sjön' : 'Dra ut på marken'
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
      {!goron && <button
        className="magnet jewel"
        aria-pressed={snap}
        onClick={toggleSnap}
        title="Slå på eller av automatisk inpassning"
      >
        <Icon type="snap" />
        Fäst {snap ? 'på' : 'av'}
      </button>}
      {(tool || lake) && (
        <div className={problem && !partial ? 'hint jewel bad' : 'hint jewel'} role="status">
          {partial ? <Icon type="check" /> : placementBlocked ? <Icon type="cancel" /> : <GameIcon name={moving || (mode !== 'build' && !lake) || !ready ? 'hand' : 'build'} />}
          {hint}
        </div>
      )}
      {(tool || lake) && !dragging && (
        <>
          <div className="edit left">
            {mode === 'build' || lake ? (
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
      {mode === 'road' && (
        <div className="width-tray jewel">
          <RoadWidths />
        </div>
      )}
      {mode === 'resize' && problem && (
        <div className="hint jewel bad" role="status">{problem}</div>
      )}
      {selection ? (
        <div className="management jewel" role="group" aria-label="Hantera markerat föremål">
          {selected && loss > 0 && (
            <div className="repairs jewel">
              <strong>{loss === 1 ? 'Raserad' : Math.round(100 * (1 - loss)) + ' % hälsa'}</strong>
              {job ? <strong>{safe ? 'Reparerar' : 'Pausad'} · {Math.ceil(job.remaining)} s</strong> :
              <button disabled={!safe || cost > (forest?.wood ?? 0)} onClick={() => repair(selected.id)}>
                {!safe ? 'Efter anfallet' : loss === 1 ? 'Återuppbygg' : 'Reparera'} · {cost} trä · {repairSeconds(loss).toLocaleString('sv-SE')} s
              </button>}
            </div>
          )}
          {'rotation' in selection && !plan && <GameIcon name="hand" />}
          {selection.kind === 'road' ? <RoadWidths /> : <span>{itemName(selection)}</span>}
          {building && loss < 1 && canEnchant(world, building) && (
            <button className="magic" aria-pressed={building.enchanted} onClick={useGame.getState().enchant}
              title={spells[building.kind]} aria-label={building.enchanted !== undefined ? spells[building.kind] : 'Uppgradera med magi – ' + spells[building.kind]}>
              <GameIcon name="magic" />
              {building.enchanted === undefined ? 'Magi' : <><b>{spells[building.kind]}</b><i aria-hidden="true" /></>}
            </button>
          )}
          {plan && <strong>{!mill && selection.kind !== 'sawmill' ? 'Väntar på sågverk'
            : blocked ? 'Ingen väg till tomten' : 'Röjning · ' + plan.trees.filter(id => !world.removed.includes(id)).length + ' träd'}</strong>}
          {tree !== undefined && (mill || resources) && (
            treeStatus ? <strong>{treeStatus}</strong> :
            <button className="turn" aria-pressed={!!priority} onClick={prioritize}>
              <AxeIcon cancel={!!priority} />
              {priority ? 'Ta bort prioritet' : 'Prioritera'}
            </button>
          )}
          {!plan && 'rotation' in selection && <RotateSelection key={selection.id} />}
          {loss < 1 && !plan && 'rotation' in selection && selection.kind === 'harbor' && (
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
          ) : (tree === undefined || !resources) && (
            <button className="remove" onClick={remove}>
              <Icon type="remove" />
              {plan ? 'Avbryt bygge' : selection.kind === 'wall' ? 'Riv muren' : 'rotation' in selection ? 'Riv' : 'Ta bort'}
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
      ) : plot ? (
        <div className="management jewel" role="group" aria-label="Hantera markerat föremål">
          <GameIcon name="hand" />
          <span>{zoraCatalog[plot.kind].name}</span>
          {plot.kind === 'crystalSpire' && <strong><GameIcon name="magic" /> Magi i byn</strong>}
          <RotateSelection />
          <button className="remove" onClick={remove}><Icon type="remove" />Riv</button>
          <button aria-label="Avmarkera" onClick={cancel}><Icon type="cancel" /></button>
        </div>
      ) : goron ? <MountainPalette /> : zora ? <LakePalette /> : (
        <Palette tool={tool} />
      )}
    </>
  )
}
