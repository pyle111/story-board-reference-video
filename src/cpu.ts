import * as T from "three";

// Render the studio's opaque meshes and editor guides on Canvas 2D when WebGL
// is unavailable. Positions and selection still use the same Three.js scene.
type Point = { x: number; y: number; z: number };
const point = (): Point => ({ x: 0, y: 0, z: 0 });
const sun = new T.Vector3(-7, 13, 6).normalize();
const shadowProjection = new T.Matrix4().set(
  1,
  -sun.x / sun.y,
  0,
  0,
  0,
  0,
  0,
  0.002,
  0,
  -sun.z / sun.y,
  1,
  0,
  0,
  0,
  0,
  1,
);
function pack(r: number, g: number, b: number) {
  return (
    0xff000000 |
    (Math.min(255, b) << 16) |
    (Math.min(255, g) << 8) |
    Math.min(255, r)
  );
}
const sky = pack(189, 219, 247),
  shadow = pack(184, 177, 174);
class Surface {
  image: ImageData;
  pixels: Uint32Array;
  depth: Float32Array;
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.image = new ImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.depth = new Float32Array(width * height);
  }
}
export class CanvasScene {
  private buffers = new WeakMap<HTMLCanvasElement, Surface>();
  private surface!: Surface;
  private near = 0;
  private far = 0;
  private focal = 0;
  private vertices: Point[] = [];
  private projected: Point[] = [];
  private matrix = new T.Matrix4();
  private transform = new T.Matrix4();
  private normal = new T.Vector3();
  private edge = new T.Vector3();
  private viewLight = new T.Vector3();
  private missing = point();
  private clipPoints = Array.from({ length: 4 }, point);

