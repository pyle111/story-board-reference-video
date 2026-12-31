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
  midHeight?: number;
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
  private ground?: number[];
  private middle?: number;
  constructor(path: V[], middle?: number) {
    super(path.map(([x, , z]) => new Vector3(x, 0, z)));
    this.heights = path.map((p) => (middle == null ? p[1] : 0));
    const segments = path.length - 1;
    this.arcLengthDivisions =
      segments * Math.max(24, Math.ceil(200 / segments));
    if (middle != null) {
      // Measure the unchanged XZ trace before applying any altitude.
      this.ground = this.getLengths();
      this.needsUpdate = true;
      this.heights = path.map((p) => p[1]);
      this.middle = middle;
    }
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
    if (n === 1) out.lerpVectors(a, b, t);
    else if (a.equals(b)) out.copy(a);
    else super.getPoint(t, out);
    if (this.ground && this.middle != null) {
      const u = distanceAt(this.ground, t);
      const end = this.heights[u < 0.5 ? 0 : n];
      // Ease up and down with zero slope at start, midpoint and finish.
      out.y = end + (this.middle - end) * Math.sin(Math.PI * u) ** 2;
      return out;
    }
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

// Fraction of the route at spline parameter t, interpolating between samples.
function distanceAt(lengths: number[], t: number) {
  const total = lengths.at(-1)!;
  if (!total) return t;
  const k = t * (lengths.length - 1),
    lo = Math.floor(k),
    hi = Math.ceil(k);
  return (lengths[lo] + (lengths[hi] - lengths[lo]) * (k - lo)) / total;
}

const curves = new WeakMap<
  V[],
  { middle?: number; curve: PathCurve | LineCurve3 }
>();
export function pathCurve(path: V[], middle?: number) {
  const entry = curves.get(path);
  if (entry && entry.middle === middle) return entry.curve;
  const curve =
    path.length === 2 && middle == null
      ? new LineCurve3(vec(path[0]), vec(path[1]))
      : new PathCurve(path, middle);
  curves.set(path, { middle, curve });
  return curve;
}
export function position(path: V[], progress: number, middle?: number) {
  if (path.length === 1) return vec(path[0]);
  return pathCurve(path, middle).getPointAt(Math.max(0, Math.min(1, progress)));
}

// Store the waypoint heights as well, so switching to explicit point editing
// or opening a project in a previous version retains the sampled profile.
export function arch(camera: Actor, midHeight: number): Actor {
  const curve = pathCurve(camera.path, midHeight);
  const path = camera.path.map(([x, , z], i): V => [
    x,
    curve.getPoint(i / (camera.path.length - 1)).y,
    z,
  ]);
  curves.set(path, { middle: midHeight, curve });
  return { ...camera, path, midHeight };
}
export function middleOf(camera: Actor) {
  const ground = pathCurve(camera.path.map(([x, , z]): V => [x, 0, z]));
  const t = ground.getLength() ? ground.getUtoTmapping(0.5, 0) : 0.5;
  const curve = pathCurve(camera.path, camera.midHeight);
  return {
    value: curve.getPoint(t).toArray() as V,
    time: distanceAt(curve.getLengths(), t),
    index: Math.round(t * (camera.path.length - 1)),
  };
}
export function setWaypoint(actor: Actor, index: number, value: V) {
  const path = actor.path.map((p, i) => (i === index ? value : p));
  if (actor.midHeight == null) return { ...actor, path };
  if (path.length > 2 && value[1] !== actor.path[index][1])
    return { ...actor, path, midHeight: undefined };
  return arch({ ...actor, path }, actor.midHeight);
}

// Keep a freehand stroke editable without covering every sample with a marker.
export function guideIndices(count: number) {
  const last = Math.min(count - 1, 4);
  return Array.from({ length: last + 1 }, (_, i) =>
    Math.round((i * (count - 1)) / (last || 1)),
  );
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
  delete s.camera.midHeight;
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
            (a.midHeight === undefined ||
              (a.path.length > 1 && Number.isFinite(a.midHeight))) &&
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
  const pos = position(s.camera.path, u, s.camera.midHeight);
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
    camera: { ...s.camera, path, midHeight: undefined },
    follow: mode === "side" || mode === "behind" ? mode : undefined,
  };
}

// Convert spline control points to the clock used by getPointAt (arc length).
const marks = new WeakMap<LineCurve3 | PathCurve, number[]>();
export function pointTimes(path: V[], middle?: number) {
  if (path.length === 1) return [0];
  if (path.length === 2) return [0, 1];
  const c = pathCurve(path, middle);
  const cached = marks.get(c);
  if (cached) return cached;
  const lengths = c.getLengths();
  const times = path.map((_, i) => distanceAt(lengths, i / (path.length - 1)));
  marks.set(c, times);
  return times;
}

// Project onto the closest visible segment of the sampled editor curve.
// Return a spline parameter, not elapsed time: a long segment can contain
// the click even if the closest waypoint belongs to a different bend.
export function nearestParameter(
  samples: ([number, number] | null)[],
  x: number,
  y: number,
) {
  let distance = Infinity,
    t = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i];
    if (!a || !b) continue;
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const f = Math.max(
      0,
      Math.min(
        1,
        ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    const d = (x - a[0] - dx * f) ** 2 + (y - a[1] - dy * f) ** 2;
    if (d < distance) {
      distance = d;
      t = (i - 1 + f) / (samples.length - 1);
    }
  }
  return t;
}
export function insertWaypoint(actor: Actor, t: number) {
  const path = actor.path.slice();
  const index = Math.floor(t * (path.length - 1)) + 1;
  const value = pathCurve(actor.path, actor.midHeight)
    .getPoint(t)
    .toArray() as V;
  path.splice(index, 0, value);
  const next = { ...actor, path };
  return {
    actor: actor.midHeight == null ? next : arch(next, actor.midHeight),
    index,
  };
}
export function appendWaypoint(actor: Actor, position: V) {
  const path = actor.path.slice();
  // A two-point arch has no stored interior waypoint. Preserve its crest
  // before converting to explicit heights for the extended route.
  if (actor.midHeight != null && path.length === 2)
    path.splice(1, 0, middleOf(actor).value);
  path.push(position);
  return { ...actor, path, midHeight: undefined };
}
