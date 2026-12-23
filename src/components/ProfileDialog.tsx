"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Place } from "@/lib/clients/openMeteoPlaces";
import { SHIFT_NAMES, SHIFTS, type Shift } from "@/lib/domain/dates";
import { MIN_PASSWORD } from "@/lib/domain/password";
import { hoursProblem, type RestaurantSettings } from "@/lib/domain/restaurant";
import "./forms.css";
import { PasswordField } from "./PasswordField";
import { postJson } from "./postJson";

const HOURS = Array.from({ length: 25 }, (_, h) => h);

/** "Perfil del local" en la barra lateral: horarios, ubicación y contraseña. `settings` es null si no se pudo leer. */
export function ProfileDialog({ settings }: { settings: RestaurantSettings | null }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Cambia cada vez que se abre: los formularios arrancan de cero, con lo guardado.
  const [opened, setOpened] = useState(0);

  return (
    <>
      <button
        type="button"
        className="local"
        aria-haspopup="dialog"
        onClick={() => {
          setOpened((n) => n + 1);
          dialogRef.current?.showModal();
        }}
      >
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c.8-3.6 4-5.5 8-5.5s7.2 1.9 8 5.5" />
        </svg>
        <span>
          <b>Perfil del local</b>
          <small>Pomodoro &amp; Basilico</small>
          {settings?.address && <small>{settings.address}</small>}
        </span>
      </button>

      <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
        <div className="stack">
          <h2 id={titleId}>Perfil del local</h2>
          <p className="help">Pomodoro &amp; Basilico. Datos de ventas simulados.</p>
          {settings ? (
            <SettingsForm key={`local-${opened}`} settings={settings} />
          ) : (
            <p className="warn">No pude leer los horarios ni la ubicación. Recargá la página para probar de nuevo.</p>
          )}
          <PasswordForm key={`clave-${opened}`} />
          <div className="actions">
            <button type="button" className="plain" onClick={() => dialogRef.current?.close()}>
              Cerrar
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function SettingsForm({ settings }: { settings: RestaurantSettings }) {
  const router = useRouter();
  const [form, setForm] = useState(settings);
  const [search, setSearch] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState<"search" | "save" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function change(part: Partial<RestaurantSettings>) {
    setForm((f) => ({ ...f, ...part }));
    setSaved(false);
    setProblem(null);
  }

  function changeHour(shift: Shift, end: 0 | 1, value: number) {
    const [from, to] = form.hours[shift];
    change({ hours: { ...form.hours, [shift]: end === 0 ? [value, to] : [from, value] } });
  }

  async function onSearch() {
    setBusy("search");
    setProblem(null);
    setPlaces(null);
    try {
      const res = await fetch(`/api/places?${new URLSearchParams({ q: search })}`);
      const body = (await res.json()) as { places?: Place[]; error?: string };
      if (body.places) setPlaces(body.places);
      else setProblem(body.error ?? "No pude buscar el lugar. Probá de nuevo.");
    } catch {
      setProblem("No pude buscar el lugar. Revisá internet y probá de nuevo.");
    }
    setBusy(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const wrong = hoursProblem(form.hours);
    if (wrong) return setProblem(wrong);
    setBusy("save");
    setProblem(null);
    const answer = await postJson("/api/restaurant", form);
    setBusy(null);
    if ("error" in answer) return setProblem(answer.error);
    setSaved(true);
    router.refresh(); // la barra lateral muestra la ubicación nueva
  }

  return (
    <form className="fields" onSubmit={onSubmit}>
      <h3>Horarios de los turnos</h3>
      <p className="help">Miro el clima de esas horas para predecir cada turno. Si cerrás después de medianoche, poné 24 h.</p>
      {SHIFTS.map((shift) => (
        <fieldset className="hours" key={shift}>
          <legend>{SHIFT_NAMES[shift]}</legend>
          {([0, 1] as const).map((end) => (
            <label key={end}>
              {end === 0 ? "Desde" : "Hasta"}
              <select value={form.hours[shift][end]} onChange={(e) => changeHour(shift, end, Number(e.target.value))}>
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h} h
                  </option>
                ))}
              </select>
            </label>
          ))}
        </fieldset>
      ))}

      <h3>Ubicación</h3>
      <p className="help">
        Uso el clima de <b>{form.address || "la ubicación guardada"}</b>. Para cambiarla, buscá el barrio o la localidad, sin calle.
      </p>
      <div className="find">
        <input
          type="search"
          aria-label="Barrio o localidad"
          placeholder="Caballito"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            // Enter busca; si no, guardaría el formulario.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (search.trim().length >= 2 && busy === null) void onSearch();
          }}
          maxLength={80}
          autoComplete="off"
        />
        <button type="button" className="plain" onClick={onSearch} disabled={busy !== null || search.trim().length < 2}>
          {busy === "search" ? "Buscando…" : "Buscar"}
        </button>
      </div>
      <div role="status">
        {places?.length === 0 && <p className="help">No encontré ese lugar en Argentina. Probá con el nombre completo o con la localidad más cercana.</p>}
      </div>
      {places && places.length > 0 && (
        <fieldset className="places">
          <legend>Elegí el lugar</legend>
          {places.map((p) => (
            <label key={p.id}>
              <input type="radio" name="place" checked={form.lat === p.lat && form.lon === p.lon} onChange={() => change({ address: p.address, lat: p.lat, lon: p.lon })} />
              <span>
                {p.address}
                {p.detail && <small>{p.detail}</small>}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        {saved && (
          <p className="done" role="status">
            Cambios guardados.
          </p>
        )}
        <button type="submit" className="save" disabled={busy !== null}>
          {busy === "save" ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setProblem(null);
    setSaved(false);
    const answer = await postJson("/api/password", { current: data.get("current"), next: data.get("next") });
    setBusy(false);
    if ("error" in answer) return setProblem(answer.error);
    form.reset();
    setSaved(true);
  }

  return (
    <form className="fields part" onSubmit={onSubmit}>
      <h3>Cambiar contraseña</h3>
      <p className="help">Cambia para todos los que entran con esta cuenta.</p>
      <PasswordField label="Contraseña actual" name="current" autoComplete="current-password" />
      <PasswordField label={`Contraseña nueva (mínimo ${MIN_PASSWORD} caracteres)`} name="next" autoComplete="new-password" minLength={MIN_PASSWORD} />
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        {saved && (
          <p className="done" role="status">
            Contraseña cambiada.
          </p>
        )}
        <button type="submit" className="save" disabled={busy}>
          {busy ? "Cambiando…" : "Cambiar contraseña"}
        </button>
      </div>
    </form>
  );
}
