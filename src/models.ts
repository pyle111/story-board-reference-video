import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Actor, Part, V } from "./model";
const cache = new Map<string, T.BufferGeometry>();
const material = new Map<string, T.Material>();
function geometry(key: string, create: () => T.BufferGeometry) {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key)!;
}
function mesh(
  g: T.Object3D,
  geo: T.BufferGeometry,
  c: string,
  x: number,
  y: number,
  z: number,
) {
  if (!material.has(c))
    material.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.83 }));
  const m = new T.Mesh(geo, material.get(c));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
export function box(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const geo = r
    ? geometry(
        [w, h, d, r].join("/"),
        () => new RoundedBoxGeometry(w, h, d, 2, r),
      )
    : geometry("cube", () => new T.BoxGeometry());
  const m = mesh(g, geo, c, x, y, z);
  if (!r) m.scale.set(w, h, d);
  return m;
}
function ball(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
  low = false,
) {
  const m = mesh(
    g,
    low
      ? geometry("ico", () => new T.DodecahedronGeometry(1, 1))
      : geometry("ball", () => new T.SphereGeometry(1, 20, 14)),
    c,
    x,
    y,
    z,
  );
  m.scale.set(w, h, d);
  return m;
}
function tube(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
) {
  const m = mesh(
    g,
    geometry("tube", () => new T.CylinderGeometry(1, 1, 1, 24)),
    c,
    x,
    y,
    z,
  );
  m.scale.set(r, h, r);
  return m;
}
function limb(g: T.Object3D, c: string, a: V, b: V, r: number) {
  const v = new T.Vector3(...a),
    delta = new T.Vector3(...b).sub(v);
  const m = ball(g, c, 0, 0, 0, r, delta.length() / 2 + r * 0.6, r);
  m.position.copy(v.addScaledVector(delta, 0.5));
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
}
function person(g: T.Group, c: string) {
  ball(g, c, 0, 1.69, 0.03, 0.148, 0.194, 0.165);
  tube(g, c, 0, 1.48, 0, 0.077, 0.17);
  ball(g, c, 0, 1.285, 0, 0.235, 0.253, 0.143);
  ball(g, c, 0, 1.095, 0, 0.168, 0.211, 0.123);
  ball(g, c, 0, 0.932, 0, 0.195, 0.15, 0.14);
  for (const sign of [-1, 1]) {
    const ankle: V = [0.137 * sign, 0.092, 0.14 * sign],
      knee: V = [sign * 0.115, 0.52, 0.055 + 0.07 * sign];
    limb(g, c, [0.099 * sign, 0.93, 0], knee, 0.104);
    limb(g, c, knee, ankle, 0.076);
    ball(g, c, ...knee, 0.079);
    box(g, c, ankle[0], 0.06, ankle[2] + 0.045, 0.145, 0.116, 0.269, 0.05);
    const elbow: V = [0.3 * sign, 1.065, -0.04 - 0.088 * sign],
      hand: V = [0.345 * sign, 0.755, 0.04 - 0.17 * sign];
    ball(g, c, 0.213 * sign, 1.378, 0, 0.087, 0.091, 0.09);
    limb(g, c, [0.213 * sign, 1.39, 0], elbow, 0.079);
    limb(g, c, elbow, hand, 0.059);
    ball(g, c, ...hand, 0.053, 0.097, 0.058);
  }
}
function tree(
  g: T.Object3D,
  x: number,
  z: number,
  h: number,
  c: string,
  slim = false,
) {
  tube(g, "#88684b", x, h * 0.27, z, h * 0.027, h * 0.54);
  const width = h * (slim ? 0.118 : 0.315);
  ball(
    g,
    c,
    x,
    h * 0.66,
    z,
    width,
    h * (slim ? 0.46 : 0.35),
    width,
    true,
  ).rotation.y = x;
  if (!slim)
    ball(
      g,
      c,
      x + h * 0.155,
      h * 0.64,
      z + 0.18,
      width * 0.79,
      h * 0.275,
      width * 0.84,
      true,
    );
}
export function partModel(part: Part) {
  const g = new T.Group(),
    c = part.color;
  if (part.kind === "sphere") ball(g, c, 0, 0, 0, 0.5);
  else if (part.kind === "cylinder") tube(g, c, 0, 0, 0, 0.5, 1);
  else box(g, c, 0, 0, 0, 1, 1, 1, 0.026);
  g.position.set(...part.pos);
  g.scale.set(...part.size);
  g.rotation.y = T.MathUtils.degToRad(part.yaw);
  return g;
}
export function model(a: Actor) {
  const g = new T.Group(),
    c = a.color;
  if (a.parts) {
    for (const part of a.parts) g.add(partModel(part));
    const b = new T.Box3().setFromObject(g),
      center = b.getCenter(new T.Vector3());
    for (const child of g.children)
      child.position.sub(new T.Vector3(center.x, b.min.y, center.z));
  } else if (a.kind === "person") person(g, c);
  else if (a.kind === "tree") tree(g, 0, 0, 3.7, c);
  else if (a.kind === "car") {
    box(g, c, 0, 0.58, 0, 1.85, 0.69, 3.95, 0.17);
    box(g, "#43556a", 0, 1.03, -0.15, 1.6, 0.7, 2.16, 0.22);
    box(g, c, 0, 1.388, -0.15, 1.37, 0.08, 1.84, 0.04);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        tube(g, "#283040", i * 0.89, 0.34, j * 1.27, 0.34, 0.22).rotation.z =
          Math.PI / 2;
        tube(g, "#93a0ae", i * 1.01, 0.34, j * 1.27, 0.18, 0.024).rotation.z =
          Math.PI / 2;
      }
      box(g, "#fff2bd", i * 0.58, 0.66, 1.976, 0.42, 0.17, 0.03);
    }
  } else if (a.kind === "dog") {
    ball(g, c, 0, 0.4, 0, 0.148, 0.168, 0.339);
    ball(g, c, 0, 0.59, 0.32, 0.178, 0.18, 0.158);
    box(g, "#f5d5a4", 0, 0.54, 0.464, 0.19, 0.115, 0.15, 0.04);
    ball(g, "#30292a", 0, 0.56, 0.54, 0.04, 0.032, 0.03);
    for (const i of [-1, 1]) {
      ball(g, "#50321e", 0.145 * i, 0.57, 0.305, 0.058, 0.12, 0.093);
      ball(g, "#30292a", i * 0.074, 0.634, 0.456, 0.018);
      for (const j of [-1, 1])
        limb(
          g,
          c,
          [0.085 * i, 0.39, 0.2 * j],
          [0.098 * i, 0.029, 0.235 * j],
          0.055,
        );
    }
    limb(g, c, [0, 0.4, -0.26], [0, 0.66, -0.5], 0.045);
  } else if (a.kind === "camera") {
    box(g, "#29394e", 0, 0, 0, 0.56, 0.39, 0.4, 0.05);
    tube(g, "#35465a", 0, 0, -0.26, 0.16, 0.22).rotation.x = Math.PI / 2;
    box(g, "#6e9af5", 0, 0, 0.208, 0.39, 0.26, 0.015);
  } else
    g.add(
      partModel({
        pos: [0, 0.5, 0],
        size: [1, 1, 1],
        color: c,
        kind: a.kind,
        yaw: 0,
      }),
    );
  return g;
}
function arch(g: T.Group, x: number, z: number, c: string) {
  const shape = new T.Shape();
  shape.moveTo(-1.5, 0);
  shape.lineTo(-1.5, 4.5);
  shape.lineTo(1.5, 4.5);
  shape.lineTo(1.5, 0);
  shape.lineTo(1.04, 0);
  shape.lineTo(1.04, 2.05);
  shape.absarc(0, 2.05, 1.04, 0, Math.PI, false);
  shape.lineTo(-1.04, 0);
  shape.closePath();
  const geo = geometry(
    "arch",
    () => new T.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: false }),
  );
  mesh(g, geo, c, x, 0, z);
}
export function environment(type: string) {
  const g = new T.Group();
  box(g, "#e3dfd5", 0, -0.102, 0, 140, 0.2, 140).castShadow = false;
  if (type === "empty") return g;
  const cream = "#f7eee0",
    sand = "#e2c5a4",
    white = "#f5f4ef";
  for (let i = -9; i <= 9; i++) {
    const height = 3 + Math.sin(i * 342) * 2.3 + Math.cos(i * 13);
    box(
      g,
      "#d4dce0",
      i * 4,
      height / 2,
      -22 + Math.sin(i) * 3,
      3.98,
      height,
      5,
    );
  }
  for (let i = 0; i < 4; i++) arch(g, -8.6 + i * 3, -6.8, cream);
  box(g, cream, -4.1, 4.51, -7.92, 12.24, 0.22, 4.1);
  box(g, sand, -4.1, 2.2, -10, 12, 4.5, 0.32);
  box(g, "#e3ae84", -7.42, 4.9, -8.1, 5.1, 2.65, 4);
  box(g, cream, -7.42, 6.28, -8.1, 5.24, 0.18, 4.12);
  for (let i = 0; i < 4; i++)
    box(g, "#676c76", -8.92 + i, 5.32, -6.084, 0.38, 0.9, 0.04);
  box(g, white, 7, 1.42, -7.8, 6.4, 2.84, 4.4);
  box(g, "#d7c8b3", 8.5, 2.1, -10, 4, 5.45, 4);
  for (let i = 0; i < 12; i++)
    box(
      g,
      cream,
      3.02,
      0.114 * (i + 1),
      -3.6 - i * 0.29,
      1.97,
      0.228 * (i + 1),
      0.31,
    );
  box(g, sand, 10.4, 1, -2, 2, 2, 13);
  box(g, cream, -10, 1, 0, 2, 2, 10);
  for (const [x, z, h] of [
    [-6.4, -1.35, 4.4],
    [6.25, -2.85, 4.85],
    [8.8, 3.6, 3.9],
    [-7.8, 5, 3.8],
  ]) {
    box(g, white, x, 0.27, z, 2.65, 0.55, 2, 0.085);
    box(g, "#98af76", x, 0.56, z, 2.42, 0.07, 1.76);
    tree(g, x, z, h, x > 0 ? "#84a869" : "#91b477");
    for (let i = -1; i < 2; i++)
      ball(g, "#789b61", x + i * 0.7, 0.75, z + 0.53, 0.48, 0.34, 0.36, true);
  }
  for (const x of [-8, 1.52, 5, 6.3, 7.7])
    tree(g, x, -5.42, x > 4 ? 4.4 : 3.65, "#577953", true);
  for (const x of [-4.6, 5.4]) {
    const b = new T.Group();
    b.position.set(x, 0, x < 0 ? -2.3 : -0.5);
    g.add(b);
    for (const j of [-0.78, 0.78])
      box(b, "#62707a", j, 0.2, 0, 0.11, 0.4, 0.51);
    for (let i = 0; i < 4; i++)
      box(b, "#bd8558", 0, 0.437, 0.2 - i * 0.14, 2.17, 0.075, 0.124);
    for (let i = 0; i < 2; i++)
      box(b, "#bf906b", 0, 0.631 + i * 0.171, -0.247, 2.17, 0.14, 0.064);
  }
  return g;
}
