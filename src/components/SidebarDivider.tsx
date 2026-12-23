import { useLayoutEffect, useRef, useState } from "react";

const maxWidth = 480;

export function SidebarDivider({ label, zoom, side = "left" }: { label: string; zoom: number; side?: "left" | "right" }) {
  const right = side === "right";
  const direction = right ? -1 : 1;
  const storageKey = right ? "apiwolf.railWidth" : "apiwolf.sidebarWidth";
  const property = right ? "--rail-width" : "--sidebar-width";
  const minWidth = right ? 250 : 210;
  const divider = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const handle = divider.current!;
    const sidebar = handle.parentElement!;
    const update = () => handle.setAttribute("aria-valuenow", String(sidebar.offsetWidth));
    const observer = new ResizeObserver(update);
    observer.observe(sidebar);
    update();
    return () => observer.disconnect();
  }, []);
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const [width, setWidth] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      return saved >= minWidth && saved <= maxWidth ? saved : null;
    } catch { return null; }
  });

  useLayoutEffect(() => {
    const app = divider.current!.closest<HTMLElement>(".app")!;
    if (width === null) app.style.removeProperty(property);
    else app.style.setProperty(property, width + "px");
  }, [width, property]);

  function save(value: number | null) {
    try {
      if (value === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(value));
    } catch { /* Resizing still works without local storage. */ }
  }

  function resize(value: number) {
    const panel = divider.current!.parentElement!;
    const center = panel.parentElement!.querySelector<HTMLElement>(".center")!;
    const limit = center.offsetWidth ? panel.offsetWidth + center.offsetWidth - 400 : maxWidth;
    const next = Math.max(minWidth, Math.min(maxWidth, limit, Math.round(value)));
    setWidth(next);
    return next;
  }

  return (
    <div ref={divider} className="sidebar-divider" role="separator" tabIndex={0}
      aria-controls={right ? "rail" : "sidebar"} aria-orientation="vertical" aria-label={label} title={label}
      aria-valuemin={minWidth} aria-valuemax={maxWidth}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width: event.currentTarget.parentElement!.offsetWidth };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start && start.id === event.pointerId) resize(start.width + direction * (event.clientX - start.x) / zoom);
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        save(width);
      }}
      onDoubleClick={() => { setWidth(null); save(null); }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        save(resize(event.currentTarget.parentElement!.offsetWidth + direction * (event.key === "ArrowLeft" ? -10 : 10)));
      }}
    />
  );
}
