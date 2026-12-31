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
import { pointTimes } from "../src/model.ts";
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
