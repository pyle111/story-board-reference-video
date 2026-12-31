import { useLayoutEffect, useMemo, useRef } from "react";
import { Plus } from "lucide-react";
import type { Engine } from "./engine";
import {
  insertWaypoint,
  nearestParameter,
  pathCurve,
  setWaypoint,
  vec,
  type Actor,
  type V,
} from "./model";

type Props = {
  engine: Engine;
  actor: Actor;
  point: number;
  top: boolean;
  select: (i: number) => void;
  edit: (actor: Actor, i: number, merge: boolean) => void;
  extend?: () => void;
};

// The same projected samples drive both the visible curve and its hit target.
export function PathHandles({
  engine,
  actor,
  point,
  top,
  select,
  edit,
  extend,
}: Props) {
  const { path, midHeight } = actor;
  const hasExtension = !!extend;
  const layer = useRef<HTMLDivElement>(null);
  const projected = useRef<([number, number] | null)[]>([]);
  const drag = useRef<{
    id: number;
    actor: Actor;
    i: number;
    ground: V | null;
    scale: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const samples = useMemo(() => {
    const steps = path.length - 1;
    if (!steps) return path.map(vec);
    return pathCurve(path, midHeight).getPoints(
      steps * Math.max(12, Math.ceil(120 / steps)),
    );
  }, [path, midHeight]);
  useLayoutEffect(() => {
    const el = layer.current!;
    const refresh = () => {
      engine.editor.updateMatrixWorld();
      const { clientWidth: w, clientHeight: h } = el;
      const positions = (projected.current = samples.map(
        (v): [number, number] | null => {
          const p = v.clone();
          if (top) p.y = 0;
          p.project(engine.editor);
          return p.z < -1 || p.z > 1
            ? null
            : [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2];
        },
      ));
      const d = positions
        .map((p, i) =>
          p
            ? (positions[i - 1] ? "L" : "M") +
              p[0].toFixed(1) +
              "," +
              p[1].toFixed(1)
            : "",
        )
        .join("");
      el.querySelectorAll("path[data-route]").forEach((node) =>
        node.setAttribute("d", d),
      );
      const last = positions.at(-1);
      el.querySelectorAll<HTMLElement>(".waypoint, .extend-path").forEach(
        (node, i) => {
          const isEnd = i === path.length;
          const p = isEnd
            ? last
            : positions[
                Math.round(
                  (i * (positions.length - 1)) / Math.max(1, path.length - 1),
                )
              ];
          node.style.visibility = p ? "visible" : "hidden";
          if (!p) return;
          const dir = positions.at(-2);
          const dx = dir ? p[0] - dir[0] : 1,
            dy = dir ? p[1] - dir[1] : 0;
          const length = Math.hypot(dx, dy) || 1;
          const x = isEnd
            ? Math.min(w - 18, Math.max(18, p[0] + (dx / length) * 34))
            : p[0];
          const y = isEnd
            ? Math.min(h - 18, Math.max(18, p[1] + (dy / length) * 34))
            : p[1];
          node.style.left = x + "px";
          node.style.top = y + "px";
        },
      );
    };
    refresh();
    const resize = new ResizeObserver(refresh);
    resize.observe(el);
    engine.controls.addEventListener("change", refresh);
    return () => {
      resize.disconnect();
      engine.controls.removeEventListener("change", refresh);
    };
  }, [engine, samples, path, top, hasExtension]);
  return (
    <div
      ref={layer}
      className={
        "route-handles" +
        (top ? " top" : "") +
        (path.length > 15 ? " dense" : "")
      }
    >
      <svg className="camera-guide">
        <path
          data-route=""
          className="flight"
          stroke="#1b60df"
          strokeWidth="3"
        />
        <path
          data-route=""
          className="insert-path"
          stroke="transparent"
          strokeWidth="14"
          onClick={(e) => {
            const b = layer.current!.getBoundingClientRect();
            const t = nearestParameter(
              projected.current,
              e.clientX - b.left,
              e.clientY - b.top,
            );
            if (t <= 0 || t >= 1) return;
            const k = t * (path.length - 1);
            if (Math.abs(k - Math.round(k)) < 0.0001)
              return select(Math.round(k));
            const next = insertWaypoint(actor, t);
            edit(next.actor, next.index, false);
          }}
        >
          <title>Bấm vào đường để thêm điểm</title>
        </path>
      </svg>
      {path.map((p, i) => (
        <button
          key={i}
          className="waypoint"
          aria-label={"Điểm " + (i + 1)}
          aria-pressed={point === i}
          title={
            "Điểm " +
            (i + 1) +
            " · " +
            p[1].toFixed(2) +
            " m · " +
            (top ? "Kéo trên mặt bằng" : "Kéo lên xuống để chỉnh Y")
          }
          onPointerDown={(e) => {
            if (e.button !== 0 || drag.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const below = vec(p),
              above = below.clone();
            above.y += 0.01;
            const scale =
              (above.project(engine.editor).y -
                below.project(engine.editor).y) *
              engine.host.clientHeight *
              50;
            drag.current = {
              actor,
              i,
              id: e.pointerId,
              ground: engine.ground(e.nativeEvent),
              scale: Math.max(scale, 12),
              x: e.clientX,
              y: e.clientY,
              moved: false,
            };
            select(i);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const dy = d.y - e.clientY;
            if (
              !d.moved &&
              (top ? Math.hypot(e.clientX - d.x, dy) : Math.abs(dy)) < 3
            )
              return;
            const [x, y, z] = d.actor.path[d.i];
            let value: V;
            if (top) {
              const v = engine.ground(e.nativeEvent);
              if (!d.ground || !v) return;
              value = [x + v[0] - d.ground[0], y, z + v[2] - d.ground[2]];
            } else
              value = [
                x,
                Math.max(
                  0,
                  Math.min(100, Math.round((y + dy / d.scale) * 100) / 100),
                ),
                z,
              ];
            edit(setWaypoint(d.actor, d.i, value), d.i, d.moved);
            d.moved = true;
          }}
          onClick={(e) => {
            if (!e.detail) select(i);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
      ))}
      {extend && (
        <button
          aria-label="Vẽ tiếp"
          title="Vẽ tiếp từ điểm cuối"
          className="extend-path"
          onClick={extend}
        >
          <Plus />
        </button>
      )}
    </div>
  );
}
