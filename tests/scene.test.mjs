import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  placeAsset,
  parseProject,
  aim,
  cameraAt,
  preset,
  position,
  moveHeight,
  pointTimes,
  PathCurve,
  arch,
  middleOf,
  guideIndices,
  setWaypoint,
  pathCurve,
  continuation,
} from "../src/model.ts";

test("NT-05: three parts belong to one independent actor after saving and reopening", () => {
  const project = initial(),
    shot = project.shots[0];
  const asset = {
    name: "Xe",
    id: "car-1",
    parts: ["box", "sphere", "cylinder"].map((kind, i) => ({
      pos: [i, 0, 0],
      size: [1, 1, 1],
      color: "#529aee",
      yaw: 0,
      kind,
    })),
  };
  project.assets.push(asset);
  const count = shot.actors.length;
  const a = placeAsset(asset);
  assert.equal(shot.actors.length, count);
  a.path = [
    [1, 0, 1],
    [2, 0, 3],
  ];
  a.yaw = 45;
  a.scale = 1.25;
  shot.actors.push(a);
  shot.target = a.id;
  const saved = parseProject(JSON.stringify(project)).shots[0];
  assert.equal(saved.actors.length, count + 1);
  assert.deepEqual(saved.actors.at(-1), a);
  assert.equal(saved.target, a.id);
  assert.notEqual(placeAsset(asset).id, a.id);
  assert.notEqual(a.parts, asset.parts);
});
test("invalid projects cannot replace an existing scene", () => {
  assert.throws(() => parseProject('{"version":1,"shots":[]}'));
});
test("path progress is proportional to distance even on unevenly spaced segments", () => {
  const path = [
    [0, 0, 0],
    [1, 0, 0],
    [9, 0, 0],
  ];
  assert.ok(Math.abs(position(path, 0.5).x - 4.5) < 0.01);
});
test("changing look target leaves the world camera path fixed", () => {
  const s = initial().shots[0],
    pos = cameraAt(s, 1),
    original = aim(s, 1);
  s.next = s.actors[1].id;
  assert.ok(pos.equals(cameraAt(s, 1)));
  assert.ok(!aim(s, 1).equals(original));
  assert.ok(aim(s, 0).equals(aim({ ...s, next: "" }, 0)));
});
test("following behind turns with the subject, while world-relative offset stays fixed", () => {
  const s = initial().shots[0];
  s.actors[0].path = [
    [0, 0, 0],
    [0, 0, 3],
    [3, 0, 3],
  ];
  for (const mode of ["side", "behind"]) {
    const shot = { ...s, ...preset(s, mode) };
    const offset = (t) => cameraAt(shot, t).sub(position(s.actors[0].path, t));
    assert.ok(
      mode === "side"
        ? offset(0).distanceTo(offset(1)) < 0.001
        : offset(0).distanceTo(offset(1)) > 3,
    );
    const c = continuation(shot);
    assert.ok(cameraAt(c, 0).equals(cameraAt(shot, 1)));
    assert.deepEqual(c.actors[0].path, [[3, 0, 3]]);
    assert.notEqual(c.id, s.id);
  }
});
test("timeline marks match arrival at unevenly spaced points, including height", () => {
  const path = [
    [0, 1, 2],
    [0, 3, 2],
    [0, 5, 7],
    [5, 6, 8],
  ];
  const t = pointTimes(path);
  assert.ok(t[1] < 0.25);
  for (const [i, u] of t.entries())
    assert.ok(
      position(path, u)
        .toArray()
        .every((v, j) => Math.abs(v - path[i][j]) < 0.005),
    );
});

test("lifting one camera waypoint preserves the horizontal curve and the other heights", () => {
  const path = [
    [-3, 1, 1],
    [1, 1, -2],
    [2, 1, 4],
    [5, 1, 6],
  ];
  const edited = moveHeight(path, 1, 5, false);
  assert.deepEqual(edited, [path[0], [1, 5, -2], path[2], path[3]]);
  assert.equal(path[1][1], 1);
  const before = new PathCurve(path),
    after = new PathCurve(edited);
  for (let i = 0; i <= 150; i++) {
    const a = before.getPoint(i / 150),
      b = after.getPoint(i / 150);
    assert.equal(a.x, b.x);
    assert.equal(a.z, b.z);
    assert.ok(b.y >= 1 && b.y <= 5);
    if (i >= 100) assert.equal(b.y, 1);
  }
  pointTimes(edited).forEach((t, i) => {
    const actual = position(edited, t).toArray();
    assert.ok(
      actual.every((value, j) => Math.abs(value - edited[i][j]) < 1e-6),
    );
  });
});

