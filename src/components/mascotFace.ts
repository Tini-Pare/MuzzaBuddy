// La cara de las minipizzas sigue al cursor. Hay una por respuesta, así que todas
// comparten un solo aviso del navegador y se mueven a lo sumo una vez por cuadro.

/** Cuánto se corre la cara como máximo, en unidades del dibujo (mide 120 de ancho). */
const MAX_SHIFT = 5;
/** A esta distancia, en píxeles, ya mira del todo hacia el cursor; más cerca, se corre menos. */
const FULL_LOOK_AT = 140;

/** Corrimiento de la cara según dónde está el cursor respecto de ella. */
export function faceShift(dx: number, dy: number): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  const scale = MAX_SHIFT / Math.max(distance, FULL_LOOK_AT);
  return { x: dx * scale, y: dy * scale };
}

const mascots = new Set<SVGSVGElement>();
let cursor = { x: 0, y: 0 };
let frame = 0;

function onPointerMove(event: PointerEvent) {
  cursor = { x: event.clientX, y: event.clientY };
  frame ||= requestAnimationFrame(lookAtCursor);
}

function lookAtCursor() {
  frame = 0;
  // Primero se mide todo y después se mueve: alternar obliga a recalcular la página cada vez.
  const boxes = [...mascots].map((svg) => ({ svg, box: svg.getBoundingClientRect() }));
  for (const { svg, box } of boxes) {
    const visible = box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
    if (!visible) continue;
    const { x, y } = faceShift(cursor.x - (box.left + box.width / 2), cursor.y - (box.top + box.height / 2));
    svg.style.setProperty("--x", x.toFixed(2));
    svg.style.setProperty("--y", y.toFixed(2));
  }
}

/** Hace que esta minipizza mire al cursor. Devuelve cómo dejar de hacerlo. */
export function followCursor(svg: SVGSVGElement): () => void {
  if (mascots.size === 0) window.addEventListener("pointermove", onPointerMove, { passive: true });
  mascots.add(svg);
  return () => {
    mascots.delete(svg);
    if (mascots.size > 0) return;
    window.removeEventListener("pointermove", onPointerMove);
    cancelAnimationFrame(frame);
    frame = 0;
  };
}