  render(
    world: T.Scene,
    camera: T.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    letterbox = false,
  ) {
    const w = canvas.width,
      h = canvas.height;
    const width = letterbox ? Math.min(w, Math.round(h * camera.aspect)) : w;
    const height = letterbox ? Math.min(h, Math.round(w / camera.aspect)) : h;
    if (!width || !height) return;
    let buf = this.buffers.get(canvas);
    if (!buf || buf.width !== width || buf.height !== height) {
      buf = new Surface(width, height);
      this.buffers.set(canvas, buf);
    }
    this.surface = buf;
    buf.pixels.fill(sky);
    buf.depth.fill(0);
    this.near = camera.near;
    this.far = camera.far;
    this.focal = height * 0.5 * camera.projectionMatrix.elements[5];
    world.updateMatrixWorld();
    camera.updateMatrixWorld();
    this.viewLight.copy(sun).transformDirection(camera.matrixWorldInverse);
    world.traverseVisible((o) => {
      if (o instanceof T.Mesh) {
        this.matrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
        this.mesh(o, false);
        if (o.castShadow) {
          this.transform.multiplyMatrices(shadowProjection, o.matrixWorld);
          this.matrix.multiplyMatrices(
            camera.matrixWorldInverse,
            this.transform,
          );
          this.mesh(o, true);
        }
      }
    });
    world.traverseVisible((o) => {
      if (o instanceof T.Line) {
        this.matrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
        this.lines(o);
      }
    });
    const ctx = canvas.getContext("2d")!;
    if (letterbox) {
      ctx.fillStyle = "#192134";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.putImageData(
      buf.image,
      Math.floor((w - width) / 2),
      Math.floor((h - height) / 2),
    );
  }
  private project(v: Point, p: Point) {
    const d = 1 / v.z;
    p.x = this.surface.width * 0.5 + v.x * this.focal * d;
    p.y = this.surface.height * 0.5 - v.y * this.focal * d;
    p.z = d;
    return p;
  }
  private prepare(geo: T.BufferGeometry) {
    const pos = geo.getAttribute("position"),
      m = this.matrix.elements;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const v = (this.vertices[i] ??= point());
      v.x = m[0] * x + m[4] * y + m[8] * z + m[12];
      v.y = m[1] * x + m[5] * y + m[9] * z + m[13];
      v.z = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      this.project(v, (this.projected[i] ??= point()));
    }
  }
  private mesh(o: T.Mesh, flat: boolean) {
    const geo = o.geometry,
      idx = geo.index?.array;
    this.prepare(geo);
    const n = idx?.length ?? geo.getAttribute("position").count;
    const mat = o.material as T.MeshStandardMaterial | T.MeshBasicMaterial;
    const rgb = mat.color.getHex(),
      r = rgb >> 16,
      g = (rgb >> 8) & 255,
      b = rgb & 255;
    const unlit = mat instanceof T.MeshBasicMaterial;
    for (let j = 0; j < n; j += 3) {
      const i0 = idx ? idx[j] : j,
        i1 = idx ? idx[j + 1] : j + 1,
        i2 = idx ? idx[j + 2] : j + 2;
      const a = this.vertices[i0],
        c = this.vertices[i1],
        d = this.vertices[i2];
      const min = Math.min(a.z, c.z, d.z);
      if (min > this.far || Math.max(a.z, c.z, d.z) < this.near) continue;
      const p = this.projected[i0],
        q = this.projected[i1],
        s = this.projected[i2];
      if (min >= this.near) {
        if (
          (q.x - p.x) * (s.y - p.y) - (q.y - p.y) * (s.x - p.x) >= 0 &&
          mat.side !== T.DoubleSide
        )
          continue;
        if (
          Math.max(p.x, q.x, s.x) < 0 ||
          Math.min(p.x, q.x, s.x) >= this.surface.width ||
          Math.max(p.y, q.y, s.y) < 0 ||
          Math.min(p.y, q.y, s.y) >= this.surface.height
        )
          continue;
      }
      let color = shadow;
      if (!flat) {
        let light = 1,
          fog = 0;
        if (!unlit) {
          this.normal
            .set(c.x - a.x, c.y - a.y, a.z - c.z)
            .cross(this.edge.set(d.x - a.x, d.y - a.y, a.z - d.z))
            .normalize();
          light = 0.785 + 0.286 * Math.max(0, this.normal.dot(this.viewLight));
          fog = Math.min(0.75, this.matrix.elements[14] ** 2 * 0.000756);
        }
        const k = (1 - fog) * light;
        color = pack(k * r + 226 * fog, k * g + 239 * fog, k * b + 250 * fog);
      }
      if (min < this.near) this.clipped([a, c, d], color);
      else this.fill(p, q, s, color);
    }
  }
  // Clip before the perspective divide, including the large ground plane.
  private intersect(a: Point, b: Point) {
    const t = (this.near - a.z) / (b.z - a.z);
    this.missing.x = a.x + (b.x - a.x) * t;
    this.missing.y = a.y + (b.y - a.y) * t;
    this.missing.z = this.near;
    return this.missing;
  }
  private clipped(v: Point[], color: number) {
    const pts = this.clipPoints;
    let count = 0,
      prev = v[2];
    for (const cur of v) {
      if (prev.z < this.near !== cur.z < this.near)
        this.project(this.intersect(prev, cur), pts[count++]);
      if (cur.z >= this.near) this.project(cur, pts[count++]);
      prev = cur;
    }
    for (let i = 2; i < count; i++)
      this.fill(pts[0], pts[i - 1], pts[i], color);
  }
  // Rasterize a horizontal span with linearly interpolated inverse depth.
  private fill(a: Point, b: Point, c: Point, color: number) {
    if (a.y > b.y) [a, b] = [b, a];
    if (b.y > c.y) [b, c] = [c, b];
    if (a.y > b.y) [a, b] = [b, a];
    const { width, height, pixels, depth } = this.surface;
    const top = Math.max(0, Math.ceil(a.y - 0.5)),
      bottom = Math.min(height, Math.ceil(c.y - 0.5));
    if (top >= bottom) return;
    const inv = 1 / (c.y - a.y);
    for (let y = top; y < bottom; y++) {
      const cy = y + 0.5,
        upper = cy < b.y,
        from = upper ? a : b,
        to = upper ? b : c;
      const t = (cy - a.y) * inv,
        f = (cy - from.y) / (to.y - from.y);
      let x0 = a.x + t * (c.x - a.x),
        x1 = from.x + f * (to.x - from.x);
      let z0 = a.z + t * (c.z - a.z),
        z1 = from.z + f * (to.z - from.z);
      if (x0 > x1) {
        [x0, x1] = [x1, x0];
        [z0, z1] = [z1, z0];
      }
      const lo = Math.max(0, Math.ceil(x0 - 0.5)),
        hi = Math.min(width, Math.ceil(x1 - 0.5));
      if (hi <= lo) continue;
      const step = (z1 - z0) / (x1 - x0);
      let z = z0 + step * (lo + 0.5 - x0);
      for (
        let pos = y * width + lo, end = y * width + hi;
        pos < end;
        pos++, z += step
      ) {
        if (z > depth[pos]) {
          pixels[pos] = color;
          depth[pos] = z;
        }
      }
    }
  }
  private lines(o: T.Line) {
    this.prepare(o.geometry);
    const grid = o instanceof T.GridHelper,
      dashed = o.material instanceof T.LineDashedMaterial;
    const color = grid
      ? pack(204, 201, 196)
      : dashed
        ? pack(19, 98, 250)
        : pack(123, 157, 231);
    const { width, height, pixels, depth } = this.surface;
    const count = o.geometry.getAttribute("position").count;
    for (let i = 1; i < count; i += o instanceof T.LineSegments ? 2 : 1) {
      if (dashed && i % 3 === 0) continue;
      const a = this.vertices[i - 1],
        b = this.vertices[i];
      if (a.z < this.near && b.z < this.near) continue;
      const p =
        a.z < this.near
          ? this.project(this.intersect(a, b), this.clipPoints[0])
          : this.projected[i - 1];
      const q =
        b.z < this.near
          ? this.project(this.intersect(b, a), this.clipPoints[1])
          : this.projected[i];
      const dx = q.x - p.x,
        dy = q.y - p.y;
      const steps = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))),
      );
      for (let j = 0; j <= steps; j++) {
        const u = j / steps,
          x = Math.floor(p.x + dx * u),
          y = Math.floor(p.y + dy * u);
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const pos = y * width + x;
        if (depth[pos] <= p.z + (q.z - p.z) * u + 0.00004) pixels[pos] = color;
      }
    }
  }
}
