import type { Engine } from "./engine";
export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export function frame(eng: Engine, u: number, w = 1280) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = (w * 9) / 16;
  eng.render(u, canvas);
  return canvas;
}
export async function encode(
  eng: Engine,
  progress: (p: number) => void,
  signal: AbortSignal,
) {
  const w = 1280,
    h = 720,
    fps = 24;
  if (!window.VideoEncoder)
    throw Error("Cần trình duyệt có WebCodecs (Chrome hoặc Edge) và HTTPS.");
  const options = { width: w, height: h, bitrate: 4e6, framerate: fps };
  const config = { ...options, codec: "avc1.42001f" };
  const mp4 = (await VideoEncoder.isConfigSupported(config)).supported;
  if (!mp4) config.codec = "vp09.00.10.08";
  if (!(await VideoEncoder.isConfigSupported(config)).supported)
    throw Error("Máy không có bộ mã hóa tương thích.");
  const mux = await (async () => {
    if (mp4) {
      const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
      return new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: "avc", width: w, height: h },
        fastStart: "in-memory",
      });
    }
    const { Muxer, ArrayBufferTarget } = await import("webm-muxer");
    return new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: "V_VP9", width: w, height: h },
    });
  })();
  let error: unknown;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => mux.addVideoChunk(chunk, metadata),
    error: (e) => {
      error = e;
    },
  });
  const total = Math.round(eng.shot!.duration * fps);
  try {
    encoder.configure(config);
    eng.record(true);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    for (let i = 0; i < total; i++) {
      if (signal.aborted) return;
      if (error) throw error;
      eng.render(i / total, c);
      const video = new VideoFrame(c, {
        timestamp: Math.round((1e6 * i) / fps),
        duration: Math.round(1e6 / fps),
      });
      encoder.encode(video, { keyFrame: i % 48 === 0 });
      video.close();
      progress((i + 1) / total);
      if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0));
      if (encoder.encodeQueueSize > 6) await encoder.flush();
    }
    await encoder.flush();
    if (error) throw error;
    mux.finalize();
    const ext = mp4 ? "mp4" : "webm";
    if (!signal.aborted)
      download(
        new Blob([mux.target.buffer], { type: "video/" + ext }),
        eng.shot!.name + "." + ext,
      );
  } finally {
    eng.record(false);
    if (encoder.state !== "closed") encoder.close();
  }
}
