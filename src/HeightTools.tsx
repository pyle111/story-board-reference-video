import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  MoveVertical,
  ChevronLeft,
  ChevronRight,
  Wand2,
} from "lucide-react";
import type { Engine } from "./engine";
import {
  aim,
  arch,
  cameraAt,
  guideIndices,
  middleOf,
  moveHeight,
  pathCurve,
  pointTimes,
  setWaypoint,
  type Actor,
  type Shot,
  type V,
  vec,
} from "./model";

type Props = {
  engine: Engine;
  shot: Shot;
  time: number;
  point: number;
  active: boolean;
  top: boolean;
  select: (i: number, progress: number) => void;
  edit: (camera: Actor, merge: boolean) => void;
  close: () => void;
};

type Mode = "middle" | "all" | "point";
const titles = {
  middle: "Độ cao giữa đường",
  all: "Độ cao đầu đường",
  point: "Độ cao từng điểm",
};

function handle(camera: Actor, mode: Mode, point: number) {
  if (mode === "middle") return middleOf(camera);
  const index = mode === "all" ? 0 : point;
  return {
    value: camera.path[index],
    time: pointTimes(camera.path, camera.midHeight)[index],
    index,
  };
}

// Screen-space guides are separate from the render used for capture and export.
export function HeightTools({
  engine,
  shot,
  time,
  point,
  active,
  top,
  select,
  edit,
  close,
}: Props) {
  const camera = shot.camera;
  const { path, midHeight } = camera;
  const [mode, setMode] = useState<Mode>("middle");
  const control = useMemo(
    () => handle(camera, mode, point),
    [camera, mode, point],
  );
  const y = control.value[1];
  const layer = useRef<SVGSVGElement>(null);
  const lift = useRef<HTMLButtonElement>(null);
  const slider = useRef(false);
  const [limit, setLimit] = useState<number>();
  const sliderMax = limit ?? (y <= 6 ? 6 : Math.ceil(y / 5) * 5);
  const refreshSight = useRef<() => void>(() => {});
  const clock = useRef(time);
  clock.current = time;
  const drag = useRef<{
    id: number;
    camera: Actor;
    y: number;
    start: number;
    scale: number;
    moved: boolean;
  } | null>(null);
  const samples = useMemo(() => {
    const curve = pathCurve(path, midHeight);
    const steps = path.length - 1;
    return curve.getPoints(steps * Math.max(12, Math.ceil(120 / steps)));
  }, [path, midHeight]);

  useLayoutEffect(() => {
    const svg = layer.current!;
    function refresh() {
      engine.editor.updateMatrixWorld();
      const { clientWidth: w, clientHeight: h } = svg;
      function project(v: (typeof samples)[number]) {
        const p = v.clone().project(engine.editor);
        if (p.z < -1 || p.z > 1) return null;
        return [
          (((p.x + 1) * w) / 2).toFixed(1),
          (((1 - p.y) * h) / 2).toFixed(1),
        ].join(",");
      }
      function trace(points: (string | null)[]) {
        return points
          .map((v, i) => (v ? (points[i - 1] ? "L" : "M") + v : ""))
          .join("");
      }
      const pathD = (id: string, d: string) =>
        svg.querySelector("." + id)!.setAttribute("d", d);
      const flight = samples.map((p) => project(top ? p.clone().setY(0) : p));
      pathD("flight", trace(flight));
      if (!active) return;
      const floor = samples.map((p) => project(p.clone().setY(0)));
      pathD("floor", trace(floor));
      const ids = guideIndices(samples.length);
      pathD(
        "stems",
        ids
          .map((i) =>
            flight[i] && floor[i] ? "M" + flight[i] + "L" + floor[i] : "",
          )
          .join(""),
      );
      pathD(
        "ribbon",
        flight.every(Boolean) && floor.every(Boolean)
          ? trace([...flight, ...floor.slice().reverse()]) + "Z"
          : "",
      );
      svg.querySelectorAll("circle").forEach((dot, i) => {
        const loc = floor[ids[i]];
        dot.style.display = loc ? "" : "none";
        if (loc) dot.setAttribute("transform", "translate(" + loc + ")");
      });
      refreshSight.current = () => {
        const u = clock.current / shot.duration;
        const from = project(cameraAt(shot, u)),
          to = project(aim(shot, u));
        pathD("sight", from && to ? "M" + from + "L" + to : "");
      };
      refreshSight.current();
      const pos = project(vec(control.value));
      const button = lift.current!;
      button.style.visibility = pos ? "visible" : "hidden";
      if (pos) {
        const [x, y] = pos.split(",").map(Number);
        button.style.left = x + "px";
        button.style.top = y + "px";
        button.classList.toggle("right", x > w - 105);
      }
    }
    refresh();
    const resize = new ResizeObserver(refresh);
    resize.observe(svg);
    engine.controls.addEventListener("change", refresh);
    return () => {
      resize.disconnect();
      engine.controls.removeEventListener("change", refresh);
    };
  }, [engine, samples, active, top, control, shot]);
  useLayoutEffect(() => {
    if (active) refreshSight.current();
  }, [time, active]);

  function update(value: number, merge = false, base = camera) {
    const next = Math.min(100, Math.max(0, value));
    let result: Actor;
    if (mode === "middle") result = arch(base, next);
    else if (mode === "all") {
      const heights = base.path.map((p) => p[1]);
      if (base.midHeight != null) heights.push(base.midHeight);
      const delta = Math.max(
        -Math.min(...heights),
        Math.min(100 - Math.max(...heights), next - base.path[0][1]),
      );
      result = {
        ...base,
        path: moveHeight(base.path, 0, base.path[0][1] + delta, true),
        midHeight: base.midHeight == null ? undefined : base.midHeight + delta,
      };
    } else {
      const [x, , z] = base.path[point];
      result = setWaypoint(base, point, [x, next, z]);
    }
    edit(result, merge);
    const current = handle(result, mode, point);
    select(current.index, current.time);
  }
  const pick = (index: number) =>
    select(index, pointTimes(path, midHeight)[index]);
  return (
    <>
      <svg className="camera-guide" ref={layer} aria-hidden="true">
        {active && (
          <>
            <path className="ribbon" fill="#437ff2" fillOpacity=".12" />
            <path
              className="floor"
              stroke="#57697d"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
            <path
              className="stems"
              stroke="#57697d"
              strokeOpacity=".7"
              strokeDasharray="4 5"
            />
            {guideIndices(samples.length).map((i) => (
              <circle
                key={i}
                r="4.5"
                stroke="#667688"
                strokeWidth="2"
                fill="white"
              />
            ))}
          </>
        )}
        <path
          className="flight"
          stroke="#1b60df"
          strokeWidth={active ? 3.5 : 2.6}
        />
        {active && (
          <path
            className="sight"
            stroke="#f47e24"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
        )}
      </svg>
      {active && (
        <>
          <button
            className="lift"
            ref={lift}
            aria-label={titles[mode]}
            title="Kéo lên xuống để chỉnh độ cao"
            onPointerDown={(e) => {
              if (e.button !== 0 || drag.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const below = vec(control.value),
                above = below.clone();
              above.y += 0.01;
              const pixels =
                (above.project(engine.editor).y -
                  below.project(engine.editor).y) *
                engine.host.clientHeight *
                50;
              drag.current = {
                id: e.pointerId,
                camera,
                y,
                start: e.clientY,
                scale: Math.max(12, pixels),
                moved: false,
              };
              select(control.index, control.time);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              const diff = d.start - e.clientY;
              if (!d.moved && Math.abs(diff) < 2) return;
              update(
                Math.round((d.y + diff / d.scale) * 100) / 100,
                d.moved,
                d.camera,
              );
              d.moved = true;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                update(y + (e.key === "ArrowUp" ? 0.1 : -0.1));
              }
            }}
          >
            <MoveVertical />
            <output>{y.toFixed(2)} m</output>
          </button>
          <div className="height-panel">
            <div className="height-modes">
              {(["middle", "all", "point"] as const).map((m, i) => (
                <button
                  key={m}
                  className={mode === m ? "active" : ""}
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    const h = handle(camera, m, point);
                    select(h.index, h.time);
                  }}
                >
                  {["Giữa đường", "Cả đường", "Từng điểm"][i]}
                </button>
              ))}
            </div>
            <div className="height-title">
              {mode === "point" ? (
                <>
                  <button
                    aria-label="Điểm trước"
                    disabled={!point}
                    onClick={() => pick(point - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  Điểm {point + 1}/{path.length}
                  <button
                    aria-label="Điểm sau"
                    disabled={point === path.length - 1}
                    onClick={() => pick(point + 1)}
                  >
                    <ChevronRight />
                  </button>
                </>
              ) : (
                titles[mode]
              )}
              <b>{y.toFixed(2)} m</b>
            </div>
            <input
              aria-label={titles[mode]}
              type="range"
              min={0}
              max={sliderMax}
              step={0.1}
              value={y}
              onPointerDown={() => {
                setLimit(sliderMax);
                slider.current = false;
              }}
              onPointerUp={() => setLimit(undefined)}
              onPointerCancel={() => setLimit(undefined)}
              onLostPointerCapture={() => {
                setLimit(undefined);
                slider.current = false;
              }}
              onKeyDown={() => {
                slider.current = false;
              }}
              onChange={(e) => {
                update(e.target.valueAsNumber, slider.current);
                slider.current = true;
              }}
            />
            <div className="height-actions">
              {mode === "middle" && midHeight == null && path.length > 2 ? (
                <button
                  className="smooth"
                  title="Tạo lại đường cong từ độ cao đầu, giữa và cuối"
                  onClick={() => update(y)}
                >
                  <Wand2 /> Làm mượt
                </button>
              ) : (
                <span>
                  {mode === "middle"
                    ? "Giữ độ cao hai đầu"
                    : mode === "all"
                      ? "Giữ độ chênh các điểm"
                      : "Chỉnh điểm đang chọn"}
                </span>
              )}
              <button className="primary" onClick={close}>
                <Check /> Xong
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
