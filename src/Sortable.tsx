import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
// Ingedrukt houden (350 ms) = slepen; horizontaal vegen = verwijderactie tonen.
type Drag = { id: string; from: number; dy: number; heights: number[] };
export function Sortable<T extends { id: string }>({
  items,
  render,
  onMove,
  onSwipe,
  swipeLabel = "Verwijderen",
  canDrag = () => true,
}: {
  items: T[];
  render: (item: T) => ReactNode;
  onMove: (from: number, to: number) => void;
  onSwipe?: (item: T) => void;
  swipeLabel?: string;
  canDrag?: (item: T) => boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null),
    [open, setOpen] = useState<string | null>(null),
    [swipe, setSwipe] = useState<{ id: string; dx: number } | null>(null);
  const g = useRef<{
    id: string;
    x: number;
    y: number;
    timer?: ReturnType<typeof setTimeout>;
    mode?: "drag" | "swipe";
    el?: Element;
    pid?: number;
    mouse?: boolean;
    start?: () => void;
  } | null>(null);
  const suppress = useRef(false);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  useEffect(() => {
    const el = list.current!;
    // Niet-passief zodat de pagina niet scrolt tijdens slepen/vegen.
    const block = (e: TouchEvent) => {
      if (g.current?.mode) e.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);
  const target = (d: Drag) => {
    let to = d.from,
      acc = 0;
    if (d.dy > 0)
      for (let i = d.from + 1; i < d.heights.length; i++) {
        acc += d.heights[i];
        if (d.dy > acc - d.heights[i] / 2) to = i;
      }
    else
      for (let i = d.from - 1; i >= 0; i--) {
        acc -= d.heights[i];
        if (d.dy < acc + d.heights[i] / 2) to = i;
      }
    return to;
  };
  function end() {
    const s = g.current;
    clearTimeout(s?.timer);
    const d = dragRef.current;
    if (d) {
      const to = target(d);
      if (to !== d.from) onMove(d.from, to);
    }
    if (s?.mode) {
      suppress.current = true;
      setTimeout(() => (suppress.current = false), 50);
    }
    if (s?.mode === "swipe" && swipe) setOpen(swipe.dx < -60 ? s.id : null);
    g.current = null;
    setDrag(null);
    setSwipe(null);
  }
  const to = drag ? target(drag) : -1;
  return (
    <div className="sortable" ref={list}>
      {items.map((item, i) => {
        let y = 0;
        if (drag) {
          if (item.id === drag.id) y = drag.dy;
          else if (drag.from < i && i <= to) y = -drag.heights[drag.from];
          else if (to <= i && i < drag.from) y = drag.heights[drag.from];
        }
        const dx =
          swipe?.id === item.id ? swipe.dx : open === item.id ? -96 : 0;
        return (
          <div
            key={item.id}
            className={`sortable-item ${drag?.id === item.id ? "dragging" : ""}`}
            style={y ? { transform: `translateY(${y}px)` } : undefined}
          >
            {onSwipe && (dx < 0 || open === item.id) && (
              <button
                className="swipe-action"
                onClick={() => {
                  setOpen(null);
                  onSwipe(item);
                }}
              >
                {swipeLabel}
              </button>
            )}
            <div
              className="sortable-content"
              style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                if (e.button !== 0 || (e.target as Element).closest("input,textarea,select")) return;
                if (open && open !== item.id) setOpen(null);
                const s = {
                  id: item.id,
                  x: e.clientX,
                  y: e.clientY,
                  el: e.currentTarget,
                  pid: e.pointerId,
                } as NonNullable<typeof g.current>;
                g.current = s;
                s.mouse = e.pointerType === "mouse";
                s.start = () => {
                    if (g.current !== s || s.mode) return;
                    s.mode = "drag";
                    navigator.vibrate?.(12);
                    try {
                      s.el!.setPointerCapture(s.pid!);
                    } catch {}
                    const heights = [...list.current!.children].map(
                      (c) => c.getBoundingClientRect().height,
                    );
                    setOpen(null);
                    setDrag({ id: item.id, from: i, dy: 0, heights });
                };
                // Telefoon: vasthouden; pc: direct klikken en slepen.
                if (canDrag(item) && !s.mouse) s.timer = setTimeout(s.start, 350);
              }}
              onPointerMove={(e) => {
                const s = g.current;
                if (!s || s.id !== item.id) return;
                const dx = e.clientX - s.x,
                  dy = e.clientY - s.y;
                if (s.mode === "drag") {
                  setDrag((d) => d && { ...d, dy });
                  return;
                }
                if (s.mouse && !s.mode && Math.abs(dy) > 5 && canDrag(item)) {
                  s.start!();
                  return;
                }
                if (!s.mode && Math.abs(dy) > 8) {
                  clearTimeout(s.timer);
                  g.current = null;
                  return;
                }
                if (onSwipe && !s.mouse && !s.mode && Math.abs(dx) > 10) {
                  clearTimeout(s.timer);
                  s.mode = "swipe";
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                }
                if (s.mode === "swipe")
                  setSwipe({
                    id: item.id,
                    dx: Math.min(0, Math.max(-140, dx + (open === item.id ? -96 : 0))),
                  });
              }}
              onPointerUp={end}
              onPointerCancel={end}
              onClickCapture={(e) => {
                if (suppress.current || open === item.id) {
                  e.stopPropagation();
                  e.preventDefault();
                  setOpen(null);
                }
              }}
            >
              {render(item)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function reorder<T>(list: T[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
