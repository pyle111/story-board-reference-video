import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  Camera,
  Box,
  Grid2x2,
  Expand,
  Maximize2,
  Map,
  Undo2,
  Redo2,
  Check,
  X,
  PenLine,
  Move3d,
  ArrowUpDown,
} from "lucide-react";
import { Engine, type View } from "./engine";
import { PathHandles } from "./PathHandles";
import type { SketchController } from "./sketch";
import { HeightTools, type Mode } from "./HeightTools";
import {
  appendWaypoint,
  setWaypoint,
  pointTimes,
  type Shot,
  type Actor,
  type V,
} from "./model";

export function Stage(p: {
  shot: Shot;
  selected: Actor;
  select: (id: string, point?: number) => void;
  change: (a: Actor, merge?: boolean) => void;
  point?: number;
  seek?: (t: number) => void;
  time: number;
  engine: MutableRefObject<Engine | null>;
  sketch?: SketchController;
  extend?: () => void;
  builder?: boolean;
  playing?: boolean;
  stop: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    preview = useRef<HTMLCanvasElement>(null),
    current = useRef(p);
  current.current = p;
  const [view, setView] = useState<View>("3d"),
    [grid, setGrid] = useState(true),
    [err, setErr] = useState(false);
  const [heightMode, setHeightMode] = useState(false);
  const [mode, setMode] = useState<Mode>("middle");
  const [showY, setShowY] = useState(false);
  const preserveView = useRef(false);
  const sketch = p.sketch,
    draft = sketch?.draft,
    drawing = !!draft;
  const route = draft?.actor ?? p.selected;
  const points = route.path;
  const point = draft?.point ?? p.point ?? 0;
  const isCamera = p.selected.id === p.shot.camera.id;
  const canLift =
    isCamera &&
    !p.builder &&
    !drawing &&
    !p.shot.follow &&
    p.selected.path.length > 1;
  const lifting = canLift && heightMode && view === "3d";

  useEffect(() => {
    if (!canLift) setHeightMode(false);
  }, [canLift, p.shot.id]);
  useEffect(() => {
    setShowY(false);
    if (drawing) setView("top");
  }, [drawing, p.selected.id, view]);
  function choosePoint(i: number, actor = route) {
    if (draft) sketch!.select(i);
    else p.select(actor.id, i);
    p.seek?.(pointTimes(actor.path, actor.midHeight)[i] * p.shot.duration);
    if (canLift && view === "3d") {
      preserveView.current = !lifting;
      setMode("point");
      setHeightMode(true);
    } else setShowY(true);
  }
  function editPoint(actor: Actor, i: number, merge: boolean) {
    if (draft) sketch!.change(actor, i, merge);
    else p.change(actor, merge);
    choosePoint(i, actor);
  }
  const sliderDrag = useRef(false);
  const canEdit =
    !p.builder &&
    !route.hidden &&
    view !== "film" &&
    (drawing
      ? points.length > 0
      : points.length > 1 && !(isCamera && p.shot.follow));
  useEffect(() => {
    let engine: Engine;
    try {
      engine = new Engine(host.current!, preview.current!, p.builder);
    } catch (e) {
      console.error(e);
      setErr(true);
      return;
    }
    p.engine.current = engine;
    const el = engine.canvas;
    let drag:
      | {
          start: V;
          object: Actor;
          started: boolean;
        }
      | undefined;
    let pen = false;
    function down(e: PointerEvent) {
      const q = current.current;
      if (e.button !== 0 || engine.view === "film" || engine.lifting) return;
      const sketch = q.sketch,
        draft = sketch?.latest.current;
      if (draft && sketch) {
        e.stopImmediatePropagation();
        el.setPointerCapture(e.pointerId);
        pen = true;
        const v = engine.ground(e);
        if (v) {
          const y = draft.actor.path.at(-1)?.[1] ?? q.selected.path[0][1];
          const actor = appendWaypoint(draft.actor, [v[0], y, v[2]]);
          sketch.change(actor, actor.path.length - 1);
          setShowY(false);
        } else pen = false;
        return;
      }
      const hit = engine.hit(e);
      if (!hit) return;
      const item = [...q.shot.actors, q.shot.camera].find(
        (a) => a.id === hit.id,
      );
      const start = engine.ground(e);
      if (!item || !start) return;
      e.stopImmediatePropagation();
      el.setPointerCapture(e.pointerId);
      q.stop();
      q.select(item.id);
      drag = {
        start,
        object: item,
        started: false,
      };
    }
    function move(e: PointerEvent) {
      if (!pen && !drag) return;
      const v = engine.ground(e);
      if (!v) return;
      if (pen) {
        const sketch = current.current.sketch,
          actor = sketch?.latest.current?.actor;
        if (!actor || !sketch) return;
        const last = actor.path.at(-1);
        if (
          last &&
          Math.hypot(last[0] - v[0], last[2] - v[2]) > 0.65 &&
          actor.path.length < 500
        )
          sketch.change(
            appendWaypoint(actor, [v[0], last[1], v[2]]),
            actor.path.length,
            true,
          );
      } else if (drag) {
        const { object, start, started } = drag;
        const path = object.path.map(([x, y, z]): V => [
          x + v[0] - start[0],
          y,
          z + v[2] - start[2],
        ]);
        current.current.change({ ...object, path }, started);
        drag.started = true;
      }
    }
    function up() {
      drag = undefined;
      pen = false;
    }
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", up);
    const redraw = () => {
      if (engine.shot)
        engine.render(current.current.time / engine.shot.duration);
    };
    engine.onMove = redraw;
    const resize = new ResizeObserver(() => {
      engine.fit();
      redraw();
    });
    engine.fit();
    resize.observe(host.current!);
    return () => {
      resize.disconnect();
      engine.dispose();
      p.engine.current = null;
    };
  }, []);
  useEffect(() => {
    const eng = p.engine.current;
    if (!eng) return;
    if (eng.view !== view) {
      eng.view = view;
      if (view !== "film") eng.reset();
    }
    eng.gridOn = grid;
    eng.controls.enabled = view !== "film" && !drawing;
  }, [view, grid, drawing]);
  useEffect(() => {
    if (draft?.extend && view === "top")
      p.engine.current?.frameGround(p.selected);
  }, [draft?.extend, view, p.selected]);
  useEffect(() => {
    if (lifting && !preserveView.current)
      p.engine.current?.framePath(current.current.selected);
    preserveView.current = false;
  }, [lifting, p.shot.id]);
  useEffect(() => {
    const eng = p.engine.current;
    if (!eng) return;
    let s = p.shot;
    if (drawing && points.length) {
      const a = route;
      s =
        a.id === s.camera.id
          ? { ...s, camera: a, follow: undefined }
          : { ...s, actors: s.actors.map((o) => (o.id === a.id ? a : o)) };
    }
    eng.lifting = lifting;
    eng.sync(s, p.selected.id);
    eng.render(p.time / s.duration);
  }, [p.shot, p.selected, p.time, points, drawing, view, grid, lifting, route]);
  return (
    <section className={"stage " + (drawing ? "draw" : "")}>
      <div className="canvas" ref={host} />
      {err && (
        <div className="error">
          Không thể khởi tạo cảnh 3D. Vui lòng tải lại trang.
        </div>
      )}
      <div className="floating viewbar">
        {(
          [
            ["3d", Box, "Phối cảnh"],
            ["top", Map, "Mặt bằng"],
            ...(p.builder ? [] : [["film", Camera, "Máy quay"]]),
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={String(id)}
            disabled={drawing}
            className={view === id ? "active" : ""}
            onClick={() => {
              setHeightMode(false);
              setView(id as View);
            }}
          >
            <Icon />
            {String(label)}
          </button>
        ))}
        {canLift && view !== "film" && (
          <button
            className={lifting ? "active" : ""}
            aria-pressed={lifting}
            title="Chỉnh độ cao giữa đường, cả đường hoặc từng điểm"
            onClick={() => {
              p.stop();
              setView("3d");
              setMode("middle");
              setHeightMode(!lifting);
            }}
          >
            <ArrowUpDown />
            Độ cao
          </button>
        )}
      </div>
      {lifting && p.engine.current && (
        <HeightTools
          engine={p.engine.current}
          mode={mode}
          setMode={setMode}
          shot={p.shot}
          time={p.time}
          point={point}
          select={(i, progress) => {
            p.select(p.selected.id, i);
            p.seek?.(progress * p.shot.duration);
          }}
          edit={p.change}
          close={() => setHeightMode(false)}
        />
      )}
      {canEdit && p.engine.current && (
        <PathHandles
          key={route.id}
          actor={route}
          point={point}
          engine={p.engine.current}
          top={view === "top"}
          select={choosePoint}
          edit={editPoint}
          extend={drawing ? undefined : p.extend}
        />
      )}
      {canEdit && !lifting && showY && points[point] && (
        <div className="point-y floating">
          <label htmlFor="point-altitude">Y · Điểm {point + 1}</label>
          <input
            id="point-altitude"
            type="range"
            min="0"
            max={Math.max(10, points[point][1])}
            step="0.1"
            value={points[point][1]}
            onPointerDown={() => {
              sliderDrag.current = false;
            }}
            onPointerUp={() => {
              sliderDrag.current = false;
            }}
            onKeyDown={() => {
              sliderDrag.current = false;
            }}
            onChange={(e) => {
              const [x, , z] = points[point];
              editPoint(
                setWaypoint(route, point, [x, e.target.valueAsNumber, z]),
                point,
                sliderDrag.current,
              );
              sliderDrag.current = true;
            }}
          />
          <b>{points[point][1].toFixed(2)} m</b>
          <button title="Đóng chỉnh Y" onClick={() => setShowY(false)}>
            <X />
          </button>
        </div>
      )}
      {view !== "film" && (
        <div className="floating tools">
          <button
            className={grid ? "active" : ""}
            title="Lưới"
            onClick={() => setGrid(!grid)}
          >
            <Grid2x2 />
          </button>
          <button
            title="Đặt lại góc nhìn"
            onClick={() =>
              lifting
                ? p.engine.current?.framePath(p.selected)
                : p.engine.current?.reset()
            }
          >
            <Expand />
          </button>
        </div>
      )}
      {!p.builder && (
        <button
          className="monitor"
          onClick={() => setView("film")}
          hidden={view === "film" || drawing}
          title="Mở khung máy quay"
        >
          <canvas ref={preview} width={384} height={216} />
          <span>
            <Camera /> Camera 01 <Maximize2 />
          </span>
        </button>
      )}
      {!drawing && !lifting && view !== "film" && (
        <div className="hint">
          <Move3d />{" "}
          {canEdit
            ? "Bấm đường để thêm điểm · Kéo điểm để chỉnh"
            : "Kéo để di chuyển · Cuộn để thu phóng"}
        </div>
      )}
      {draft && sketch && (
        <div className="floating drawbar">
          <PenLine /> {draft.extend ? "Vẽ tiếp" : "Chấm hoặc kéo"} ·{" "}
          {points.length} điểm
          <button
            disabled={!draft.past.length}
            title="Hoàn tác nét vẽ (Ctrl+Z)"
            onClick={() => sketch.history(true)}
          >
            <Undo2 />
          </button>
          <button
            disabled={!draft.future.length}
            title="Làm lại nét vẽ (Ctrl+Shift+Z)"
            onClick={() => sketch.history(false)}
          >
            <Redo2 />
          </button>
          <button title="Hủy" onClick={sketch.cancel}>
            <X />
          </button>
          <button
            disabled={points.length < 2 || !draft.past.length}
            className="primary"
            onClick={() => {
              p.change(route);
              const i = draft.extend ? points.length - 1 : 0;
              p.select(p.selected.id, i);
              p.seek?.(draft.extend ? p.shot.duration : 0);
              setView("3d");
              if (isCamera) {
                setMode(draft.extend ? "point" : "middle");
                setHeightMode(true);
              }
            }}
          >
            <Check /> Áp dụng
          </button>
        </div>
      )}
    </section>
  );
}
