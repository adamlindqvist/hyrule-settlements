import { memo } from 'react'
import { pickBuilding } from '../input'
import { useGame } from '../store'
import { tools, roadWidths, nameOf, hasBridge, itemName, boatCount, berths, type Tool } from './planning'
import { useThumbnails } from './thumbnails'

const paths = {
  check: 'M5 15l7 7L26 7',
  cancel: 'M7 7l16 16M23 7 7 23',
  rotate: 'M5 12A11 11 0 1 1 7 22 M4 4v9h9',
  undo: 'M3 12l8-8M3 12l8 8M4 12h13q10 0 10 12',
  snap: 'M5 6v11a10 10 0 0 0 20 0V6h-6v11a4 4 0 0 1-8 0V6z M5 11h6m8 0h6',
  move: 'M15 2v26M2 15h26M10 7l5-5 5 5m3 3 5 5-5 5M7 10l-5 5 5 5m3 3 5 5 5-5',
  remove: 'M4 8h22M11 7V4h8v3M7 9l2 18h12l2-18M13 13v9m4-9v9',
}
function Icon({ type, mirror = false }: { type: keyof typeof paths; mirror?: boolean }) {
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true" style={{ transform: mirror ? 'scaleX(-1)' : undefined }}>
      <path d={paths[type]} />
    </svg>
  )
}

const Palette = memo(function Palette({ tool }: { tool?: Tool }) {
  const choose = useGame((s) => s.choose)
  const cancel = useGame((s) => s.cancel)
  const images = useThumbnails((s) => s.images)
  return (
    <section className="palette" aria-label="Byggmeny">
      <i className="tip left" />
      <i className="tip right" />
      {tools.map((kind) => (
        <button
          key={kind}
          aria-pressed={kind === tool}
          data-building={kind === 'road' || kind === 'wall' ? undefined : kind}
          onClick={(event) => {
            if (kind === 'road' || kind === 'wall') return kind === tool ? cancel() : choose(kind)
            // Pointer gestures are captured by the canvas. Keep keyboard and
            // assistive activation available without replaying a drop as a click.
            if (event.detail === 0) pickBuilding(kind)
          }}
        >
          {images[kind] && <img src={images[kind]} draggable="false" alt="" />}
          <span>{nameOf(kind)}</span>
        </button>
      ))}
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

export function Toolbar() {
  const selection = useGame((s) => s.selection)
  const mode = useGame((s) => s.action.mode)
  const tool = useGame((s) =>
    s.action.mode === 'build' ? s.action.kind
      : s.action.mode === 'road' || s.action.mode === 'wall' ? s.action.mode : undefined,
  )
  const problem = useGame((s) => (s.action.mode !== 'explore' ? s.action.problem : ''))
  const ready = useGame((s) =>
    s.action.mode === 'build' ? !!s.action.preview : 'points' in s.action && s.action.points.length > 1,
  )
  const points = useGame((s) => ('points' in s.action ? s.action.points.length : 0))
  const crossing = useGame((s) => s.action.mode === 'road' && hasBridge(s.action.points, s.action.width))
  const snap = useGame((s) => s.snap)
  const snapped = useGame((s) => s.action.mode === 'build' && s.action.snapped)
  const canUndo = useGame((s) => s.history.length > 0)
  const failed = useGame((s) => s.saveFailed)
  const { move, rotate, cancel, confirm, undo, toggleSnap, remove, setBoats } = useGame.getState()
  const hint =
    problem ||
    (mode === 'wall'
      ? !ready
        ? 'Håll ner och dra för att måla en mur'
        : 'Dra för att fortsätta eller bekräfta muren'
      : mode === 'road'
        ? !ready
          ? 'Håll ner och dra för att måla en väg'
          : crossing
            ? 'Dra för att fortsätta eller bekräfta bron'
            : 'Dra för att fortsätta eller bekräfta vägen'
        : !ready
          ? 'Dra ut på marken'
          : tool === 'gate'
            ? snapped
              ? 'Porten är inpassad'
              : 'Dra porten till en mur eller väg'
            : tool === 'harbor'
              ? snapped
                ? 'Hamnen är inpassad mot stranden'
                : 'Dra hamnen till en strand'
              : tool === 'tower'
              ? snapped
                ? 'Vakttornet är inpassat'
                : 'Dra tornet till en mur eller ett fritt läge'
              : snapped
                ? 'Inpassad · Dra för att flytta byggnaden'
                : 'Dra för att flytta byggnaden')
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
      {tool && (
        <>
          <div className="hint jewel">
            <button
              className="magnet"
              aria-pressed={snap}
              onClick={toggleSnap}
              title="Slå på eller av automatisk inpassning"
            >
              <Icon type="snap" />
              Fäst {snap ? 'på' : 'av'}
            </button>
            <span role="status" className={problem ? 'bad' : ''}>
              {hint}
            </span>
          </div>
          <div className="edit left">
            {mode === 'build' ? (
              <>
                <button
                  className="jewel"
                  aria-label="Rotera åt vänster"
                  title="Rotera åt vänster"
                  onClick={() => rotate(Math.PI / 8)}
                >
                  <Icon type="rotate" />
                </button>
                <button
                  className="jewel"
                  aria-label="Rotera åt höger"
                  title="Rotera åt höger (R)"
                  onClick={() => rotate(-Math.PI / 8)}
                >
                  <Icon type="rotate" mirror />
                </button>
              </>
            ) : (
              <button
                className="jewel"
                disabled={!points}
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
        <div className="management jewel">
          {selection.kind === 'road' ? <RoadWidths /> : <span>{itemName(selection)}</span>}
          {'rotation' in selection && (
            <>
              <button onClick={move}>
                <Icon type="move" />
                Flytta
              </button>
              <button
                onClick={() => {
                  move()
                  rotate(Math.PI / 8)
                }}
              >
                <Icon type="rotate" />
                Rotera
              </button>
            </>
          )}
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
              {'rotation' in selection ? 'Riv' : 'Ta bort'}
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
