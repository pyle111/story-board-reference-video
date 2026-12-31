import { Vector3, CatmullRomCurve3, LineCurve3 } from "three";
export type V = [number, number, number];
export type Part = {
  kind: string;
  color: string;
  pos: V;
  size: V;
  yaw: number;
};
export type Asset = { id: string; name: string; parts: Part[] };
export type Actor = {
  id: string;
  kind: string;
  name: string;
  color: string;
  path: V[];
  scale: number;
  yaw: number;
  hidden?: boolean;
  parts?: Part[];
};
export type Shot = {
  follow?: "side" | "behind";
  id: string;
  name: string;
  duration: number;
  actors: Actor[];
  camera: Actor;
  target: string;
  next: string;
  change: number;
  fov: number;
  environment: string;
};
export type Project = {
  version: 1;
  name: string;
  shots: Shot[];
  assets: Asset[];
};
export const uid = () => crypto.randomUUID();
export const colors = [
  "#2875ed",
  "#ff7648",
  "#22ae91",
  "#9c74ed",
  "#e8ae3f",
  "#425371",
  "#c5ccd7",
];
export const shapes: Record<string, string> = {
  person: "Người",
  car: "Ô tô",
  dog: "Chó",
  tree: "Cây",
  box: "Hộp",
  sphere: "Cầu",
  cylinder: "Trụ",
};
export function actor(
  kind: string,
  name: string,
  color: string,
  path: V[],
): Actor {
  return { id: uid(), kind, name, color, path, scale: 1, yaw: 0 };
}
export function placeAsset(asset: Asset): Actor {
  return {
    ...actor("custom", asset.name, asset.parts[0].color, [[0, 0, 0]]),
    parts: structuredClone(asset.parts),
  };
}
export function initial(): Project {
  const hero = actor("person", "Nhân vật A", colors[0], [
    [-1.4, 0, 1.4],
    [0, 0, 0.25],
    [1.8, 0, -0.4],
    [3, 0, -2.5],
  ]);
  const other = actor("person", "Nhân vật B", colors[1], [[3.1, 0, -1.7]]);
  other.yaw = -55;
  const dog = actor("dog", "Chú chó", "#b77b46", [[1.85, 0, 1.1]]);
  dog.yaw = -90;
  const a: Shot = {
    id: uid(),
    name: "Toàn cảnh",
    duration: 6,
    actors: [hero, other, dog],
    camera: actor("camera", "Camera", "#375071", [
      [3.8, 2.15, 6.1],
      [4.5, 2.75, 3.6],
      [5, 2, 2],
    ]),
    target: hero.id,
    next: "",
    change: 0.6,
    fov: 43,
    environment: "plaza",
  };
  const b = {
    ...structuredClone(a),
    id: uid(),
    name: "Theo nhân vật",
    duration: 5,
    camera: actor("camera", "Camera", "#375071", [
      [-3, 1.55, 4],
      [0.3, 1.65, 2.8],
      [2, 1.4, 0.6],
    ]),
    fov: 34,
  };
  const c = {
    ...structuredClone(a),
    id: uid(),
    name: "Góc thấp",
    duration: 4,
    camera: actor("camera", "Camera", "#375071", [
      [0.3, 0.72, 2.1],
      [2, 0.95, 3],
    ]),
    target: dog.id,
    fov: 33,
  };
  return { version: 1, name: "Quảng trường", shots: [a, b, c], assets: [] };
}
export const vec = (v: V) => new Vector3(...v);
// Compute horizontal tangents in the ground plane only. Vertical edits must
// not move an existing turn sideways or overshoot a chosen height.
export class PathCurve extends CatmullRomCurve3 {
  private heights: number[];
  constructor(path: V[]) {
    super(path.map(([x, , z]) => new Vector3(x, 0, z)));
    this.heights = path.map((p) => p[1]);
    const segments = path.length - 1;
    this.arcLengthDivisions =
      segments * Math.max(24, Math.ceil(200 / segments));
  }
  private slope(i: number) {
    const h = this.heights;
    if (i === 0) return h[1] - h[0];
    if (i === h.length - 1) return h[i] - h[i - 1];
    const a = h[i] - h[i - 1],
      b = h[i + 1] - h[i];
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  }
  override getPoint(t: number, out = new Vector3()) {
    const n = this.heights.length - 1,
      k = t * n,
      i = Math.min(n - 1, Math.floor(k)),
      f = k - i;
    const a = this.points[i],
      b = this.points[i + 1];
    if (a.equals(b)) out.copy(a);
    else super.getPoint(t, out);
    const y = this.heights[i],
      delta = this.heights[i + 1] - y;
    out.y =
      y +
      f * f * (3 - 2 * f) * delta +
      f * (1 - f) * ((1 - f) * this.slope(i) - f * this.slope(i + 1));
    return out;
  }
}

export function moveHeight(
  path: V[],
  index: number,
  metres: number,
  all: boolean,
): V[] {
  const heights = all ? path.map((p) => p[1]) : [path[index][1]];
  const delta = Math.min(
    100 - Math.max(...heights),
    Math.max(-Math.min(...heights), metres - path[index][1]),
  );
  return path.map((p, i) =>
    all || index === i ? [p[0], p[1] + delta, p[2]] : p,
  );
}

