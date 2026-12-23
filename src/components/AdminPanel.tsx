"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { Place } from "@/lib/clients/openMeteoPlaces";
import { SHIFT_NAMES, SHIFTS, type Shift } from "@/lib/domain/dates";
import { MIN_PASSWORD } from "@/lib/domain/password";
import { hoursProblem, type RestaurantSettings } from "@/lib/domain/restaurant";
import "./admin.css";
import "./forms.css";
import { PasswordField } from "./PasswordField";
import { postJson } from "./postJson";

const HOURS = Array.from({ length: 25 }, (_, h) => h);

type AdminPanelProps = { username: string; settings: RestaurantSettings | null; backTo: string };

/** La página "Administrador": horarios, ubicación y cuenta. `settings` es null si no se pudo leer. */
export function AdminPanel({ username, settings, backTo }: AdminPanelProps) {
  const router = useRouter();
  // Lo que está guardado. Cada tarjeta manda lo suyo y deja el resto como está.
  const [saved, setSaved] = useState(settings);

  /** Guarda una parte de los datos. Devuelve el problema, o null si salió bien. */
  async function save(part: Partial<RestaurantSettings>): Promise<string | null> {
    if (!saved) return "No pude leer los datos del local. Recargá la página.";
    const next = { ...saved, ...part };
    const answer = await postJson("/api/restaurant", next);
    if ("error" in answer) return answer.error;
    setSaved(next);
    return null;
  }

  return (
    <main className="admin">
      <div className="admin-in">
        <Link
          href={backTo}
          className="pill back"
          prefetch={false}
          onNavigate={(e) => {
            // Ir "atrás" conserva el chat como estaba. Si la página se abrió sola en una pestaña, sigue el link.
            if (window.history.length <= 1) return;
            e.preventDefault();
            router.back();
          }}
        >
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          Volver al chat
        </Link>
        <h1>Administrador</h1>
        <p className="help">Pomodoro &amp; Basilico. Datos de ventas simulados.</p>

        <div className="admin-grid">
          {saved ? (
            <>
              <HoursCard hours={saved.hours} save={save} />
              <LocationCard settings={saved} save={save} />
            </>
          ) : (
            <p className="panel" role="alert">
              No pude leer los horarios ni la ubicación. Recargá la página para probar de nuevo.
            </p>
          )}
          <AccountCard username={username} />
        </div>
      </div>
    </main>
  );
}

type Save = (part: Partial<RestaurantSettings>) => Promise<string | null>;

