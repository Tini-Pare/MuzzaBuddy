"use client";

import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from "react";
import { followCursor } from "./mascotFace";
import { MASCOT_SVG_BODY } from "./mascotSvg";

export type MascotMood = "" | "think" | "sad" | "joy";

/** Clics seguidos para que salte con confeti. */
const PARTY_CLICKS = 3;
/** Cuánto sigue contenta después del último clic. Alcanza para que terminen el salto y el confeti de globals.css. */
const HOORAY_MS = 1100;
const PARTY_MS = 1500;
/** Tandas de confeti a la vez, por si no paran de hacer clic. */
const MAX_BURSTS = 10;

// La minipizza de la maqueta. El humor cambia la cara: "think" mientras espera,
// "sad" si algo falló. Mueve la cara hacia el cursor y salta de alegría si le hacen clic.
export function Mascot({ mood = "", className = "" }: { mood?: MascotMood; className?: string }) {
  // Cada minipizza usa sus propios degradados: con ids repetidos toma los de la primera
  // de la página, y si esa está oculta se queda sin colores.
  const id = useId();
  // Siempre el mismo objeto: si cambia, React rehace el dibujo y las animaciones arrancan de cero.
  const html = useMemo(() => ({ __html: MASCOT_SVG_BODY.replace(/(id="|url\(#)(pc|pq)/g, `$1$2${id}`) }), [id]);

  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => (svgRef.current ? followCursor(svgRef.current) : undefined), []);

  // Clics seguidos: vuelve a cero cuando se le pasa la alegría.
  const [clicks, setClicks] = useState(0);
  const party = clicks >= PARTY_CLICKS;
  useEffect(() => {
    if (clicks === 0) return;
    const timer = setTimeout(() => setClicks(0), party ? PARTY_MS : HOORAY_MS);
    return () => clearTimeout(timer);
  }, [clicks, party]);

  function handleClick() {
    setClicks(clicks + 1);
    // Si ya aterrizó, salta de nuevo; si está en el aire, termina ese salto.
    for (const animation of svgRef.current?.getAnimations({ subtree: true }) ?? []) {
      if (animation.playState === "finished") animation.play();
    }
  }

  const bursts = party ? Math.min(clicks - PARTY_CLICKS + 1, MAX_BURSTS) : 0;

  return (
    <svg
      ref={svgRef}
      className={`mz ${clicks > 0 ? "joy hooray" : mood} ${party ? "party-on" : ""} ${className}`
        .replace(/\s+/g, " ")
        .trim()}
      viewBox="0 0 120 120"
      aria-hidden="true"
      onClick={handleClick}
      // Varios clics seguidos seleccionarían el texto de al lado.
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* El confeti va detrás, para no taparle la cara. */}
      {Array.from({ length: bursts }, (_, i) => (
        <Confetti key={clicks - i} />
      ))}
      <g dangerouslySetInnerHTML={html} />
    </svg>
  );
}

const PIECES = Array.from({ length: 18 }, (_, i) => ({
  "--dx": `${(i - 8.5) * 15}px`,
  "--up": `${-38 - ((i * 37) % 48)}px`,
  "--spin": `${(i % 2 ? 1 : -1) * (300 + ((i * 53) % 300))}deg`,
})) as CSSProperties[];

/** Una tanda de papelitos que sale de la pizza hacia arriba y cae. */
function Confetti() {
  return (
    <g className="confetti">
      {PIECES.map((style, i) => (
        <rect key={i} style={style} x="57" y="51" width="6" height={i % 3 ? 6 : 9} rx={i % 3 === 1 ? 3 : 1.5} />
      ))}
    </g>
  );
}
