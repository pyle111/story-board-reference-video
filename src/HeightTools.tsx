import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpDown, Minus, Plus, Check, MoveVertical } from "lucide-react";
import type { Engine } from "./engine";
import { moveHeight, type V, vec } from "./model";

type Props = {
  engine: Engine;
  path: V[];
  point: number;
  select: (i: number) => void;
  edit: (path: V[], index: number, merge: boolean) => void;
  close: () => void;
};

// Screen-space controls stay easy to grab even when a node is behind the camera mesh.
export function HeightTools({
  engine,
  path,
  point,
  select,
  edit,
  close,
}: Props) {
  const anchors = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const drag = useRef<{
    pointer: number;
    index: number;
    original: V[];
    startY: number;
    scale: number;
    moved: boolean;
  } | null>(null);
  const y = path[point][1];
  useLayoutEffect(() => {
    const refresh = () => {
      const layer = anchors.current;
      if (!layer) return;
      const { clientWidth: w, clientHeight: h } = layer;
      engine.editor.updateMatrixWorld();
      path.forEach((v, i) => {
        const node = layer.children[i] as HTMLElement;
        const p = vec(v).project(engine.editor);
        const base = vec([v[0], 0, v[2]]).project(engine.editor);
        const x = ((p.x + 1) * w) / 2,
          top = ((1 - p.y) * h) / 2;
        node.style.visibility = p.z < -1 || p.z > 1 ? "hidden" : "visible";
        node.style.transform = "translate(" + x + "px," + top + "px)";
        node.classList.toggle("right", x > w - 95);
        const dx = ((base.x - p.x) * w) / 2,
          dy = ((p.y - base.y) * h) / 2;
        const stem = node.firstElementChild as HTMLElement;
        stem.style.height = Math.hypot(dx, dy) + "px";
        stem.style.transform = "rotate(" + Math.atan2(-dx, dy) + "rad)";
      });
    };
    refresh();
    const resize = new ResizeObserver(refresh);
    resize.observe(anchors.current!);
    engine.controls.addEventListener("change", refresh);
    return () => {
      resize.disconnect();
      engine.controls.removeEventListener("change", refresh);
    };
  }, [engine, path]);
  const shift = (i: number, amount: number) =>
    edit(moveHeight(path, i, path[i][1] + amount, all), i, false);
  return (
    <>
      <div className="elevation" ref={anchors}>
        {path.map((v, i) => (
          <div key={i} className={"anchor " + (i === point ? "current" : "")}>
            <span className="stem" />
            <button
              type="button"
              className="lift"
              title={"Kéo lên hoặc xuống để chỉnh điểm " + (i + 1)}
              aria-label={"Độ cao điểm " + (i + 1)}
              aria-pressed={i === point}
              onPointerDown={(e) => {
                if (e.button !== 0 || drag.current) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const below = vec(v),
                  above = vec(v);
                above.y += 0.01;
                const pixels =
                  (above.project(engine.editor).y -
                    below.project(engine.editor).y) *
                  engine.host.clientHeight *
                  50;
                drag.current = {
                  pointer: e.pointerId,
                  index: i,
                  original: path,
                  startY: e.clientY,
                  scale: Math.max(12, pixels),
                  moved: false,
                };
                select(i);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || d.pointer !== e.pointerId) return;
                const diff = d.startY - e.clientY;
                if (!d.moved && Math.abs(diff) < 2) return;
                const value =
                  Math.round((d.original[d.index][1] + diff / d.scale) * 100) /
                  100;
                edit(
                  moveHeight(d.original, d.index, value, all),
                  d.index,
                  d.moved,
                );
                d.moved = true;
              }}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  e.preventDefault();
                  shift(i, e.key === "ArrowUp" ? 0.1 : -0.1);
                }
              }}
              onClick={(e) => {
                if (!e.detail) select(i);
              }}
            >
              <MoveVertical />
            </button>
            {i === point && <output>{v[1].toFixed(2)} m</output>}
          </div>
        ))}
      </div>
      <div className="height-panel">
        <div>
          <ArrowUpDown /> Độ cao{" "}
          <span>
            Điểm {point + 1}/{path.length}
          </span>
        </div>
        <div>
          <button title="Hạ 0,1 m" onClick={() => shift(point, -0.1)}>
            <Minus />
          </button>
          <b>{y.toFixed(2)} m</b>
          <button title="Nâng 0,1 m" onClick={() => shift(point, 0.1)}>
            <Plus />
          </button>
          <button className="primary" onClick={close}>
            <Check />
            Xong
          </button>
        </div>
        <label className="together">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />{" "}
          Nâng hạ cả đường
        </label>
      </div>
    </>
  );
}
