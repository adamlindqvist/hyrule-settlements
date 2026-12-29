import { goronCatalog, goronKinds, starterPlots } from './goronPlots'
import { goronResidents } from '../life/goronRoutines'
import { zoraCatalog, zoraCategories, type ZoraKind } from './zoraPlots'
import { GameIcon } from '../GameIcon'
import { reachable } from '../life/forestry'
import { memo, useMemo, useState } from 'react'
import { pickBuilding } from '../input'
import { useGame } from '../store'
import { alreadyBuilt, categories, roadWidths, nameOf, hasBridge, itemName, boatCount, berths, canEnchant, spells, type Tool } from './planning'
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

const shortNames: Partial<Record<Tool, string>> = { market: 'Torg', linkHouse: 'Link', castle: 'Slott' }

const Palette = memo(function Palette({ tool }: { tool?: Tool | 'water' }) {
  const [category, setCategory] = useState(categories[0])
  const open = useGame((s) => s.paletteOpen)
  const setOpen = useGame((s) => s.setPaletteOpen)
  const dragging = useGame((s) => (s.action.mode === 'build' || s.action.mode === 'zora') && s.action.dragging)
  const choose = useGame((s) => s.choose)
  const cancel = useGame((s) => s.cancel)
  const world = useGame((s) => s.world)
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
          return (
            <button
              key={kind}
              disabled={alreadyBuilt(world, kind)}
              aria-pressed={kind === tool}
              aria-label={nameOf(kind)}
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
const shortLakeNames: Partial<Record<ZoraKind, string>> = { shellHouse: 'Bostad', villa: 'Villa', fishMarket: 'Fisktorg' }
// The same two levels as in the village. The bridge is a tool of its own.
function LakePalette() {
  const draft = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  const drawing = useGame(s => s.action.mode === 'span')
  const images = useThumbnails(s => s.images)
  const open = useGame(s => s.paletteOpen) && !drawing
  const [category, setCategory] = useState<typeof zoraCategories[number]>(zoraCategories[0])
  const { choose, cancel, setPaletteOpen } = useGame.getState()
  return (
    <section className="palette" aria-label="Bygg i Zora Domain" data-open={open || !!draft}
      data-editing={!!draft && !draft.dragging} inert={draft?.dragging}>
      <div className="tray categories lake-categories">
        <i className="tip left" />
        <i className="tip right" />
        {zoraCategories.map(group => (
          <button key={group.name} aria-expanded={open && category === group} aria-controls="build-options"
            onClick={() => {
              if (drawing) cancel()
              setPaletteOpen(!open || category !== group)
              setCategory(group)
            }}>
            {images[group.icon] && <img src={images[group.icon]} draggable="false" alt="" />}
            <span>{group.name}</span>
          </button>
        ))}
        <button aria-label="Bro" aria-pressed={drawing} onClick={() => {
          setPaletteOpen(false)
          if (drawing) cancel()
          else choose('span')
        }}>
          {images.span && <img src={images.span} draggable="false" alt="" />}
          <span>Bro</span>
        </button>
      </div>
      <div className="tray options" id="build-options" role="group" aria-label={category.name} inert={!open && !draft}>
        {category.items.map(kind => {
          const { name } = zoraCatalog[kind]
          return (
            <button key={kind} aria-label={name} aria-pressed={kind === draft?.kind} data-building={kind}
              onClick={event => { if (!event.detail) pickBuilding(kind) }}>
              {images[kind] && <img src={images[kind]} draggable="false" alt="" />}
              <span>{shortLakeNames[kind] ?? name}</span>
            </button>
          )
        })}
      </div>
      {open && !draft && (
        <button className="palette-close jewel danger" aria-label="Stäng byggmenyn" aria-controls="build-options"
          onClick={() => setPaletteOpen(false)}>
          <Icon type="cancel" />
        </button>
      )}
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
  const goron = useGame(s => s.activeMap === 'goron')
  const zora = useGame(s => s.activeMap === 'zora')
  const plot = useGame(s => {
    const id = s.action.mode === 'explore' && s.action.zora
    return id ? s.world.zoraPlots?.find(p => p.id === id) : undefined
  })
  const lake = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  const bridging = useGame(s => s.action.mode === 'span')
  const span = useGame(s => {
    const id = s.action.mode === 'explore' && s.action.zora
    return id ? s.world.zoraSpans?.find(b => b.id === id) : undefined
  })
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
  const canUndo = useGame(s => (s.activeMap === 'goron' ? s.goronHistory :
    s.activeMap === 'zora' ? s.zoraHistory : s.history).length > 0)
  const failed = useGame((s) => s.saveFailed)
  const { rotate, cancel, confirm, undo, toggleSnap, remove, setBoats, prioritize } = useGame.getState()
  const world = useGame(s => s.world)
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
  const hint = waterTool ? waterHint :
    (partial && 'Bygg den gröna delen') || problem ||
    (mode === 'wall'
      ? !ready
        ? 'Dra muren fritt'
        : 'Dra en ny del eller bekräfta muren'
      : mode === 'span'
        ? ready ? 'Dra en ny del eller bekräfta bron' : 'Dra bron fritt'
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
      {(tool || lake || bridging) && (
        <div className={problem && !partial ? 'hint jewel bad' : 'hint jewel'} role="status">
          {partial ? <Icon type="check" /> : placementBlocked ? <Icon type="cancel" /> : <GameIcon name={moving || (mode !== 'build' && !lake) || !ready ? 'hand' : 'build'} />}
          {hint}
        </div>
      )}
      {(tool || lake || bridging) && !dragging && (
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
          {'rotation' in selection && <GameIcon name="hand" />}
          {selection.kind === 'road' ? <RoadWidths /> : <span>{itemName(selection)}</span>}
          {building && canEnchant(world, building) && (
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
      ) : plot ? (
        <div className="management jewel" role="group" aria-label="Hantera markerat föremål">
          <GameIcon name="hand" />
          <span>{zoraCatalog[plot.kind].name}</span>
          {plot.kind === 'crystalSpire' && <strong><GameIcon name="magic" /> Magi i byn</strong>}
          <RotateSelection />
          <button className="remove" onClick={remove}><Icon type="remove" />Riv</button>
          <button aria-label="Avmarkera" onClick={cancel}><Icon type="cancel" /></button>
        </div>
      ) : span ? (
        <div className="management jewel" role="group" aria-label="Hantera markerat föremål">
          <span>Bro</span>
          <button className="remove" onClick={remove}><Icon type="remove" />Riv</button>
          <button aria-label="Avmarkera" onClick={cancel}><Icon type="cancel" /></button>
        </div>
      ) : goron ? <MountainPalette /> : zora ? <LakePalette /> : (
        <Palette tool={tool} />
      )}
    </>
  )
}
