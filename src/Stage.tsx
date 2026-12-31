import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  Camera,
  Box,
  Grid2x2,
  Expand,
  Maximize2,
  Map,
  Undo2,
  Check,
  X,
  PenLine,
  Move3d,
} from "lucide-react";
import { Engine, type View } from "./engine";
import { type Shot, type Actor, type V } from "./model";

export function Stage(p: {
  shot: Shot;
  selected: Actor;
  select: (id: string, point?: number) => void;
  change: (a: Actor, merge?: boolean) => void;
  time: number;
  engine: MutableRefObject<Engine | null>;
  drawing: boolean;
  setDrawing: (x: boolean) => void;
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
  const [points, setPoints] = useState<V[]>([]);
  const draft = useRef<V[]>([]);
  function update(v: V[]) {
    draft.current = v;
    setPoints(v);
  }
  useEffect(() => {
    if (p.drawing) {
      update([]);
      setView("top");
    }
  }, [p.drawing]);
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
    const el = engine.renderer.domElement;
    let drag:
      | {
          id: string;
          point?: number;
          start: V;
          object: Actor;
          started: boolean;
        }
      | undefined;
    let pen = false;
    function down(e: PointerEvent) {
      const q = current.current;
      if (e.button !== 0 || engine.view === "film") return;
      if (q.drawing) {
        e.stopImmediatePropagation();
        el.setPointerCapture(e.pointerId);
        pen = true;
        const v = engine.ground(e);
        if (v) update([...draft.current, [v[0], q.selected.path[0][1], v[2]]]);
        return;
      }
      const hit = engine.hit(e);
      if (!hit) return;
      const item = hit.id
        ? [...q.shot.actors, q.shot.camera].find((a) => a.id === hit.id)
        : q.selected;
      const start = engine.ground(e);
      if (!item || !start) return;
      e.stopImmediatePropagation();
      el.setPointerCapture(e.pointerId);
      q.stop();
      q.select(item.id, hit.point);
      drag = {
        id: item.id,
        point: hit.point,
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
        const last = draft.current.at(-1);
        if (
          last &&
          Math.hypot(last[0] - v[0], last[2] - v[2]) > 0.65 &&
          draft.current.length < 80
        )
          update([...draft.current, [v[0], last[1], v[2]]]);
      } else if (drag) {
        const { object, point, start, started } = drag;
        const path = object.path.map(([x, y, z], i): V =>
          point == null || point === i
            ? [x + v[0] - start[0], y, z + v[2] - start[2]]
            : [x, y, z],
        );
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
    eng.controls.enabled = view !== "film" && !p.drawing;
  }, [view, grid, p.drawing]);
  useEffect(() => {
    const eng = p.engine.current;
    if (!eng) return;
    let s = p.shot;
    if (p.drawing && points.length) {
      const a = { ...p.selected, path: points };
      s =
        a.id === s.camera.id
          ? { ...s, camera: a }
          : { ...s, actors: s.actors.map((o) => (o.id === a.id ? a : o)) };
    }
    eng.sync(s, p.selected.id);
    eng.render(p.time / s.duration);
  }, [p.shot, p.selected, p.time, points, p.drawing, view, grid]);
  return (
    <section className={"stage " + (p.drawing ? "draw" : "")}>
      <div className="canvas" ref={host} />
      {err && (
        <div className="error">
          Không thể mở WebGL 2. Hãy bật tăng tốc đồ họa trên trình duyệt.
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
            disabled={p.drawing}
            className={view === id ? "active" : ""}
            onClick={() => setView(id as View)}
          >
            <Icon />
            {String(label)}
          </button>
        ))}
      </div>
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
            onClick={() => p.engine.current?.reset()}
          >
            <Expand />
          </button>
        </div>
      )}
      {!p.builder && (
        <button
          className="monitor"
          onClick={() => setView("film")}
          hidden={view === "film" || p.drawing}
          title="Mở khung máy quay"
        >
          <canvas ref={preview} width={384} height={216} />
          <span>
            <Camera /> Camera 01 <Maximize2 />
          </span>
        </button>
      )}
      {!p.drawing && view !== "film" && (
        <div className="hint">
          <Move3d /> Kéo để di chuyển · Cuộn để thu phóng
        </div>
      )}
      {p.drawing && (
        <div className="floating drawbar">
          <PenLine /> Chấm điểm hoặc kéo để vẽ ({points.length}){" "}
          <button
            title="Bỏ điểm cuối"
            onClick={() => update(points.slice(0, -1))}
          >
            <Undo2 />
          </button>
          <button title="Hủy" onClick={() => p.setDrawing(false)}>
            <X />
          </button>
          <button
            disabled={points.length < 2}
            className="primary"
            onClick={() => {
              p.change({ ...p.selected, path: points });
              p.setDrawing(false);
              setView("3d");
            }}
          >
            <Check /> Áp dụng
          </button>
        </div>
      )}
    </section>
  );
}
