import Link from "next/link";
import { Mascot } from "./Mascot";

// Anchos distintos para que las siluetas parezcan títulos reales y no una grilla.
const CONVERSATIONS = ["82%", "64%", "74%", "56%", "70%"];

/**
 * Silueta de la pantalla mientras llega el historial. Usa los mismos contenedores y clases
 * que Chat, así cada cosa aparece donde estaba su silueta y nada salta de lugar.
 * Lo que no depende de los datos (logo, botón, local) ya se muestra de verdad.
 */
export function ChatSkeleton() {
  return (
    <div id="app" aria-busy="true">
      <p className="sr" role="status">
        Cargando la conversación
      </p>

      <nav aria-label="Conversaciones">
        <div className="logo">
          <Mascot />
          MuzzaBot
        </div>
        <Link className="new" href="/" prefetch={false}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nueva conversación
        </Link>
        <ul id="convs" aria-hidden="true">
          {CONVERSATIONS.map((width) => (
            <li key={width} className="sk-conv">
              <span className="sk" style={{ width }} />
              <span className="sk" style={{ width: "38%" }} />
            </li>
          ))}
        </ul>
        <p className="local">
          <b>Pomodoro &amp; Basilico</b>
          <br />
          <span>Palermo, CABA. Datos de ventas simulados.</span>
        </p>
      </nav>

      <main aria-hidden="true">
        <header>
          <span className="sk sk-menu" />
          <div className="sk-title">
            <span className="sk" />
          </div>
          <span className="sk sk-pill" />
          <span className="sk sk-pill" />
        </header>

        <div id="log">
          <div id="in">
            <MessagesSkeleton />
          </div>
        </div>

        {/* Un div y no un form: todavía no hay nada para enviar. */}
        <div className="sk-form">
          <div className="box">
            <div className="comp">
              <div className="sk-input">
                <span className="sk" />
              </div>
              <span className="sk sk-send" />
            </div>
            <p id="hint" />
          </div>
        </div>
      </main>
    </div>
  );
}

/** Una pregunta y su respuesta con tarjeta. */
export function MessagesSkeleton() {
  return (
    <>
      <span className="sk sk-user" />
      <article className="b">
        <Mascot mood="think" />
        <div>
          <span className="sk sk-line" style={{ width: "92%" }} />
          <span className="sk sk-line" style={{ width: "68%" }} />
          <div className="card">
            <span className="sk sk-line" style={{ width: "45%" }} />
            <div className="sk-big">
              <span className="sk" />
              <span className="sk" />
            </div>
            <span className="sk sk-line" />
            <span className="sk sk-line" style={{ width: "85%" }} />
            <span className="sk sk-line" style={{ width: "70%" }} />
          </div>
        </div>
      </article>
    </>
  );
}

/** La bienvenida de una conversación nueva: mascota, título y sugerencias. */
export function WelcomeSkeleton() {
  return (
    <div className="hi">
      <Mascot mood="think" />
      <span className="sk sk-h2" />
      <span className="sk sk-lead" />
      <div className="ask">
        <span className="sk" />
        <span className="sk" />
        <span className="sk" />
      </div>
    </div>
  );
}
