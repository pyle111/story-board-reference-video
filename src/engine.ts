import { CanvasScene } from "./cpu";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  aim,
  cameraAt,
  guideIndices,
  position,
  vec,
  type Actor,
  type Shot,
  type V,
} from "./model";
import { environment, model } from "./models";

export type View = "3d" | "top" | "film";
export const take = (a: Actor, t: number) => position(a.path, t);
const blue = 0x1362fa;
export class Engine {
  readonly canvas = document.createElement("canvas");
  private readonly renderer?: T.WebGLRenderer;
  private readonly cpu?: CanvasScene;
  world = new T.Scene();
  editor = new T.PerspectiveCamera(43, 1, 0.08, 150);
  film = new T.PerspectiveCamera(43, 16 / 9, 0.06, 150);
  controls: OrbitControls;
  guides = new T.Group();
  items = new Map<string, T.Group>();
  terrain = new T.Group();
  extras = new T.Group();
  grid = new T.GridHelper(24, 24, 0x889298, 0x929ba1);
  lastShot?: Shot;
  lastTime = -1;
  shot?: Shot;
  active = "";
  view: View = "3d";
  gridOn = true;
  recording = false;
  record(on: boolean) {
    this.recording = on;
    if (!this.renderer) return;
    const r = this.renderer;
    r.setPixelRatio(on ? 1 : Math.min(window.devicePixelRatio, 1.5));
    if (on) r.setSize(1280, 720, false);
    else this.fit();
  }
  onMove = () => {};
  constructor(
    public host: HTMLDivElement,
    public preview: HTMLCanvasElement,
    public builder = false,
  ) {
    const context = this.canvas.getContext("webgl2", {
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: true,
    });
    if (context) {
      const r = (this.renderer = new T.WebGLRenderer({
        canvas: this.canvas,
        context,
        antialias: true,
        preserveDrawingBuffer: true,
      }));
      r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      r.shadowMap.enabled = true;
      r.shadowMap.autoUpdate = false;
      r.shadowMap.type = T.PCFShadowMap;
    } else {
      this.cpu = new CanvasScene();
      this.canvas.dataset.renderer = "cpu";
    }
    host.appendChild(this.canvas);
    this.world.background = new T.Color(0xbddbf7);
    this.world.fog = new T.FogExp2(0xe2effa, 0.032);
    const sun = new T.DirectionalLight(0xfff2dc, 2.22);
    sun.position.set(-7, 13, 6);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, {
      left: -13,
      right: 13,
      bottom: -13,
      top: 13,
      far: 42,
    });
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.00025;
    this.world.add(
      new T.HemisphereLight(0xfffcff, 0xcbd5ed, 1.88),
      sun,
      this.guides,
    );
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.3;
    this.grid.position.y = 0.024;
    this.guides.add(this.grid, this.extras);
    this.controls = new OrbitControls(this.editor, this.canvas);
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 32;
    this.reset();
    this.controls.addEventListener("change", () => this.onMove());
  }
  reset() {
    this.editor.position.set(
      ...((this.builder
        ? [4, 3.4, 5]
        : this.view === "top"
          ? [0, 16, 0.001]
          : [4.8, 4.7, 9.75]) as V),
    );
    this.controls.target.set(0, this.view === "top" ? 0 : 1, 0);
    this.controls.enableRotate = this.view !== "top";
    this.controls.update();
  }
  framePath(camera: Actor) {
    const bounds = new T.Box3().setFromPoints(camera.path.map(vec));
    bounds.min.y = Math.min(bounds.min.y, 0);
    bounds.max.y = Math.max(bounds.max.y, camera.midHeight ?? 0, 6);

    const center = bounds.getCenter(new T.Vector3());
    const radius = bounds.getSize(new T.Vector3()).length() * 0.5;
    const half = Math.atan(
      Math.tan(T.MathUtils.degToRad(this.editor.fov / 2)) *
        Math.min(1, this.editor.aspect),
    );
    const distance = Math.max(8, (radius + 1.2) / Math.sin(half));
    this.controls.maxDistance = Math.max(32, distance * 1.5);
    this.editor.far = Math.max(150, this.controls.maxDistance + radius + 100);
    this.editor.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.editor.position.set(0.28, 0.38, 1).setLength(distance).add(center);
    this.controls.update();
  }
  fit() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h || this.recording) return;
    if (this.renderer) this.renderer.setSize(w, h);
    else {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.editor.aspect = w / h;
    this.editor.updateProjectionMatrix();
  }
  clearExtras() {
    this.extras.traverse((o) => {
      if (o instanceof T.Line || o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.extras.clear();
  }
  private guideKey = "";
  // Thumbnail renders temporarily swap shots but must retain the editor mode.
  lifting = false;
  point = 0;
  sync(s: Shot, active: string) {
    const { lifting, point } = this;
    if (this.shot?.environment !== s.environment) {
      this.world.remove(this.terrain);
      this.terrain = environment(s.environment);
      this.world.add(this.terrain);
    }
    const actors = [...s.actors, s.camera];
    for (const [id, g] of this.items) {
      const a = actors.find((a) => a.id === id);
      if (!a || g.userData.signature !== this.signature(a)) {
        const cone = g.getObjectByName("frustum");
        if (cone instanceof T.LineSegments) {
          cone.geometry.dispose();
          cone.material.dispose();
        }
        g.removeFromParent();
        this.items.delete(id);
      }
    }
    for (const a of actors) {
      if (this.items.has(a.id)) continue;
      const g = model(a);
      g.userData = { id: a.id, signature: this.signature(a) };
      if (a === s.camera) {
        const verts: number[] = [];
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const x = i * 0.99,
              y = j * 0.56;
            verts.push(
              0,
              0,
              -0.3,
              x,
              y,
              -2.25,
              x,
              y,
              -2.25,
              -x,
              y,
              -2.25,
              x,
              y,
              -2.25,
              x,
              -y,
              -2.25,
            );
          }
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
        const cone = new T.LineSegments(
          geo,
          new T.LineBasicMaterial({
            color: blue,
            transparent: true,
            opacity: 0.42,
          }),
        );
        cone.raycast = () => {};
        cone.name = "frustum";
        g.add(cone);
        g.traverse((o) => (o.castShadow = false));
      }
      this.items.set(a.id, g);
      (a === s.camera ? this.guides : this.world).add(g);
    }
    const key = [this.view, lifting, point].join("-");
    if (s === this.shot && active === this.active && key === this.guideKey)
      return;
    this.guideKey = key;
    this.shot = s;
    this.active = active;
    this.clearExtras();
    const chosen = actors.find((a) => a.id === active && !a.hidden);
    if (!chosen) return;
    const path =
      chosen === s.camera && s.follow
        ? Array.from({ length: 20 }, (_, i) => cameraAt(s, i / 19).toArray())
        : chosen.path;
    if (path.length > 1) {
      const customCamera = chosen === s.camera && !s.follow;
      if (!customCamera) {
        const points = Array.from({ length: 91 }, (_, i) =>
          position(path, i / 90).add(new T.Vector3(0, 0.04, 0)),
        );
        const line = new T.Line(
          new T.BufferGeometry().setFromPoints(points),
          new T.LineDashedMaterial({
            color: blue,
            dashSize: 0.14,
            gapSize: 0.075,
          }),
        );
        line.computeLineDistances();
        this.extras.add(line);
      }
      const ids = guideIndices(path.length);
      for (const [i, v] of path.entries()) {
        if (
          customCamera &&
          (lifting || (path.length > 8 && i !== point && !ids.includes(i)))
        )
          continue;
        if (chosen === s.camera && s.follow) break;
        const node = new T.Mesh(
          new T.SphereGeometry(0.084),
          new T.MeshBasicMaterial({ color: blue }),
        );
        node.position.set(...v);
        if (customCamera && this.view === "top") node.position.y = 0.05;
        else node.position.y += 0.05;
        node.userData.point = i;
        this.extras.add(node);
      }
    }
    const ring = new T.Mesh(
      new T.RingGeometry(0.51, 0.54, 50),
      new T.MeshBasicMaterial({ color: blue, side: T.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.name = "ring";
    this.extras.add(ring);
  }
  signature(a: Actor) {
    return a.kind + a.color + JSON.stringify(a.parts);
  }
  render(u: number, output?: HTMLCanvasElement) {
    const s = this.shot!;
    const r = this.renderer;
    for (const a of [...s.actors, s.camera]) {
      const g = this.items.get(a.id)!;
      g.visible = !a.hidden;
      g.position.copy(a === s.camera ? cameraAt(s, u) : position(a.path, u));
      g.scale.setScalar(a.scale);
      g.rotation.y = T.MathUtils.degToRad(a.yaw);
      if (a.path.length > 1 && a.kind !== "camera") {
        const d = position(a.path, u + 0.001).sub(position(a.path, u - 0.001));
        if (d.lengthSq() > 1e-8) g.rotation.y += Math.atan2(d.x, d.z);
      }
      const ring = this.extras.getObjectByName("ring");
      if (a.id === this.active && ring) {
        ring.position.copy(g.position);
        ring.position.y += 0.024;
        ring.scale.setScalar(a.scale);
      }
    }
    const cam = this.items.get(s.camera.id)!;
    this.film.position.copy(cam.position);
    this.film.lookAt(aim(s, u));
    this.film.fov = s.fov;
    this.film.updateProjectionMatrix();
    cam.quaternion.copy(this.film.quaternion);
    const cone = cam.getObjectByName("frustum");
    if (cone) {
      const k = Math.tan((s.fov * Math.PI) / 360) * 3.5;
      cone.scale.set(0.53 * k, 0.53 * k, 0.53);
    }
    if (!r) {
      this.guides.visible = false;
      if (output || this.view === "film") {
        this.cpu!.render(this.world, this.film, output ?? this.canvas, !output);
        return;
      }
      if (!this.builder) this.cpu!.render(this.world, this.film, this.preview);
      this.guides.visible = true;
      this.grid.visible = this.gridOn;
      this.cpu!.render(this.world, this.editor, this.canvas);
      return;
    }
    if (this.lastShot !== s || this.lastTime !== u) {
      r.shadowMap.needsUpdate = true;
      this.lastShot = s;
      this.lastTime = u;
    }
    this.guides.visible = false;
    if (output) {
      if (this.recording) {
        r.render(this.world, this.film);
        output.getContext("2d")!.drawImage(r.domElement, 0, 0);
        return;
      }
      const prev = r.getSize(new T.Vector2()),
        pr = r.getPixelRatio();
      r.setPixelRatio(1);
      r.setSize(output.width, output.height, false);
      r.render(this.world, this.film);
      output.getContext("2d")!.drawImage(r.domElement, 0, 0);
      r.setPixelRatio(pr);
      r.setSize(prev.x, prev.y, false);
      return;
    }
    const { x: w, y: h } = r.getSize(new T.Vector2());
    if (this.view === "film") {
      const fw = Math.min(w, (h * 16) / 9),
        fh = (fw * 9) / 16;
      r.setClearColor(0x192134);
      r.clear();
      r.setViewport((w - fw) / 2, (h - fh) / 2, fw, fh);
      r.setScissor((w - fw) / 2, (h - fh) / 2, fw, fh);
      r.setScissorTest(true);
      r.render(this.world, this.film);
      r.setScissorTest(false);
      r.setViewport(0, 0, w, h);
      return;
    }
    if (!this.builder) {
      const pw = Math.min(w, 300, (h * 16) / 9),
        ph = (pw * 9) / 16,
        pr = r.getPixelRatio();
      r.setViewport(0, 0, pw, ph);
      r.render(this.world, this.film);
      this.preview
        .getContext("2d")!
        .drawImage(
          r.domElement,
          0,
          r.domElement.height - ph * pr,
          pw * pr,
          ph * pr,
          0,
          0,
          this.preview.width,
          this.preview.height,
        );
      r.setViewport(0, 0, w, h);
    }
    this.guides.visible = true;
    this.grid.visible = this.gridOn;
    r.render(this.world, this.editor);
  }
  ray(e: PointerEvent) {
    const b = this.host.getBoundingClientRect(),
      r = new T.Raycaster();
    r.setFromCamera(
      new T.Vector2(
        ((e.clientX - b.left) * 2) / b.width - 1,
        1 - ((e.clientY - b.top) * 2) / b.height,
      ),
      this.editor,
    );
    return r;
  }
  hit(e: PointerEvent) {
    const hits = this.ray(e).intersectObjects(
      [...this.items.values(), this.extras].filter((o) => o.visible),
      true,
    );
    for (const h of hits) {
      let o: T.Object3D | null = h.object;
      while (o) {
        if (o.userData.id || o.userData.point != null) return o.userData;
        o = o.parent;
      }
    }
  }
  ground(e: PointerEvent, height = 0) {
    const v = this.ray(e).ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), -height),
      new T.Vector3(),
    );
    return v && Math.abs(v.x) < 40 && Math.abs(v.z) < 40
      ? (v.toArray() as V)
      : null;
  }
  dispose() {
    this.controls.dispose();
    this.clearExtras();
    this.grid.dispose();
    this.world.traverse((o) => {
      if (o instanceof T.DirectionalLight) o.shadow.dispose();
    });
    this.renderer?.dispose();
    this.canvas.remove();
  }
}
