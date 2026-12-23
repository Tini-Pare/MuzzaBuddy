import { useId } from "react";
import { MASCOT_SVG_BODY } from "./mascotSvg";

export type MascotMood = "" | "think" | "sad" | "joy";

// La minipizza de la maqueta. El humor cambia la cara: "think" mientras espera,
// "sad" si algo falló.
export function Mascot({ mood = "", className = "" }: { mood?: MascotMood; className?: string }) {
  // Cada minipizza usa sus propios degradados: con ids repetidos toma los de la primera
  // de la página, y si esa está oculta se queda sin colores.
  const id = useId();
  const body = MASCOT_SVG_BODY.replace(/(id="|url\(#)(pc|pq)/g, `$1$2${id}`);
  return (
    <svg
      className={`mz ${mood} ${className}`.trim()}
      viewBox="0 0 120 120"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}
