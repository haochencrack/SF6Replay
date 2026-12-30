import { useEffect, useRef } from 'react';

export type TelestratorTool = 'none' | 'pen' | 'arrow' | 'circle';

export interface Stroke {
  tool: Exclude<TelestratorTool, 'none'>;
  color: string;
  points: Array<{ x: number; y: number }>;
}

interface TelestratorOverlayProps {
  tool: TelestratorTool;
  color: string;
  strokes: Stroke[];
  onAddStroke: (stroke: Stroke) => void;
}

const LOGICAL_W = 1280;
const LOGICAL_H = 720;

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  if (s.points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const start = s.points[0];
  const end = s.points[s.points.length - 1];

  if (s.tool === 'pen') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < s.points.length; i++) {
      ctx.lineTo(s.points[i].x, s.points[i].y);
    }
    ctx.stroke();
  } else if (s.tool === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = 20;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6),
      end.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6),
      end.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  } else if (s.tool === 'circle') {
    const rx = Math.abs(end.x - start.x) / 2;
    const ry = Math.abs(end.y - start.y) / 2;
    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(4, rx), Math.max(4, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function TelestratorOverlay({
  tool,
  color,
  strokes,
  onAddStroke,
}: TelestratorOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draftRef = useRef<Stroke | null>(null);

  const redraw = (draft: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    for (const s of strokes) {
      drawStroke(ctx, s);
    }
    if (draft) {
      drawStroke(ctx, draft);
    }
  };

  useEffect(() => {
    redraw(draftRef.current);
  }, [strokes]);

  const toLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'none') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toLogicalPoint(e);
    draftRef.current = { tool, color, points: [pt, pt] };
    redraw(draftRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftRef.current) return;
    const pt = toLogicalPoint(e);
    if (draftRef.current.tool === 'pen') {
      draftRef.current.points.push(pt);
    } else {
      draftRef.current.points[1] = pt;
    }
    redraw(draftRef.current);
  };

  const handlePointerUp = () => {
    if (!draftRef.current) return;
    const finished = draftRef.current;
    draftRef.current = null;
    if (finished.points.length >= 2) {
      onAddStroke(finished);
    }
    redraw(null);
  };

  return (
    <canvas
      ref={canvasRef}
      width={LOGICAL_W}
      height={LOGICAL_H}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`absolute inset-0 z-20 h-full w-full ${
        tool === 'none' ? 'pointer-events-none' : 'cursor-crosshair touch-none'
      }`}
    />
  );
}
