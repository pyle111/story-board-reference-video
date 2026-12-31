import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Undo2,
  Redo2,
  Camera,
  Video,
  Plus,
  Boxes,
  Clapperboard,
  ChevronDown,
  Ellipsis,
  Trash2,
  Copy,
  PenLine,
  Eye,
  EyeOff,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  X,
  FolderOpen,
  Download,
  ArrowUp,
  ArrowDown,
  CloudCheck,
  Clock3,
  Layers,
  SlidersHorizontal,
  Box,
  Film,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./styles.css";
import {
  type Actor,
  type Asset,
  type Shot,
  type Project,
  type V,
  colors,
  shapes,
  actor,
  placeAsset,
  initial,
  uid,
  continuation,
  preset,
  parseProject,
  pointTimes,
  guideIndices,
  setWaypoint,
  appendWaypoint,
} from "./model";
import { useSketch } from "./sketch";
import { Stage } from "./Stage";
import { Engine } from "./engine";
import { Builder, Palette, icons, Num, XYZ } from "./controls";
import { frame, download, encode } from "./output";

const storage = "storyboard.v1";
function load() {
  try {
    const s = localStorage.getItem(storage);
    if (s) return parseProject(s);
  } catch {}
  return initial();
}
const pad = (n: number) => String(n).padStart(2, "0");
function clock(t: number) {
  return (
    pad(Math.floor(t / 60)) +
    ":" +
    pad(Math.floor(t) % 60) +
    "." +
    Math.floor((t % 1) * 10)
  );
}
type State = { project: Project; index: number };
function App() {
  const [state, set] = useState<State>(() => ({ project: load(), index: 0 }));
  const { project, index } = state,
    s = project.shots[index];
  const undo = useRef<State[]>([]),
    redo = useRef<State[]>([]);
  const [id, choose] = useState(s.actors[0]?.id ?? s.camera.id);
  const [time, tick] = useState(0),
    [playing, play] = useState(false),
    [loop, repeat] = useState(false);
  const sketch = useSketch();
  const drawing = !!sketch.draft;
  const [popup, show] = useState(""),
    [builder, build] = useState<boolean | Asset>(false);
  const [thumbs, images] = useState<Record<string, string>>({}),
    [saved, savedState] = useState(true);
  const [progress, setProgress] = useState<number | null>(null),
    cancel = useRef<AbortController | null>(null);
  const [point, setPoint] = useState(0);
  const engine = useRef<Engine | null>(null),
    file = useRef<HTMLInputElement>(null);
  const selected = s.actors.find((a) => a.id === id) ?? s.camera,
    cam = selected === s.camera;
  const iPoint = Math.min(point, selected.path.length - 1);
  const stop = () => play(false);
  const select = (id: string, point = 0) => {
    choose(id);
    setPoint(point);
    sketch.cancel();
  };
  function update(p: Project, idx = index, merge = false) {
    if (!merge) undo.current = [...undo.current.slice(-49), state];
    redo.current = [];
    set({ project: p, index: idx });
  }
  function edit(v: Partial<Shot>, merge = false) {
    update(
      {
        ...project,
        shots: project.shots.map((o, i) => (i === index ? { ...s, ...v } : o)),
      },
      index,
      merge,
    );
  }
  function change(a: Actor, merge = false) {
    edit(
      a.id === s.camera.id
        ? {
            camera: a,
            follow: drawing || a.path.length > 1 ? undefined : s.follow,
          }
        : { actors: s.actors.map((o) => (o.id === a.id ? a : o)) },
      merge,
    );
  }
  function history(back: boolean) {
    if (drawing) return sketch.history(back);
    const from = back ? undo : redo,
      to = back ? redo : undo;
    const previous = from.current.pop();
    if (previous) {
      to.current.push(state);
      set(previous);
      stop();
      sketch.cancel();
      tick(0);
      show("");
    }
  }
  function seek(t: number) {
    stop();
    tick(Math.max(0, Math.min(s.duration, t)));
  }
  function go(idx: number) {
    set({ ...state, index: idx });
    select(project.shots[idx].actors[0]?.id ?? project.shots[idx].camera.id);
    seek(0);
    show("");
  }
  function add(a: Actor) {
    edit({ actors: [...s.actors, a] });
    select(a.id);
    show("");
    seek(0);
  }
  function drop(a: Actor) {
    const remove = () => {
      edit({
        actors: s.actors.filter((o) => o !== a),
        follow: s.target === a.id ? undefined : s.follow,
        target: s.target === a.id ? "" : s.target,
        next: s.next === a.id ? "" : s.next,
      });
      select(s.camera.id);
      show("");
    };
    if (s.target === a.id || s.next === a.id) {
      if (
        !confirm(
          "Máy quay đang ngắm đối tượng này. Xóa và chuyển mục tiêu về tâm cảnh?",
        )
      )
        return;
    }
    remove();
  }
  function addShot(mode: string) {
    const copy =
      mode === "continue"
        ? continuation(s)
        : { ...structuredClone(s), id: uid(), name: s.name + " (bản sao)" };
    if (mode === "blank")
      Object.assign(copy, {
        name: "Cảnh mới",
        follow: undefined,
        actors: [],
        target: "",
        next: "",
        camera: actor("camera", "Camera", "#375071", [[3, 2.4, 6]]),
      });
    const shots = [...project.shots];
    shots.splice(index + 1, 0, copy);
    update({ ...project, shots }, index + 1);
    select(copy.actors[0]?.id ?? copy.camera.id);
    seek(0);
    show("");
  }
  function moveShot(by: number) {
    const shots = [...project.shots];
    shots.splice(index, 1);
    if (by) shots.splice(index + by, 0, s);
    const idx = Math.min(shots.length - 1, index + by);
    update({ ...project, shots }, idx);
    seek(0);
    show("");
    select(shots[idx].actors[0]?.id ?? shots[idx].camera.id);
  }
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(project));
      savedState(true);
    } catch {
      savedState(false);
    }
  }, [project]);
  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    const start = performance.now() - time * 1000;
    function run(now: number) {
      const elapsed = (now - start) / 1000;
      if (elapsed >= s.duration && !loop) {
        tick(s.duration);
        stop();
        return;
      }
      tick(Math.max(0, elapsed % s.duration));
      handle = requestAnimationFrame(run);
    }
    handle = requestAnimationFrame(run);
    return () => cancelAnimationFrame(handle);
  }, [playing, s.duration, loop]);
  const cache = useRef(new WeakMap<Shot, string>());
  const playTime = useRef(time);
  playTime.current = time;
  useEffect(() => {
    if (builder || drawing || progress !== null) return;
    const handle = setTimeout(() => {
      const e = engine.current;
      if (!e) return;
      const pics: Record<string, string> = {};
      for (const shot of project.shots) {
        if (!cache.current.has(shot)) {
          e.sync(shot, "");
          cache.current.set(
            shot,
            frame(e, 0, 288).toDataURL("image/jpeg", 0.9),
          );
        }
        pics[shot.id] = cache.current.get(shot)!;
      }
      images(pics);
      e.sync(s, selected.id);
      e.render(playTime.current / s.duration);
    }, 250);
    return () => clearTimeout(handle);
  }, [project.shots, selected.id, builder, drawing, progress]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (
        progress !== null ||
        builder ||
        (e.target instanceof HTMLInputElement && e.target.type !== "range") ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === "Escape") {
        show("");
        sketch.cancel();
      }
      if (popup) return;
      if (
        (e.metaKey || e.ctrlKey) &&
        ["z", "y"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        history(!e.shiftKey && e.key.toLowerCase() === "z");
        return;
      }
      if (drawing) return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function toggle() {
    if (time >= s.duration) tick(0);
    play(!playing);
  }
  function capture() {
    stop();
    const e = engine.current;
    if (!e) return;
    frame(e, Math.min(time, s.duration - 1 / 24) / s.duration).toBlob(
      (b) => b && download(b, s.name + ".png"),
    );
    e.render(time / s.duration);
  }
  async function record() {
    stop();
    const e = engine.current;
    if (!e) return;
    cancel.current = new AbortController();
    setProgress(0);
    try {
      await encode(e, setProgress, cancel.current.signal);
    } catch (err) {
      alert("Xuất video thất bại. " + err);
    } finally {
      setProgress(null);
      e.render(time / s.duration);
    }
  }
  if (builder)
    return (
      <Builder
        source={builder === true ? undefined : builder}
        cancel={() => {
          build(false);
          show("library");
        }}
        save={(asset) => {
          update({ ...project, assets: [...project.assets, asset] });
          build(false);
          show("library");
        }}
      />
    );
  const Icon = icons[selected.kind] || Box;
  const list = [s.camera, ...s.actors];
  function drawMode(extend = false) {
    seek(extend ? s.duration : 0);
    sketch.start(selected, extend);
  }
  return (
    <main>
      <header>
        <div className="logo">
          <Clapperboard />
        </div>
        <b className="brand">Storyboard Studio</b>
        <i />
        <button
          className="project"
          disabled={drawing}
          onClick={() => show("project")}
        >
          {project.name}
          <ChevronDown />
        </button>
        <i />
        <button
          title="Hoàn tác"
          disabled={!(sketch.draft?.past ?? undo.current).length}
          onClick={() => history(true)}
        >
          <Undo2 />
        </button>
        <button
          title="Làm lại"
          disabled={!(sketch.draft?.future ?? redo.current).length}
          onClick={() => history(false)}
        >
          <Redo2 />
        </button>
        <div className="grow" />
        <span className="saved">
          <CloudCheck />
          {drawing ? "Bản nháp" : saved ? "Đã lưu" : "Lỗi lưu"}
        </span>
        <button className="border" disabled={drawing} onClick={capture}>
          <Camera />
          Chụp ảnh
        </button>
        <button className="primary" disabled={drawing} onClick={record}>
          <Video />
          Xuất video
        </button>
      </header>
      <div className="layout">
        <aside className="inspector" inert={drawing}>
          <div className="tabs">
            <button
              className={!cam ? "on" : ""}
              onClick={() =>
                s.actors.length ? select(s.actors[0].id) : show("library")
              }
            >
              <Boxes />
              Đối tượng
            </button>
            <button
              className={cam ? "on" : ""}
              onClick={() => select(s.camera.id)}
            >
              <Camera />
              Camera
            </button>
          </div>
          {!cam && (
            <>
              <div className="heading">
                <h3>
                  Trong cảnh <small>{s.actors.length}</small>
                </h3>
                <button
                  title="Thêm đối tượng"
                  className="light"
                  onClick={() => show("library")}
                >
                  <Plus />
                  Thêm
                </button>
              </div>
              <div className="objects">
                {s.actors.map((a) => {
                  const Symbol = icons[a.kind] || Box;
                  return (
                    <div
                      className={"object " + (selected === a ? "selected" : "")}
                      key={a.id}
                    >
                      <button className="row" onClick={() => select(a.id)}>
                        <Symbol style={{ color: a.color }} />
                        <span>{a.name}</span>
                      </button>
                      <button
                        title={a.hidden ? "Hiện" : "Ẩn"}
                        onClick={() => change({ ...a, hidden: !a.hidden })}
                      >
                        {a.hidden ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  );
                })}
              </div>
              <hr />
            </>
          )}
          <div className="heading">
            <h3>
              <SlidersHorizontal /> {cam ? "Máy quay" : "Thuộc tính"}
            </h3>
            {!cam && (
              <div>
                <button
                  title="Nhân bản"
                  onClick={() =>
                    add({
                      ...structuredClone(selected),
                      id: uid(),
                      name: selected.name + " 2",
                      path: selected.path.map(([x, y, z]) => [x + 0.75, y, z]),
                    })
                  }
                >
                  <Copy />
                </button>
                <button title="Xóa đối tượng" onClick={() => drop(selected)}>
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
          {!cam && (
            <div className="rename">
              <Icon style={{ color: selected.color }} />
              <input
                aria-label="Tên đối tượng"
                value={selected.name}
                onChange={(e) => change({ ...selected, name: e.target.value })}
              />
            </div>
          )}
          {cam && (
            <>
              <label>Chuyển động máy</label>
              <div className="presets">
                {[
                  ["fixed", "Cố định"],
                  ["push", "Tiến gần"],
                  ["side", "Bám ngang"],
                  ["behind", "Bám sau"],
                  ["orbit", "Vòng cung"],
                ].map(([mode, name]) => (
                  <button
                    key={mode}
                    disabled={!s.target && ["side", "behind"].includes(mode)}
                    className={s.follow === mode ? "active" : ""}
                    onClick={() => {
                      setPoint(0);
                      seek(0);
                      edit(preset(s, mode));
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <label>Ngắm vào</label>
              <select
                value={s.target}
                onChange={(e) =>
                  edit({
                    ...(s.follow ? { follow: undefined } : {}),
                    target: e.target.value,
                  })
                }
              >
                <option value="">Tâm cảnh</option>
                {s.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <label>Chuyển hướng đến</label>
              <select
                value={s.next}
                onChange={(e) => edit({ next: e.target.value })}
              >
                <option value="">Giữ mục tiêu</option>
                {s.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {s.next && (
                <>
                  <label>Thời điểm chuyển (giây)</label>
                  <Num
                    value={s.change * s.duration}
                    min={0.5}
                    max={s.duration - 0.5}
                    onChange={(v) => edit({ change: v / s.duration })}
                  />
                </>
              )}
              <label>
                Góc nhìn <b>{s.fov}°</b>
              </label>
              <input
                type="range"
                value={s.fov}
                min="18"
                max="92"
                onChange={(e) => edit({ fov: +e.target.value })}
              />
            </>
          )}
          <label>
            {selected.path.length > 1 ? "Vị trí điểm (m)" : "Vị trí (m)"}
            {selected.path.length > 1 && (
              <span className="arrows">
                <button disabled={!iPoint} onClick={() => setPoint(iPoint - 1)}>
                  <ChevronLeft />
                </button>
                {iPoint + 1}/{selected.path.length}
                <button
                  disabled={iPoint === selected.path.length - 1}
                  onClick={() => setPoint(iPoint + 1)}
                >
                  <ChevronRight />
                </button>
              </span>
            )}
          </label>
          <XYZ
            value={selected.path[iPoint]}
            change={(v) => change(setWaypoint(selected, iPoint, v))}
          />
          {!cam && (
            <>
              <div className="pair">
                <div>
                  <label>Xoay (°)</label>
                  <Num
                    value={selected.yaw}
                    min={-360}
                    max={360}
                    step={5}
                    onChange={(yaw) => change({ ...selected, yaw })}
                  />
                </div>
                <div>
                  <label>Tỉ lệ</label>
                  <Num
                    value={selected.scale}
                    min={0.1}
                    max={12}
                    onChange={(scale) => change({ ...selected, scale })}
                  />
                </div>
              </div>
              {!selected.parts && (
                <>
                  <label>Màu sắc</label>
                  <Palette
                    value={selected.color}
                    change={(color) => change({ ...selected, color })}
                  />
                </>
              )}
            </>
          )}
          <hr />
          <div className="heading">
            <h3>Chuyển động</h3>
            {selected.path.length > 1 && (
              <button
                title="Xóa đường đi"
                onClick={() =>
                  change({
                    ...selected,
                    path: [selected.path[0]],
                    midHeight: undefined,
                  })
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
          <button
            className="border wide"
            disabled={drawing}
            onClick={() => drawMode()}
          >
            <PenLine />
            Vẽ đường {cam ? "máy" : "đi"}
          </button>
          {selected.path.length > 1 && !(cam && s.follow) && (
            <button className="border wide" onClick={() => drawMode(true)}>
              <Plus /> Vẽ tiếp từ điểm cuối
            </button>
          )}
          {cam && (
            <button
              className="border wide"
              onClick={() => {
                const v = engine.current?.editor.position.toArray() as V;
                if (v) change(appendWaypoint(selected, v));
              }}
            >
              <Plus />
              Thêm vị trí đang nhìn
            </button>
          )}
          <hr />
          <button
            className="wide border"
            onClick={() => {
              stop();
              build(true);
            }}
          >
            <Boxes />
            Ghép khối
          </button>
          <label>Bối cảnh</label>
          <select
            value={s.environment}
            onChange={(e) => edit({ environment: e.target.value })}
          >
            <option value="plaza">Quảng trường</option>
            <option value="empty">Sân trống</option>
          </select>
        </aside>
        <Stage
          shot={s}
          selected={selected}
          point={iPoint}
          seek={seek}
          engine={engine}
          select={select}
          change={change}
          time={time}
          sketch={sketch}
          extend={() => drawMode(true)}
          stop={stop}
        />
        <aside className="board" inert={drawing}>
          <div className="heading">
            <h2>
              <Clapperboard />
              Storyboard
            </h2>
            <small>{project.shots.length} shot</small>
          </div>
          {project.shots.map((shot, i) => (
            <article key={shot.id} className={i === index ? "chosen" : ""}>
              <button className="shot" onClick={() => go(i)}>
                <div className="thumb">
                  {thumbs[shot.id] && <img src={thumbs[shot.id]} />}
                  <span>{pad(i + 1)}</span>
                  <span>{shot.duration}s</span>
                </div>
                <strong>{shot.name}</strong>
              </button>
              <button
                className="more"
                title="Tùy chọn shot"
                onClick={() => {
                  go(i);
                  show("shot");
                }}
              >
                <Ellipsis />
              </button>
            </article>
          ))}
          <button
            className="wide border dashed"
            onClick={() => show("addshot")}
          >
            <Plus />
            Thêm shot
          </button>
        </aside>
        <section className="timeline" inert={drawing}>
          <div className="transport">
            <button title="Về đầu" onClick={() => seek(0)}>
              <SkipBack />
            </button>
            <button
              className="primary play"
              aria-label={playing ? "Dừng" : "Phát"}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button title="Về cuối" onClick={() => seek(s.duration)}>
              <SkipForward />
            </button>
            <button
              title="Lặp"
              className={loop ? "active" : ""}
              onClick={() => repeat(!loop)}
            >
              <Repeat2 />
            </button>
            <span className="timer">
              {clock(time)} <em>/ {clock(s.duration)}</em>
            </span>
            <div className="grow" />
            <Clock3 />
            Thời lượng{" "}
            <Num
              label=""
              value={s.duration}
              min={1}
              max={60}
              step={1}
              onChange={(duration) => {
                seek(0);
                edit({
                  duration: Math.round(duration),
                  change: Math.min(
                    1 - 0.5 / Math.round(duration),
                    Math.max(0.5 / Math.round(duration), s.change),
                  ),
                });
              }}
            />
            giây
          </div>
          <div className="tracks">
            <div className="track">
              <b>
                <Layers />
                Timeline
              </b>
              <div className="ruler">
                {Array.from(
                  { length: Math.min(10, s.duration) + 1 },
                  (_, i) => (
                    <span key={i}>
                      {
                        +((i * s.duration) / Math.min(10, s.duration)).toFixed(
                          1,
                        )
                      }
                      s
                    </span>
                  ),
                )}
              </div>
            </div>
            {list.map((a) => {
              const Symbol = icons[a.kind] || Box;
              return (
                <div className="track" key={a.id}>
                  <button
                    className={a.id === selected.id ? "active" : ""}
                    onClick={() => select(a.id)}
                  >
                    <Symbol
                      style={{
                        color: a.kind === "camera" ? "#7860d9" : a.color,
                      }}
                    />
                    {a.name}
                  </button>
                  <div
                    className="lane"
                    style={{ color: a.kind === "camera" ? "#8065d8" : a.color }}
                  >
                    {pointTimes(a.path, a.midHeight).map((t, i) =>
                      a === s.camera &&
                      a.path.length > 10 &&
                      !guideIndices(a.path.length).includes(i) &&
                      !(cam && iPoint === i) ? null : (
                        <button
                          key={i}
                          title={a.name + " • " + clock(t * s.duration)}
                          onClick={() => {
                            select(a.id, i);
                            seek(t * s.duration);
                          }}
                          style={{ left: 100 * t + "%" }}
                        />
                      ),
                    )}
                  </div>
                </div>
              );
            })}
            <div className="scrub" style={{ height: (list.length + 1) * 32 }}>
              <div
                className="needle"
                style={{ left: (time * 100) / s.duration + "%" }}
              />
              <input
                aria-label="Tua"
                type="range"
                min={0}
                max={s.duration}
                step={0.01}
                value={time}
                onChange={(e) => seek(+e.target.value)}
              />
            </div>
          </div>
        </section>
      </div>
      {(popup || progress !== null) && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target && progress === null) show("");
          }}
        >
          <div className="dialog" role="dialog">
            <div className="heading">
              <h2>
                {progress !== null
                  ? "Đang xuất video"
                  : (
                      {
                        project: "Dự án",
                        library: "Thêm đối tượng",
                        shot: "Chỉnh sửa shot",
                        addshot: "Thêm shot",
                      } as Record<string, string>
                    )[popup]}
              </h2>
              {progress === null && (
                <button title="Đóng" onClick={() => show("")}>
                  <X />
                </button>
              )}
            </div>
            {popup === "library" && (
              <>
                <div className="library">
                  {Object.entries(shapes).map(([kind, name], i) => {
                    const Symbol = icons[kind];
                    return (
                      <button
                        key={kind}
                        onClick={() =>
                          add(
                            actor(
                              kind,
                              name,
                              kind === "tree" ? "#78a461" : colors[i],
                              [[0, 0, 0]],
                            ),
                          )
                        }
                      >
                        <Symbol />
                        {name}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => {
                      stop();
                      build(true);
                    }}
                  >
                    <Boxes />
                    Ghép khối
                  </button>
                </div>
                {project.assets.length > 0 && (
                  <>
                    <hr />
                    <h3>Mẫu đã lưu</h3>
                    {project.assets.map((asset) => (
                      <div className="asset" key={asset.id}>
                        <button onClick={() => add(placeAsset(asset))}>
                          <Plus />
                          {asset.name}
                        </button>
                        <button
                          title="Chỉnh sửa bản sao"
                          onClick={() => {
                            stop();
                            build(asset);
                          }}
                        >
                          <PenLine />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
            {popup === "project" && (
              <>
                <label>Tên dự án</label>
                <input
                  value={project.name}
                  onChange={(e) => update({ ...project, name: e.target.value })}
                />
                <hr />
                <button
                  onClick={() =>
                    download(
                      new Blob([JSON.stringify(project)], {
                        type: "application/json",
                      }),
                      project.name + ".json",
                    )
                  }
                >
                  <Download />
                  Tải dự án JSON
                </button>
                <button onClick={() => file.current?.click()}>
                  <FolderOpen />
                  Mở dự án JSON
                </button>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      try {
                        const p = parseProject(await f.text());
                        update(p, 0);
                        select(
                          p.shots[0].actors[0]?.id ?? p.shots[0].camera.id,
                        );
                        seek(0);
                        show("");
                      } catch {
                        alert("Không thể đọc dự án");
                      }
                  }}
                />
                <button
                  onClick={() => {
                    const p = initial();
                    update(p, 0);
                    select(p.shots[0].actors[0].id);
                    seek(0);
                    show("");
                  }}
                >
                  <Plus />
                  Tạo lại dự án mẫu
                </button>
              </>
            )}
            {popup === "shot" && (
              <>
                <label>Tên shot</label>
                <input
                  value={s.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
                <hr />
                <button onClick={() => addShot("copy")}>
                  <Copy />
                  Nhân bản
                </button>
                <button disabled={!index} onClick={() => moveShot(-1)}>
                  <ArrowUp />
                  Chuyển lên
                </button>
                <button
                  disabled={index === project.shots.length - 1}
                  onClick={() => moveShot(1)}
                >
                  <ArrowDown />
                  Chuyển xuống
                </button>
                <button
                  disabled={project.shots.length === 1}
                  onClick={() => moveShot(0)}
                >
                  <Trash2 />
                  Xóa shot
                </button>
              </>
            )}
            {popup === "addshot" && (
              <>
                <button onClick={() => addShot("blank")}>
                  <Plus />
                  Shot trống
                </button>
                <button onClick={() => addShot("continue")}>
                  <Film />
                  Tiếp nối từ khung cuối
                </button>
                <button onClick={() => addShot("copy")}>
                  <Copy />
                  Nhân bản shot hiện tại
                </button>
              </>
            )}
            {progress !== null && (
              <>
                <p>
                  {s.name} — 1280 × 720 • 24 fps • {Math.round(progress * 100)}%
                </p>
                <progress max="1" value={progress} />
                <button onClick={() => cancel.current?.abort()}>
                  Hủy xuất
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
