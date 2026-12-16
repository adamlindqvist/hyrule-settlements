import { memo, useState } from 'react'
import { pickBuilding } from '../input'
import { strokes, useGame } from '../store'
import { alreadyBuilt, categories, roadWidths, nameOf, hasBridge, itemName, boatCount, berths, type Tool } from './planning'
import { useThumbnails } from './thumbnails'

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
    <svg viewBox="0 0 30 30" aria-hidden="true">
      <path d={paths[type]} />
    </svg>
  )
}

const shortNames: Partial<Record<Tool, string>> = { market: 'Torg', linkHouse: 'Link', zeldaHouse: 'Zelda' }

const Palette = memo(function Palette({ tool }: { tool?: Tool }) {
  const [category, setCategory] = useState(categories[0])
  const open = useGame((s) => s.paletteOpen)
  const setOpen = useGame((s) => s.setPaletteOpen)
  const dragging = useGame((s) => s.action.mode === 'build' && s.action.dragging)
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
        {category.items.map((kind) => (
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
        ))}
      </div>
    </section>
  )
})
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
  const selection = useGame((s) => s.selection)
  const mode = useGame((s) => s.action.mode)
  const tool = useGame((s) =>
    s.action.mode === 'build' ? s.action.kind
      : s.action.mode === 'road' || s.action.mode === 'wall' ? s.action.mode : undefined,
  )
  const problem = useGame((s) => (s.action.mode !== 'explore' ? s.action.problem : ''))
  const ready = useGame((s) =>
    s.action.mode === 'build' ? !!s.action.preview : 'points' in s.action && strokes(s.action).length > 0,
  )
  const canUndoStroke = useGame(({ action }) =>
    'points' in action && (action.completed.length > 0 || action.points.length > 0),
  )
  const crossing = useGame(({ action }) =>
    action.mode === 'road' && strokes(action).some(points => hasBridge(points, action.width)),
  )
  const snap = useGame((s) => s.snap)
  const dragging = useGame((s) => s.action.mode === 'build' && s.action.dragging)
  const moving = useGame((s) => s.action.mode === 'build' && !!s.action.moving)
  const canUndo = useGame((s) => s.history.length > 0)
  const failed = useGame((s) => s.saveFailed)
  const { rotate, cancel, confirm, undo, toggleSnap, remove, setBoats } = useGame.getState()
  const hint =
    problem ||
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
          ? 'Dra ut på marken'
          : dragging
            ? moving ? 'Släpp för att flytta' : 'Släpp för att bygga'
            : 'Dra byggnaden eller tryck på ✓')
  return (
    <>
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
      <button
        className="magnet jewel"
        aria-pressed={snap}
        onClick={toggleSnap}
        title="Slå på eller av automatisk inpassning"
      >
        <Icon type="snap" />
        Fäst {snap ? 'på' : 'av'}
      </button>
      {tool && (
        <div className={problem ? 'hint jewel bad' : 'hint jewel'} role="status">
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
              disabled={!ready || !!problem}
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
          {selection.kind === 'road' ? <RoadWidths /> : <span>{itemName(selection)}</span>}
          {'rotation' in selection && <RotateSelection key={selection.id} />}
          {'rotation' in selection && selection.kind === 'harbor' && (
            <span className="boats" role="group" aria-label="Fiskebåtar">
              <button
                aria-label="Färre båtar"
                disabled={boatCount(selection) <= 1}
                onClick={() => setBoats(boatCount(selection) - 1)}
              >
                −
              </button>
              <b aria-live="polite">{boatCount(selection)}</b>
              <button
                aria-label="Fler båtar"
                disabled={boatCount(selection) >= berths(selection)}
                onClick={() => setBoats(boatCount(selection) + 1)}
              >
                +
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
      ) : (
        <Palette tool={tool} />
      )}
    </>
  )
}
