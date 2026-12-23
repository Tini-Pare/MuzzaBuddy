"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { MAX_TITLE_CHARS } from "@/lib/chatLimits";
import "./ConversationMenu.css";

const MENU_WIDTH = 136;
/** Lo que dura la salida de las ventanas (`dialog` en globals.css). */
const FADE_OUT_MS = 200;

type Props = {
  title: string;
  /** Mientras MuzzaBot responde en esta conversación no se puede eliminar: al terminar se volvería a guardar. */
  disabled: boolean;
  onDelete: () => void;
  onRename: (title: string) => void;
};

/** Botón ⋯ de una conversación, para cambiarle el nombre o eliminarla (con confirmación). */
export function ConversationMenu({ title, disabled, onDelete, onRename }: Props) {
  const menuId = useId();
  const titleId = useId();
  const textId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const renameId = useId();
  const renameRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);

  // El menú queda fijo en la pantalla: si la lista se mueve, se cierra para no quedar suelto.
  useEffect(() => {
    if (!open) return;
    const close = () => menuRef.current?.hidePopover();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  // popover lo dibuja por encima de todo, así la lista con scroll no lo recorta.
  // El navegador ya lo cierra con Escape o con un clic afuera.
  function place() {
    const button = buttonRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!button || !menu) return;
    menu.style.left = `${Math.max(8, button.right - MENU_WIDTH)}px`;
    // Si abajo no entra, se abre hacia arriba.
    const below = button.bottom + 104 < window.innerHeight;
    menu.style.top = below ? `${button.bottom + 4}px` : "auto";
    // La animación crece desde el botón ⋯.
    menu.style.transformOrigin = below ? "top right" : "bottom right";
    menu.style.bottom = below ? "auto" : `${window.innerHeight - button.top + 4}px`;
  }

  function openRename() {
    menuRef.current?.hidePopover();
    // Siempre arranca con el nombre actual, aunque antes se haya cancelado a medio escribir.
    if (nameRef.current) nameRef.current.value = title;
    renameRef.current?.showModal();
    nameRef.current?.select();
  }

  function submitRename(e: FormEvent) {
    e.preventDefault();
    const next = (nameRef.current?.value ?? "").replace(/\s+/g, " ").trim();
    // Con solo espacios no se guarda: se queda abierto para corregirlo.
    if (!next) {
      nameRef.current?.focus();
      return;
    }
    renameRef.current?.close();
    if (next !== title) onRename(next);
  }

  function confirmDelete() {
    dialogRef.current?.close();
    // Esta ventana desaparece junto con la conversación: se espera a que termine su fundido.
    setTimeout(onDelete, FADE_OUT_MS);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="more"
        aria-label={`Opciones de ${title}`}
        aria-expanded={open}
        popoverTarget={menuId}
      >
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h.01M12 12h.01M19 12h.01" />
        </svg>
      </button>

      <div
        id={menuId}
        ref={menuRef}
        popover="auto"
        className="conv-menu"
        style={{ width: MENU_WIDTH }}
        onBeforeToggle={(e) => {
          if (e.newState === "open") place();
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
      >
        <button type="button" onClick={openRename}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4" />
          </svg>
          Renombrar
        </button>
        <button
          type="button"
          className="danger"
          disabled={disabled}
          title={disabled ? "Esperá a que termine la respuesta" : undefined}
          onClick={() => {
            menuRef.current?.hidePopover();
            dialogRef.current?.showModal();
          }}
        >
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
          </svg>
          Eliminar
        </button>
      </div>

      <dialog ref={renameRef} className="conv-confirm" aria-labelledby={renameId}>
        <form onSubmit={submitRename}>
          <h2 id={renameId}>Cambiar el nombre</h2>
          <input
            ref={nameRef}
            type="text"
            aria-labelledby={renameId}
            defaultValue={title}
            maxLength={MAX_TITLE_CHARS}
            required
            autoComplete="off"
          />
          <div>
            <button type="button" onClick={() => renameRef.current?.close()}>
              Cancelar
            </button>
            <button type="submit" className="save">
              Guardar
            </button>
          </div>
        </form>
      </dialog>

      <dialog ref={dialogRef} className="conv-confirm" aria-labelledby={titleId} aria-describedby={textId}>
        <h2 id={titleId}>¿Eliminar esta conversación?</h2>
        <p id={textId}>
          Vas a eliminar <strong>{title}</strong>. No se puede deshacer.
        </p>
        {/* Cancelar va primero para que el foco no arranque en la opción que borra. */}
        <div>
          <button type="button" onClick={() => dialogRef.current?.close()}>
            Cancelar
          </button>
          <button type="button" className="danger" disabled={disabled} onClick={confirmDelete}>
            Eliminar
          </button>
        </div>
      </dialog>
    </>
  );
}
