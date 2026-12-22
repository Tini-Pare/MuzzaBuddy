import { MASCOT_SVG_BODY } from "./mascotSvg";

export type MascotMood = "" | "think" | "sad" | "joy";

// La minipizza de la maqueta. El humor cambia la cara: "think" mientras espera,
// "sad" si algo falló.
export function Mascot({ mood = "", className = "" }: { mood?: MascotMood; className?: string }) {
  return (
    <svg
      className={`mz ${mood} ${className}`.trim()}
      viewBox="0 0 120 120"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: MASCOT_SVG_BODY }}
    />
  );
}