test("raising and lowering the entire path respects limits without flattening slopes", () => {
  const path = [
    [1, 2, 3],
    [3, 5, 4],
    [8, 1, 5],
  ];
  const heights = (y) => moveHeight(path, 0, y, true).map((p) => p[1]);
  assert.deepEqual(heights(3), [3, 6, 2]);
  assert.deepEqual(heights(-1), [1, 4, 0]);
  assert.deepEqual(heights(100), [97, 100, 96]);
  assert.deepEqual(moveHeight(path, 1, -1, false)[1], [3, 0, 4]);
});

test("a vertical camera movement stays directly above its starting point", () => {
  const curve = new PathCurve([
    [0, 0, 0],
    [2, 1, 4],
    [2, 6, 4],
    [8, 6, 0],
  ]);
  for (let i = 50; i <= 100; i++) {
    const p = curve.getPoint(i / 150);
    assert.equal(p.x, 2);
    assert.equal(p.z, 4);
    assert.ok(p.y >= 1 && p.y <= 6);
  }
});

test("smooth a 41-point stroke with a spike without moving any ground point", () => {
  const shot = initial().shots[0];
  const original = shot.camera;
  original.path = Array.from({ length: 41 }, (_, i) => [
    i / 4 - 5,
    i === 16 ? 4 : 0.72,
    2 * Math.sin((i * Math.PI) / 20),
  ]);
  const smooth = arch(original, 3.5);
  assert.equal(original.path[16][1], 4);
  assert.deepEqual(guideIndices(smooth.path.length), [0, 10, 20, 30, 40]);
  const before = pathCurve(original.path),
    after = pathCurve(smooth.path, smooth.midHeight);
  let last = 0.72;
  for (let i = 0; i <= 400; i++) {
    const a = before.getPoint(i / 400),
      b = after.getPoint(i / 400);
    assert.equal(a.x, b.x);
    assert.equal(a.z, b.z);
    assert.ok(i <= 200 ? b.y >= last - 1e-8 : b.y <= last + 1e-8);
    if (i === 200) assert.ok(Math.abs(b.y - 3.5) < 1e-8);
    last = b.y;
  }
  assert.equal(last, 0.72);
  const times = pointTimes(smooth.path, smooth.midHeight);
  for (const [i, t] of times.entries()) {
    const actual = cameraAt({ ...shot, camera: smooth }, t);
    assert.ok(
      actual.toArray().every((v, j) => Math.abs(v - smooth.path[i][j]) < 1e-6),
    );
  }
});

test("height is measured halfway along the ground even with uneven points and unequal endpoints", () => {
  const project = initial(),
    shot = project.shots[0];
  shot.camera.path = [
    [0, 1, 0],
    [0.1, 3, 0],
    [0.2, 1, 0],
    [8, 2, 0],
  ];
  shot.camera = arch(shot.camera, 5);
  const mid = middleOf(shot.camera);
  assert.ok(Math.abs(mid.value[0] - 4) < 0.001);
  assert.ok(Math.abs(mid.value[1] - 5) < 1e-6);
  assert.ok(mid.time > 0.5);
  const saved = parseProject(JSON.stringify(project)).shots[0];
  assert.ok(Math.abs(cameraAt(saved, mid.time).y - 5) < 1e-6);
  assert.equal(cameraAt(saved, 0).y, 1);
  assert.equal(cameraAt(saved, 1).y, 2);
  assert.equal(continuation(saved).camera.midHeight, undefined);
  assert.equal(preset(saved, "push").camera.midHeight, undefined);
  const explicit = setWaypoint(saved.camera, 1, [0.1, 2.5, 0]);
  assert.equal(explicit.midHeight, undefined);
  assert.equal(explicit.path[1][1], 2.5);
});

test("two endpoints can form an arch or a dip with no extra waypoint", () => {
  const shot = initial().shots[0];
  shot.camera.path = [
    [0, 2, 0],
    [8, 2, 0],
  ];
  for (const height of [0, 4]) {
    shot.camera = arch(shot.camera, height);
    assert.equal(shot.camera.path.length, 2);
    assert.ok(Math.abs(cameraAt(shot, 0.5).y - height) < 1e-6);
    assert.equal(cameraAt(shot, 0).y, 2);
    assert.equal(cameraAt(shot, 1).y, 2);
  }
});
