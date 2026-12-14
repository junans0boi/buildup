"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BLOCK_MAX, BLOCK_MIN, DEFAULT_ZONES, cellRect, cellsOnSegment, contentRect, dabs, moveZone, parseZones, resizeZone, toPx, zoneAt,
  type Rect, type Zone,
} from "@/lib/fun/pack";

const ZONES_KEY = "buildup.pack.zones.v2";
const COVER_KEY = "buildup.pack.cover.v1";

type Mode = "block" | "brush" | "zone";
type Src = { kind: "video"; stream: MediaStream } | { kind: "image"; url: string } | null;
type Pt = { x: number; y: number };

const read = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};

/** 덮개 그림. 같은 크기면 늘 같은 그림이라 일부만 다시 덮어도 이음매가 맞는다. */
function paintCover(ctx: CanvasRenderingContext2D, w: number, h: number, img: HTMLImageElement | null) {
  if (img) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#0D1420");
  g.addColorStop(1, "#1D2A3B");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(255,178,63,.07)";
  ctx.lineWidth = 26;
  ctx.beginPath();
  for (let x = -h; x < w; x += 84) {
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
  }
  ctx.stroke();
  const u = Math.min(w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFB23F";
  ctx.font = `800 ${Math.round(u * 0.13)}px sans-serif`;
  ctx.fillText("BUILD UP", w / 2, h / 2 - u * 0.04);
  ctx.fillStyle = "rgba(242,245,247,.75)";
  ctx.font = `700 ${Math.round(u * 0.04)}px sans-serif`;
  ctx.fillText("두근두근 팩 개봉", w / 2, h / 2 + u * 0.08);
}

export default function PackCover() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const coverImg = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ open: boolean; start: Pt; last: Pt; moved: boolean; zone: Rect | null } | null>(null);
  const edit = useRef<{ id: string; kind: "move" | "size"; x: number; y: number; orig: Zone } | null>(null);

  const [src, setSrc] = useState<Src>(null);
  const [media, setMedia] = useState<[number, number]>([0, 0]);
  const [stage, setStage] = useState<[number, number]>([0, 0]);
  const [mode, setMode] = useState<Mode>("block");
  const [size, setSize] = useState(64);
  const [guide, setGuide] = useState(false);
  const [editing, setEditing] = useState(false);
  const [zones, setZones] = useState<Zone[]>(() => parseZones(read(ZONES_KEY)));
  const [cover, setCover] = useState<string | null>(() => read(COVER_KEY));
  const [peek, setPeek] = useState(false);
  const [panel, setPanel] = useState(false);
  const [msg, setMsg] = useState("");

  const rect = contentRect(stage[0], stage[1], media[0], media[1]);

  const resetCover = useCallback(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    paintCover(ctx, c.width, c.height, coverImg.current);
    ctx.restore();
  }, []);

  const revealAll = () => {
    const c = canvasRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  };

  /** path 부분을 열거나(open) 다시 덮는다. clip이 있으면 그 사각형 안에서만. */
  function apply(path: Path2D, open: boolean, clip?: Rect | null) {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();
    }
    if (open) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fill(path);
    } else {
      ctx.clip(path);
      paintCover(ctx, c.width, c.height, coverImg.current);
    }
    ctx.restore();
  }

  const openZone = (z: Zone, open = true) => {
    const p = toPx(z, rect);
    const path = new Path2D();
    path.rect(p.x, p.y, p.w, p.h);
    apply(path, open);
  };

  // 무대 크기 추적.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStage([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 캔버스를 무대 크기에 맞춘다. 처음엔 전부 덮고, 이후엔 연 자리를 늘려서 유지.
  const sized = useRef(false);
  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !stage[0] || !stage[1]) return;
    if (!sized.current) {
      sized.current = true;
      c.width = stage[0];
      c.height = stage[1];
      resetCover();
      return;
    }
    // shortcut: 무대 비율이 바뀌면 연 자리가 조금 늘어진다. 거슬리면 R로 다시 덮기.
    const tmp = document.createElement("canvas");
    tmp.width = c.width;
    tmp.height = c.height;
    tmp.getContext("2d")?.drawImage(c, 0, 0);
    c.width = stage[0];
    c.height = stage[1];
    ctx.drawImage(tmp, 0, 0, c.width, c.height);
  }, [stage, resetCover]);

  // 덮개 이미지가 바뀌면 그 그림으로 다시 덮는다.
  useEffect(() => {
    if (!cover) {
      coverImg.current = null;
      resetCover();
      return;
    }
    const img = new Image();
    img.onload = () => {
      coverImg.current = img;
      resetCover();
    };
    img.src = cover;
  }, [cover, resetCover]);

  useEffect(() => {
    try { localStorage.setItem(ZONES_KEY, JSON.stringify(zones.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })))); } catch { /* 저장 못 해도 이번엔 쓴다 */ }
  }, [zones]);

  // 화면 공유 연결·정리.
  useEffect(() => {
    if (src?.kind === "video" && videoRef.current) videoRef.current.srcObject = src.stream;
    return () => {
      if (src?.kind === "video") src.stream.getTracks().forEach((t) => t.stop());
      if (src?.kind === "image") URL.revokeObjectURL(src.url);
    };
  }, [src]);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen().catch(() => setMsg("이 브라우저는 전체 화면을 못 써요."));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest("input, textarea, select");
      if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const k = e.key.toLowerCase();
      if (k === "r") resetCover();
      else if (k === "g") setGuide((g) => !g);
      else if (k === "f") toggleFull();
      else if (k === "escape") {
        setPanel(false);
        setEditing(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetCover, toggleFull]);

  async function pickScreen() {
    setMsg("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      stream.getVideoTracks()[0]?.addEventListener("ended", () => setSrc((s) => (s?.kind === "video" && s.stream === stream ? null : s)));
      setMedia([0, 0]);
      setSrc({ kind: "video", stream });
    } catch {
      setMsg("화면 선택을 취소했거나 이 브라우저가 화면 공유를 지원하지 않아요. 스크린샷 선택은 쓸 수 있어요.");
    }
  }

  function pickShot(f: File | undefined) {
    if (!f) return;
    setMedia([0, 0]);
    setSrc({ kind: "image", url: URL.createObjectURL(f) });
  }

  function pickCover(f: File | undefined) {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      // 저장 용량 때문에 긴 변 1920px 이하 JPEG로 줄인다.
      const s = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const data = c.toDataURL("image/jpeg", 0.85);
      try {
        localStorage.setItem(COVER_KEY, data);
        setMsg("");
      } catch {
        setMsg("이미지가 커서 브라우저에 저장하지 못했어요. 이번 방문에만 쓰여요.");
      }
      setCover(data);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setMsg("이미지를 읽지 못했어요.");
    };
    img.src = url;
  }

  function defaultCover() {
    try { localStorage.removeItem(COVER_KEY); } catch { /* 없으면 그만 */ }
    setCover(null);
  }

  function point(e: React.PointerEvent<HTMLCanvasElement>): Pt {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - b.left) * e.currentTarget.width) / b.width, y: ((e.clientY - b.top) * e.currentTarget.height) / b.height };
  }

  function stroke(a: Pt, b: Pt, open: boolean, clip: Rect | null) {
    const path = new Path2D();
    if (mode === "block") {
      for (const { col, row } of cellsOnSegment(a.x, a.y, b.x, b.y, size)) {
        const r = cellRect(col, row, size);
        path.rect(r.x, r.y, r.w, r.h);
      }
    } else {
      const rad = (mode === "zone" ? size / 2.5 : size / 2);
      for (const p of dabs(a.x, a.y, b.x, b.y, rad / 2)) {
        path.moveTo(p.x + rad, p.y);
        path.arc(p.x, p.y, rad, 0, Math.PI * 2);
      }
    }
    apply(path, open, clip);
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 && e.button !== 2) return;
    const p = point(e);
    const z = mode === "zone" ? zoneAt(zones, rect, p.x, p.y) : null;
    if (mode === "zone" && !z) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = { open: e.button === 0, start: p, last: p, moved: false, zone: z ? toPx(z, rect) : null };
    drag.current = d;
    if (mode !== "zone") stroke(p, p, d.open, null);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > 6) {
      d.moved = true;
      if (mode === "zone") d.last = d.start;
    }
    if (mode === "zone" && !d.moved) return;
    stroke(d.last, p, d.open, d.zone);
    d.last = p;
  }

  function up() {
    const d = drag.current;
    drag.current = null;
    // 구획 모드에서 끌지 않고 누르기만 하면 그 칸을 한 번에 연다(오른쪽은 다시 덮기).
    if (d?.zone && !d.moved) {
      const path = new Path2D();
      path.rect(d.zone.x, d.zone.y, d.zone.w, d.zone.h);
      apply(path, d.open);
    }
  }

  function editDown(e: React.PointerEvent, z: Zone, kind: "move" | "size") {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    edit.current = { id: z.id, kind, x: e.clientX, y: e.clientY, orig: z };
  }

  function editMove(e: React.PointerEvent) {
    const d = edit.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const next = d.kind === "move" ? moveZone(d.orig, dx, dy, rect) : resizeZone(d.orig, dx, dy, rect);
    setZones((zs) => zs.map((z) => (z.id === d.id ? next : z)));
  }

  const showZones = guide || editing;
  const hold = { onPointerDown: () => setPeek(true), onPointerUp: () => setPeek(false), onPointerLeave: () => setPeek(false), onPointerCancel: () => setPeek(false) };
  const fab = "btn bg-night/85 border-rule text-chalk text-sm min-h-10 px-3 hover:border-amber";
  const seg = (on: boolean) => `chip min-h-10 ${on ? "border-amber text-chalk" : ""}`;

  return (
    <div className="space-y-4">
      <div
        ref={stageRef}
        className="group relative w-full aspect-video max-h-[80dvh] bg-black overflow-hidden rounded-lg select-none"
        aria-label="팩까기 화면"
      >
        {src?.kind === "video" && (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="absolute inset-0 size-full object-contain"
            onLoadedMetadata={(e) => setMedia([e.currentTarget.videoWidth, e.currentTarget.videoHeight])}
            onResize={(e) => setMedia([e.currentTarget.videoWidth, e.currentTarget.videoHeight])}
          />
        )}
        {src?.kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element -- 사용자 파일(blob URL)이라 next/image 대상이 아님
          <img
            src={src.url}
            alt="고른 스크린샷"
            className="absolute inset-0 size-full object-contain"
            onLoad={(e) => setMedia([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
          />
        )}
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 size-full touch-none transition-opacity duration-150 ${mode === "zone" ? "cursor-pointer" : "cursor-crosshair"}`}
          style={{ opacity: peek ? 0.2 : 1 }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
        />
        {showZones && (
          <div className={`absolute inset-0 ${editing ? "" : "pointer-events-none"}`} onPointerMove={editMove} onPointerUp={() => (edit.current = null)}>
            {zones.map((z) => {
              const p = toPx(z, rect);
              return (
                <div
                  key={z.id}
                  className={`absolute border-2 ${editing ? "border-amber bg-amber/10 cursor-move touch-none" : "border-dashed border-amber/80"}`}
                  style={{ left: p.x, top: p.y, width: p.w, height: p.h }}
                  onPointerDown={editing ? (e) => editDown(e, z, "move") : undefined}
                >
                  <span className="absolute left-0 -top-4 whitespace-nowrap rounded-sm bg-night/85 px-1 text-[11px] leading-4 font-semibold text-amber">{z.label}</span>
                  {editing && (
                    <span
                      aria-hidden
                      className="absolute -right-2 -bottom-2 size-4 rounded-sm bg-amber cursor-nwse-resize"
                      onPointerDown={(e) => editDown(e, z, "size")}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!src && (
          <p className="pointer-events-none absolute inset-x-0 bottom-[14%] px-6 text-center text-sm sm:text-base font-semibold text-chalk/90 [text-shadow:0_1px_3px_#000]">
            ‘게임 화면 선택’으로 FC온라인 창을 고르거나 ‘스크린샷 선택’으로 이미지를 올리세요.
          </p>
        )}
        <div className="absolute left-1/2 bottom-3 -translate-x-1/2 flex flex-wrap justify-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button type="button" className={fab} onClick={resetCover}>다시 덮기 <kbd className="text-mute">R</kbd></button>
          <button type="button" className={fab} onClick={revealAll}>전체 공개</button>
          <button type="button" className={fab} {...hold} onKeyDown={(e) => e.key === " " && setPeek(true)} onKeyUp={() => setPeek(false)}>엿보기(누르고 있기)</button>
          <button type="button" className={fab} aria-pressed={guide} onClick={() => setGuide((g) => !g)}>가이드 <kbd className="text-mute">G</kbd></button>
          <button type="button" className={fab} onClick={toggleFull}>전체 화면 <kbd className="text-mute">F</kbd></button>
        </div>
      </div>

      <div className="box p-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-go" onClick={pickScreen}>게임 화면 선택</button>
        <label className="btn btn-ghost">
          스크린샷 선택
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickShot(e.target.files?.[0])} />
        </label>
        <span className="mx-1 h-6 w-px bg-rule" aria-hidden />
        <div role="group" aria-label="공개 방법" className="flex gap-1.5">
          {([["block", "블록"], ["brush", "브러시"], ["zone", "구획"]] as const).map(([m, l]) => (
            <button key={m} type="button" className={seg(mode === m)} aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-mute">
          크기
          <input type="range" min={BLOCK_MIN} max={BLOCK_MAX} step={8} value={size} onChange={(e) => setSize(Number(e.target.value))} className="accent-amber w-28" />
          <span className="num w-12 text-chalk">{size}px</span>
        </label>
        <button type="button" className={seg(guide)} aria-pressed={guide} onClick={() => setGuide((g) => !g)}>가이드</button>
        <button type="button" className={seg(panel)} aria-expanded={panel} onClick={() => setPanel((p) => !p)}>화면 설정</button>
      </div>

      {mode === "zone" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-mute">한 번에 열기</span>
          {zones.map((z) => (
            <button key={z.id} type="button" className="chip min-h-10" onClick={() => openZone(z)}>{z.label}</button>
          ))}
        </div>
      )}

      {msg && <p role="status" className="text-warn text-[15px]">{msg}</p>}

      {panel && (
        <section className="box p-5 space-y-4" aria-label="화면 설정">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold mr-2">덮개 이미지</span>
            <label className="btn btn-ghost">
              이미지 올리기
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickCover(e.target.files?.[0])} />
            </label>
            <button type="button" className="btn btn-ghost" onClick={defaultCover} disabled={!cover}>기본 이미지로</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold mr-2">구획</span>
            <button type="button" className={seg(editing)} aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
              {editing ? "편집 끝내기" : "위치·크기 편집"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setZones(DEFAULT_ZONES.map((z) => ({ ...z })))}>처음 위치로</button>
          </div>
          {editing && <p className="text-[15px] text-mute">칸을 끌어 옮기고, 오른쪽 아래 노란 점을 끌어 크기를 바꿔요. 위치는 이 브라우저에 저장돼요.</p>}
          <ul className="text-[15px] text-mute list-disc pl-5 space-y-1">
            <li>블록·브러시: 왼쪽 버튼으로 끌면 열리고, 오른쪽 버튼으로 끌면 다시 덮여요.</li>
            <li>구획: 칸을 한 번 누르면 그 칸이 한꺼번에 열리고, 칸 안에서 끌면 그 칸만 긁혀요. 오른쪽 버튼은 다시 덮기.</li>
            <li>단축키: R 다시 덮기, G 가이드, F 전체 화면, Esc 설정 닫기.</li>
            <li>OBS: ‘윈도우 캡처’로 이 브라우저 창을 잡거나, 전체 화면(F) 상태의 모니터를 캡처하세요. 마우스를 화면 위에 올렸을 때만 버튼이 보여요.</li>
            <li>엿보기는 덮개를 잠깐 옅게 할 뿐이라 방송에도 똑같이 비쳐요. 시청자 몰래 보는 기능은 아니에요.</li>
          </ul>
        </section>
      )}

      <p className="text-[15px] text-mute">
        게임 화면과 스크린샷은 이 브라우저 안에서만 그려지고 서버로 보내지 않아요. 덮개 이미지와 구획 위치도 이 브라우저에만 저장돼요.
      </p>
    </div>
  );
}
