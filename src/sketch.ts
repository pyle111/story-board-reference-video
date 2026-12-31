import { useRef, useState } from "react";
import type { Actor } from "./model";

type Snapshot = { actor: Actor; point: number };
type Sketch = Snapshot & {
  extend: boolean;
  past: Snapshot[];
  future: Snapshot[];
};

// A draft is one project edit on Apply. While drawing, undo only touches
// this draft, and a continuous pointer gesture creates one checkpoint.
export function useSketch() {
  const [draft, render] = useState<Sketch | null>(null);
  const latest = useRef<Sketch | null>(null);
  function show(next: Sketch | null) {
    latest.current = next;
    render(next);
  }
  function start(actor: Actor, extend: boolean) {
    show({
      actor: extend ? actor : { ...actor, path: [], midHeight: undefined },
      point: extend ? actor.path.length - 1 : -1,
      extend,
      past: [],
      future: [],
    });
  }
  function select(point: number) {
    const d = latest.current;
    if (d) show({ ...d, point });
  }
  function change(actor: Actor, point: number, merge = false) {
    const d = latest.current;
    if (!d) return;
    const past = merge
      ? d.past
      : [...d.past.slice(-99), { actor: d.actor, point: d.point }];
    show({ ...d, actor, point, past, future: [] });
  }
  function history(back: boolean) {
    const d = latest.current;
    if (!d) return;
    const source = back ? "past" : "future",
      target = back ? "future" : "past";
    const next = d[source].at(-1);
    if (next)
      show({
        ...d,
        ...next,
        [source]: d[source].slice(0, -1),
        [target]: [...d[target], { actor: d.actor, point: d.point }],
      });
  }
  return {
    draft,
    latest,
    start,
    select,
    change,
    history,
    cancel: () => show(null),
  };
}
export type SketchController = ReturnType<typeof useSketch>;
