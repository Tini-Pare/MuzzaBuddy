import type { CSSProperties, ReactNode } from "react";
import { Mascot } from "./Mascot";

const CONFETTI = Array.from({ length: 14 }, (_, i) => i);

type Props = {
  titleId: string;
  title: string;
  /** Números para destacar, por ejemplo ["5", "turnos"]. */
  stats?: [value: string, label: string][];
  children: ReactNode;
  onClose: () => void;
};

/** Aviso de que algo se guardó: la minipizza festeja y muestra el resultado. */
export function SuccessNotice({ titleId, title, stats = [], children, onClose }: Props) {
  return (
    <div className="stack success">
      <div className="party" aria-hidden="true">
        {CONFETTI.map((i) => (
          <i
            key={i}
            style={{ "--r": `${(i * 360) / CONFETTI.length}deg`, "--far": `${i % 2 ? 78 : 104}px` } as CSSProperties}
          />
        ))}
        <Mascot mood="joy" />
        <span className="badge">
          <svg className="i" viewBox="0 0 24 24">
            <path className="ck" pathLength="1" d="M5 13l5 5L20 7" />
          </svg>
        </span>
      </div>
      <h2 id={titleId}>{title}</h2>
      <div role="status" className="stack">
        {stats.length > 0 && (
          <p className="stats">
            {stats.map(([value, label]) => (
              <span key={label}>
                <b>{value}</b> {label}
              </span>
            ))}
          </p>
        )}
        {children}
      </div>
      {/* El botón que se apretó ya no existe: sin esto se pierde el foco del teclado. */}
      <button type="button" className="save" onClick={onClose} autoFocus>
        Listo
      </button>
    </div>
  );
}
