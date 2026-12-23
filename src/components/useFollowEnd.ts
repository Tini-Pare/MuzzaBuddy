import { useCallback, useEffect, useRef } from "react";
import { isUserScrollingUp, nextScrollTop } from "./chatUi";

/** A esta distancia del final (en píxeles) se considera que se está mirando lo último. */
const NEAR_END = 40;

/**
 * Mantiene a la vista el final de un contenedor con scroll mientras su contenido crece.
 * Si la persona sube a leer algo, la deja tranquila hasta que vuelva abajo.
 * Devuelve la ref del contenedor y una función que va al final de una vez, para cuando se abre una
 * conversación o se manda un mensaje.
 */
export function useFollowEnd() {
  const box = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const goToEnd = useCallback(() => {
    following.current = true;
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let frame = 0;
    let lastTop = el.scrollTop;
    const distance = () => el.scrollHeight - el.clientHeight - el.scrollTop;

    // Se acerca un poco en cada cuadro, así una tarjeta alta no hace saltar la pantalla.
    const step = () => {
      frame = 0;
      if (!following.current || distance() < 1) return;
      const before = el.scrollTop;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTop = calm ? el.scrollHeight : nextScrollTop(el.scrollTop, distance());
      // Si el navegador redondeó y ya no avanza, es que llegó.
      if (el.scrollTop !== before) frame = requestAnimationFrame(step);
    };
    const follow = () => {
      if (following.current && !frame) frame = requestAnimationFrame(step);
    };
    const onScroll = () => {
      // Solo la persona mueve la vista hacia arriba; si se achicó el contenido, se sigue estando al final.
      if (distance() <= NEAR_END) following.current = true;
      if (isUserScrollingUp(lastTop, el.scrollTop, distance())) following.current = false;
      lastTop = el.scrollTop;
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    // El contenedor cambia de alto con el teclado del celular; lo de adentro, con cada palabra o tarjeta.
    const sizes = new ResizeObserver(follow);
    sizes.observe(el);
    const observeContent = () => {
      for (const child of el.children) sizes.observe(child);
    };
    observeContent();
    // Al cambiar de conversación el contenido se reemplaza entero.
    const swaps = new MutationObserver(observeContent);
    swaps.observe(el, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      sizes.disconnect();
      swaps.disconnect();
    };
  }, []);

  return [box, goToEnd] as const;
}