const curves = new WeakMap<V[], LineCurve3 | CatmullRomCurve3>();
export function position(path: V[], progress: number) {
  if (path.length === 1) return vec(path[0]);
  if (!curves.has(path))
    curves.set(
      path,
      path.length === 2
        ? new LineCurve3(vec(path[0]), vec(path[1]))
        : new PathCurve(path),
    );
  return curves.get(path)!.getPointAt(Math.max(0, Math.min(1, progress)));
}
export function aim(s: Shot, u: number) {
  function target(id: string) {
    const a = s.actors.find((o) => o.id === id);
    return a
      ? position(a.path, u).add(
          new Vector3(
            0,
            ({ person: 1.13, car: 0.62, dog: 0.39, tree: 1.65 }[a.kind] ??
              0.5) * a.scale,
            0,
          ),
        )
      : new Vector3(0, 1, 0);
  }
  const t = Math.min(1, Math.max(0, (u - s.change) * s.duration + 0.5));
  return target(s.target).lerp(target(s.next || s.target), t * t * (3 - 2 * t));
}
export function continuation(previous: Shot): Shot {
  const s = structuredClone(previous);
  s.camera.path = [cameraAt(previous, 1).toArray()];
  for (const a of s.actors) {
    if (a.path.length > 1) {
      const v = position(a.path, 1).sub(position(a.path, 0.999));
      a.yaw += (Math.atan2(v.x, v.z) * 180) / Math.PI;
    }
    a.path = [a.path.at(-1)!];
  }
  return {
    ...s,
    follow: undefined,
    id: uid(),
    name: "Cảnh tiếp nối",
    target: s.next || s.target,
    next: "",
  };
}
export function parseProject(raw: string): Project {
  const p = JSON.parse(raw);
  const v = (a: unknown) =>
    Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  const parts = (a: Part[]) =>
    Array.isArray(a) &&
    a.length &&
    a.every(
      (k) =>
        v(k.pos) &&
        v(k.size) &&
        Number.isFinite(k.yaw) &&
        typeof k.color === "string",
    );
  if (
    p.version !== 1 ||
    typeof p.name !== "string" ||
    !Array.isArray(p.assets) ||
    !p.assets.every(
      (a: Asset) => parts(a.parts) && typeof a.name === "string",
    ) ||
    !Array.isArray(p.shots) ||
    !p.shots.length ||
    !p.shots.every(
      (s: Shot) =>
        s.duration >= 1 &&
        s.duration <= 60 &&
        Number.isFinite(s.duration) &&
        Number.isFinite(s.fov) &&
        typeof s.name === "string" &&
        Array.isArray(s.actors) &&
        [...s.actors, s.camera].every(
          (a) =>
            a.path.length &&
            a.path.every(v) &&
            Number.isFinite(a.scale) &&
            Number.isFinite(a.yaw) &&
            typeof a.name === "string" &&
            typeof a.color === "string" &&
            (!a.parts || parts(a.parts)),
        ),
    )
  )
    throw Error("Tệp dự án không hợp lệ");
  return p;
}
export function cameraAt(s: Shot, u: number) {
  const pos = position(s.camera.path, u);
  const a = s.actors.find((o) => o.id === s.target);
  if (!a || !s.follow) return pos;
  const now = position(a.path, u),
    origin = vec(a.path[0]);
  const offset = pos.sub(origin);
  if (s.follow === "behind" && a.path.length > 1) {
    const direction = (t: number) => {
      const d = position(a.path, t + 0.025).sub(position(a.path, t - 0.025));
      return Math.atan2(d.x, d.z);
    };
    offset.applyAxisAngle(new Vector3(0, 1, 0), direction(u) - direction(0));
  }
  return now.add(offset);
}
export function preset(s: Shot, mode: string): Partial<Shot> {
  const a = s.actors.find((o) => o.id === s.target);
  const start = a ? vec(a.path[0]) : new Vector3();
  const from = (x: number, y: number, z: number): V =>
    start
      .clone()
      .add(new Vector3(x, y, z))
      .toArray();
  let path: V[] = [from(3, 1.7, 5)];
  if (mode === "push") path.push(from(1, 1.4, 2));
  if (mode === "side") path = [from(4, 1.55, 1)];
  if (mode === "behind") {
    const d = a ? position(a.path, 0.025).sub(start) : new Vector3();
    const angle = d.lengthSq() > 1e-8 ? Math.atan2(d.x, d.z) : Math.PI;
    path = [from(-3 * Math.sin(angle), 1.6, -3 * Math.cos(angle))];
  }
  if (mode === "orbit")
    path = Array.from({ length: 7 }, (_, i) =>
      from(
        4 * Math.sin((i * Math.PI) / 6),
        1.6,
        4 * Math.cos((i * Math.PI) / 6),
      ),
    );
  return {
    camera: { ...s.camera, path },
    follow: mode === "side" || mode === "behind" ? mode : undefined,
  };
}

// Convert spline control points to the clock used by getPointAt (arc length).
const marks = new WeakMap<V[], number[]>();
export function pointTimes(path: V[]) {
  if (path.length === 1) return [0];
  if (path.length === 2) return [0, 1];
  const cached = marks.get(path);
  if (cached) return cached;
  position(path, 0);
  const c = curves.get(path)!;
  const lengths = c.getLengths();
  const total = lengths.at(-1)!;
  const times = path.map((_, i) => {
    const k = (i * (lengths.length - 1)) / (path.length - 1),
      lo = Math.floor(k),
      hi = Math.ceil(k);
    return total
      ? (lengths[lo] + (lengths[hi] - lengths[lo]) * (k - lo)) / total
      : 0;
  });
  marks.set(path, times);
  return times;
}
