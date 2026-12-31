import { useState, useRef } from "react";
import {
  UserRound,
  Dog,
  Car,
  TreeDeciduous,
  Box,
  Circle,
  Cylinder,
  Boxes,
  Camera,
  Check,
  ArrowLeft,
  Trash2,
  Copy,
  Plus,
} from "lucide-react";
import {
  type Actor,
  type Asset,
  type Part,
  type V,
  shapes,
  colors,
  actor,
  uid,
} from "./model";
import { Engine } from "./engine";
import { Stage } from "./Stage";
export const icons: Record<string, typeof Box> = {
  person: UserRound,
  dog: Dog,
  car: Car,
  tree: TreeDeciduous,
  box: Box,
  cylinder: Cylinder,
  sphere: Circle,
  custom: Boxes,
  camera: Camera,
};
export function Num({
  value,
  onChange,
  label = "",
  min = -100,
  max = 100,
  step = 0.1,
}: {
  value: number;
  onChange: (n: number) => void;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [str, set] = useState<string | null>(null);
  return (
    <label className="num">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={str ?? +value.toFixed(2)}
        onChange={(e) => {
          set(e.target.value);
          if (
            e.target.value !== "" &&
            e.target.valueAsNumber >= min &&
            e.target.valueAsNumber <= max
          )
            onChange(e.target.valueAsNumber);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={() => set(null)}
      />
    </label>
  );
}
export function XYZ({
  value,
  change,
  min,
}: {
  value: V;
  change: (v: V) => void;
  min?: number;
}) {
  return (
    <div className="triple">
      {value.map((n, i) => (
        <Num
          key={i}
          value={n}
          label={"XYZ"[i]}
          min={min}
          onChange={(m) => {
            const v = [...value] as V;
            v[i] = m;
            change(v);
          }}
        />
      ))}
    </div>
  );
}
export function Palette({
  value,
  change,
}: {
  value: string;
  change: (c: string) => void;
}) {
  return (
    <div className="palette">
      {colors.map((c) => (
        <button
          key={c}
          title={c}
          className={c === value ? "picked" : ""}
          style={{ background: c }}
          onClick={() => change(c)}
        >
          {c === value && <Check />}
        </button>
      ))}
      <input
        type="color"
        aria-label="Màu tùy chỉnh"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  );
}
export function Builder({
  cancel,
  save,
  source,
}: {
  cancel: () => void;
  save: (a: Asset) => void;
  source?: Asset;
}) {
  const [parts, setParts] = useState<Part[]>(
    source?.parts ?? [
      {
        kind: "box",
        color: colors[0],
        pos: [0, 0.5, 0],
        size: [1, 1, 1],
        yaw: 0,
      },
    ],
  );
  const [index, pick] = useState(0),
    [name, setName] = useState(source ? source.name + " (bản sao)" : "Mẫu mới");
  const engine = useRef<Engine | null>(null),
    part = parts[index];
  function edit(p: Partial<Part>) {
    setParts(parts.map((v, i) => (i === index ? { ...v, ...p } : v)));
  }
  function add(p: Part) {
    pick(parts.length);
    setParts([...parts, p]);
  }
  const actors = parts.map((p, i) => ({
    ...actor("custom", shapes[p.kind], p.color, [
      [p.pos[0], p.pos[1] - p.size[1] / 2, p.pos[2]],
    ]),
    id: "p" + i,
    parts: [{ ...p, pos: [0, 0, 0] as V }],
  }));
  return (
    <main className="builder">
      <header>
        <button onClick={cancel}>
          <ArrowLeft /> Trở về
        </button>
        <i />
        <h2>
          <Boxes /> Ghép khối
        </h2>
        <input
          className="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="grow" />
        <button
          className="primary"
          disabled={!name.trim()}
          onClick={() => save({ id: uid(), name: name.trim(), parts })}
        >
          <Check /> Lưu vào thư viện
        </button>
      </header>
      <div className="layout">
        <aside>
          <h3>Thêm khối</h3>
          <div className="library">
            {["box", "sphere", "cylinder"].map((k) => {
              const Icon = icons[k];
              return (
                <button
                  key={k}
                  onClick={() =>
                    add({
                      kind: k,
                      pos: [parts.length * 0.5, 1, 0],
                      size: [1, 1, 1],
                      yaw: 0,
                      color: colors[parts.length % colors.length],
                    })
                  }
                >
                  <Icon />
                  {shapes[k]}
                </button>
              );
            })}
          </div>
          <hr />
          <h3>Thành phần ({parts.length})</h3>
          {parts.map((p, i) => (
            <button
              key={i}
              className={"row " + (i === index ? "selected" : "")}
              onClick={() => pick(i)}
            >
              <span className="dot" style={{ background: p.color }} />
              {shapes[p.kind]} {i + 1}
            </button>
          ))}
        </aside>
        <Stage
          engine={engine}
          builder
          time={0}
          shot={{
            id: "build",
            name,
            duration: 1,
            actors,
            camera: {
              ...actor("camera", "Cam", "#000000", [[3, 3, 3]]),
              id: "cam",
              hidden: true,
            },
            target: "",
            next: "",
            change: 0.5,
            fov: 45,
            environment: "empty",
          }}
          selected={actors[index]}
          select={(id) => pick(+id.slice(1))}
          change={(a: Actor) => {
            const i = +a.id.slice(1);
            setParts(
              parts.map((p, j) =>
                j === i
                  ? { ...p, pos: [a.path[0][0], p.pos[1], a.path[0][2]] }
                  : p,
              ),
            );
          }}
          stop={() => {}}
          drawing={false}
          setDrawing={() => {}}
        />
        <aside>
          <h3>Chỉnh khối {index + 1}</h3>
          <label>Vị trí tâm (m)</label>
          <XYZ value={part.pos} change={(pos) => edit({ pos })} />
          <label>Kích thước (m)</label>
          <XYZ value={part.size} min={0.05} change={(size) => edit({ size })} />
          <label>Xoay ngang (°)</label>
          <Num
            min={-360}
            max={360}
            value={part.yaw}
            onChange={(yaw) => edit({ yaw })}
          />
          <label>Màu sắc</label>
          <Palette value={part.color} change={(color) => edit({ color })} />
          <hr />
          <button
            onClick={() =>
              add({
                ...part,
                pos: [part.pos[0] + 0.5, part.pos[1], part.pos[2]],
              })
            }
          >
            <Copy />
            Nhân đôi
          </button>
          <button
            disabled={parts.length === 1}
            onClick={() => {
              pick(0);
              setParts(parts.filter((_, i) => i !== index));
            }}
          >
            <Trash2 /> Xóa khối
          </button>
          <p>
            Sau khi lưu, bạn có thể thêm cả mẫu vào cảnh dưới dạng một đối tượng
            duy nhất.
          </p>
        </aside>
      </div>
    </main>
  );
}