function HoursCard({ hours, save }: { hours: RestaurantSettings["hours"]; save: Save }) {
  const [form, setForm] = useState(hours);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const changed = SHIFTS.some((s) => form[s][0] !== hours[s][0] || form[s][1] !== hours[s][1]);

  function change(shift: Shift, end: 0 | 1, value: number) {
    const [from, to] = form[shift];
    setForm({ ...form, [shift]: end === 0 ? [value, to] : [from, value] });
    setProblem(null);
    setDone(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const wrong = hoursProblem(form);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    const failed = await save({ hours: form });
    setBusy(false);
    setProblem(failed);
    setDone(!failed);
  }

  return (
    <section className="panel hours-panel" aria-labelledby="horarios">
      <h2 id="horarios">Horarios de los turnos</h2>
      <p className="help">
        Uso el clima de estas horas para predecir cada turno. Si cerrás después de medianoche, elegí 24 h.
      </p>
      <form className="fields" onSubmit={onSubmit}>
        {SHIFTS.map((shift) => (
          <fieldset className="hours" key={shift}>
            <legend>{SHIFT_NAMES[shift]}</legend>
            {([0, 1] as const).map((end) => (
              <label key={end}>
                {end === 0 ? "Desde" : "Hasta"}
                <select
                  value={form[shift][end]}
                  onChange={(e) => change(shift, end, Number(e.target.value))}
                  disabled={busy}
                >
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
        <Outcome problem={problem} done={done && "Horarios guardados."} />
        <button type="submit" className="save" disabled={busy || !changed}>
          {busy ? "Guardando…" : "Guardar horarios"}
        </button>
      </form>
    </section>
  );
}

function LocationCard({ settings, save }: { settings: RestaurantSettings; save: Save }) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function toggle(next: boolean) {
    setOpen(next);
    setSearch("");
    setPlaces(null);
    setProblem(null);
  }

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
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
    setBusy(false);
  }

  async function onPick({ address, lat, lon }: Place) {
    setBusy(true);
    const failed = await save({ address, lat, lon });
    setBusy(false);
    if (failed) return setProblem(failed);
    toggle(false);
    setDone(true);
    toggleRef.current?.focus();
  }

  return (
    <section className="panel" aria-labelledby="ubicacion">
      <h2 id="ubicacion">Ubicación</h2>
      <div className="row">
        <p>
          <b>{settings.address || "Sin nombre"}</b>
          <small>De acá sale el clima de cada predicción.</small>
        </p>
        <button
          ref={toggleRef}
          type="button"
          className="plain"
          aria-expanded={open}
          aria-label={open ? "Cancelar el cambio de ubicación" : "Cambiar ubicación"}
          onClick={() => {
            toggle(!open);
            setDone(false);
          }}
        >
          {open ? "Cancelar" : "Cambiar"}
        </button>
      </div>
      {open && (
        <form className="fields" onSubmit={onSearch}>
          <label htmlFor="lugar">Barrio o localidad, sin calle</label>
          <div className="find">
            <input
              id="lugar"
              type="search"
              placeholder="Caballito"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              minLength={2}
              maxLength={80}
              required
              autoComplete="off"
              autoFocus
            />
            <button type="submit" className="save" disabled={busy}>
              Buscar
            </button>
          </div>
          <p className="help" role="status">
            {places &&
              (places.length > 0
                ? "Elegí tu lugar para guardarlo:"
                : "No encontré ese lugar en Argentina. Probá con la localidad más cercana.")}
          </p>
          {places && places.length > 0 && (
            <ul className="places">
              {places.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onPick(p)} disabled={busy}>
                    {p.address}
                    {p.detail && <small>{p.detail}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
      <Outcome problem={problem} done={done && "Ubicación guardada."} />
    </section>
  );
}

function AccountCard({ username }: { username: string }) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    const answer = await postJson("/api/password", { current: data.get("current"), next: data.get("next") });
    setBusy(false);
    if ("error" in answer) return setProblem(answer.error);
    setOpen(false);
    setDone(true);
    toggleRef.current?.focus();
  }

  return (
    <section className="panel" aria-labelledby="cuenta">
      <h2 id="cuenta">Cuenta</h2>
      <div className="row">
        <p>
          <b>{username}</b>
          <small>El usuario con el que entraste.</small>
        </p>
        <button
          ref={toggleRef}
          type="button"
          className="plain"
          aria-expanded={open}
          aria-label={open ? "Cancelar el cambio de contraseña" : undefined}
          onClick={() => {
            setOpen(!open);
            setProblem(null);
            setDone(false);
          }}
        >
          {open ? "Cancelar" : "Cambiar contraseña"}
        </button>
      </div>
      {open && (
        <form className="fields" onSubmit={onSubmit}>
          <p className="help">Cambia para todos los que entran con esta cuenta.</p>
          <PasswordField label="Contraseña actual" name="current" autoComplete="current-password" autoFocus />
          <PasswordField
            label={`Contraseña nueva (mínimo ${MIN_PASSWORD} caracteres)`}
            name="next"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
          />
          <button type="submit" className="save" disabled={busy}>
            {busy ? "Guardando…" : "Guardar contraseña"}
          </button>
        </form>
      )}
      <Outcome problem={problem} done={done && "Contraseña cambiada."} />
    </section>
  );
}

/** El resultado de guardar: qué falló o que ya está. */
function Outcome({ problem, done }: { problem: string | null; done: string | false }) {
  if (problem) {
    return (
      <p className="problem" role="alert">
        {problem}
      </p>
    );
  }
  return (
    <p className="done" role="status">
      {done}
    </p>
  );
}
