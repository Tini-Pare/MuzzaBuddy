// Paleta y tema elegidos, sin React, para poder testearlos. Se guardan en el navegador
// y se aplican como data-palette y data-theme en <html>; los colores están en globals.css.

export const PALETTES = [
  { id: "albahaca", name: "Albahaca" },
  { id: "tomate", name: "Tomate" },
  { id: "seleccion", name: "Selección" },
  { id: "berenjena", name: "Berenjena" },
  { id: "jamon", name: "Jamón" },
  { id: "original", name: "Original" },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
export type Theme = "light" | "dark";
/** theme null: todavía no se eligió y manda el tema del sistema. */
export type Look = { palette: PaletteId; theme: Theme | null };

export const DEFAULT_LOOK: Look = { palette: "albahaca", theme: null };
const LOOK_KEY = "muzzabot-look";

/** Lee lo guardado; lo que falte o no sea válido queda en el valor inicial. */
export function parseLook(raw: string | null): Look {
  try {
    const saved = JSON.parse(raw ?? "null") as { palette?: unknown; theme?: unknown } | null;
    return {
      palette: PALETTES.find((p) => p.id === saved?.palette)?.id ?? DEFAULT_LOOK.palette,
      theme: saved?.theme === "light" || saved?.theme === "dark" ? saved.theme : null,
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

/** Corre en el <head>, antes del primer pintado. Un valor inválido no coincide con ningún estilo. */
export const LOOK_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("${LOOK_KEY}"))||{},d=document.documentElement.dataset;if(l.palette)d.palette=l.palette;if(l.theme)d.theme=l.theme}catch(e){}`;

let current: Look | null = null;
const listeners = new Set<() => void>();

export function getLook(): Look {
  if (!current) {
    try {
      current = parseLook(localStorage.getItem(LOOK_KEY));
    } catch {
      // Navegador con el almacenamiento bloqueado.
      current = DEFAULT_LOOK;
    }
  }
  return current;
}

export function subscribeLook(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function applyLook({ palette, theme }: Look) {
  const { dataset } = document.documentElement;
  dataset.palette = palette;
  if (theme) dataset.theme = theme;
  else delete dataset.theme;
}

/** Cambia solo lo que se pasa: elegir una paleta no toca el tema, ni al revés. */
export function changeLook(change: Partial<Look>) {
  current = { ...getLook(), ...change };
  applyLook(current);
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(current));
  } catch {
    // Sin almacenamiento, la elección dura hasta recargar.
  }
  listeners.forEach((listener) => listener());
}
