import type { ChangeEvent } from "react";
import { decodeCsv, MAX_CSV_CHARS, type CsvError } from "@/lib/domain/csv";

const MAX_LINES = 8;

// \uFEFF le avisa a Excel que el archivo es UTF-8, para que lea bien las tildes.
export const csvHref = (csv: string) => `data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${csv}`)}`;

function linesText(lines: number[]) {
  if (lines.length === 0) return "";
  const more = lines.length > MAX_LINES ? ` y ${lines.length - MAX_LINES} más` : "";
  return `Fila${lines.length > 1 ? "s" : ""} ${lines.slice(0, MAX_LINES).join(", ")}${more}: `;
}

/** Qué corregir en el archivo y en qué filas. */
export function CsvErrors({ errors }: { errors: CsvError[] }) {
  return (
    <div role="alert" className="stack">
      <h3>No guardé nada. Corregí esto y volvé a subirlo:</h3>
      <ul className="errors">
        {errors.slice(0, 10).map((e) => (
          <li key={e.message}>
            <b>{linesText(e.lines)}</b>
            {e.message}.
          </li>
        ))}
        {errors.length > 10 && <li>Y {errors.length - 10} problemas más.</li>}
      </ul>
    </div>
  );
}

type CsvPickProps = { busy: boolean; onCsv: (csv: string) => void; onProblem: (problem: string) => void };

/** El recuadro para elegir o soltar un CSV. */
export function CsvPick({ busy, onCsv, onProblem }: CsvPickProps) {
  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_CSV_CHARS) onProblem("El archivo pesa más de 1 MB. Partilo en dos.");
    else onCsv(decodeCsv(await file.arrayBuffer()));
    // Se vacía para poder elegir el mismo archivo después de corregirlo.
    input.value = "";
  }

  // El input cubre todo el recuadro: así se puede tocar, usar con teclado o soltarle un archivo.
  return (
    <label className="pick">
      <span className="save">
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15V4M7 9l5-5 5 5M4 15v5h16v-5" />
        </svg>
        {busy ? "Leyendo el archivo…" : "Elegir archivo CSV"}
      </span>
      <small>o arrastralo hasta acá</small>
      <input type="file" accept=".csv,text/csv,text/plain" onChange={onChange} disabled={busy} />
    </label>
  );
}
