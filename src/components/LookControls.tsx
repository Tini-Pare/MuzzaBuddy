"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { applyLook, changeLook, DEFAULT_LOOK, getLook, PALETTES, subscribeLook, type Look } from "./look";

const DARK = "(prefers-color-scheme: dark)";

function subscribeSystem(listener: () => void) {
  const query = matchMedia(DARK);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** El color nuevo entra como un círculo que crece desde lo que se tocó. */
function reveal(from: Element, change: Partial<Look>) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    changeLook(change);
    return;
  }
  const box = from.getBoundingClientRect();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document
    .startViewTransition(() => changeLook(change))
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    // Si se elige otro color antes de que termine, el navegador corta esta animación.
    .catch(() => {});
}

/** Botón "Colores" con el menú de paletas, y botón de sol o luna. */
export function LookControls() {
  const look = useSyncExternalStore(subscribeLook, getLook, () => DEFAULT_LOOK);
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => matchMedia(DARK).matches,
    () => false,
  );
  const dark = look.theme ? look.theme === "dark" : systemDark;
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLFieldSetElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // En desarrollo, React vuelve a montar todo y le saca a <html> lo que puso el script.
  useLayoutEffect(() => applyLook(getLook()), []);

  // popover="auto": el navegador lo dibuja encima de todo y lo cierra con Escape o un clic afuera.
  function place() {
    const button = buttonRef.current?.getBoundingClientRect();
    const header = buttonRef.current?.closest("header")?.getBoundingClientRect();
    if (!button || !header || !menuRef.current) return;
    menuRef.current.style.top = `${button.bottom + 8}px`;
    menuRef.current.style.right = `${document.documentElement.clientWidth - header.right + 6}px`;
  }

  const themeLabel = `Cambiar a tema ${dark ? "claro" : "oscuro"}`;
  return (
    <>
      <button
        ref={buttonRef}
        className="pill"
        id="pal"
        type="button"
        aria-label="Colores: elegir paleta"
        aria-expanded={open}
        popoverTarget={menuId}
      >
        <i className="sws" aria-hidden="true">
          <i />
          <i />
          <i />
        </i>
        <span>Colores</span>
      </button>
      <fieldset
        id={menuId}
        ref={menuRef}
        popover="auto"
        className="palettes"
        onBeforeToggle={(e) => {
          if (e.newState === "open") place();
        }}
        onToggle={(e) => {
          setOpen(e.newState === "open");
          if (e.newState === "open") menuRef.current?.querySelector<HTMLInputElement>(":checked")?.focus();
        }}
      >
        <legend>Paleta de colores</legend>
        <div>
          {PALETTES.map(({ id, name }) => (
            <label key={id}>
              {/* data-palette da los colores de cada muestra; el tema lo hereda de la página. */}
              <b data-palette={id} aria-hidden="true">
                <i />
                <i />
                <i />
              </b>
              <input
                type="radio"
                name={`${menuId}-palette`}
                value={id}
                checked={look.palette === id}
                onChange={(e) => reveal(e.currentTarget.parentElement ?? e.currentTarget, { palette: id })}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button
        className="pill"
        id="mode"
        type="button"
        aria-label={themeLabel}
        title={themeLabel}
        onClick={(e) => reveal(e.currentTarget, { theme: dark ? "light" : "dark" })}
      >
        <svg className="i moon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
        </svg>
        <svg className="i sun" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </svg>
      </button>
    </>
  );
}
