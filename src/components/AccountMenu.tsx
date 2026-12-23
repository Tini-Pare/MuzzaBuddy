"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import "./ConversationMenu.css";
import type { DialogHandle } from "./dialogHandle";
import { ImportDialog } from "./ImportDialog";
import { ProductDialog } from "./ProductDialog";
import { RecipesDialog } from "./RecipesDialog";

type Props = {
  settingsHref: string;
  /** Antes de ir a la configuración. */
  onSettings: () => void;
};

/** El perfil de la barra lateral: abre un menú para importar ventas, ver y editar las recetas, agregar un producto, ir a la configuración o salir. */
export function AccountMenu({ settingsHref, onSettings }: Props) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<DialogHandle>(null);
  const recipesRef = useRef<DialogHandle>(null);
  const productRef = useRef<DialogHandle>(null);
  const [open, setOpen] = useState(false);

  // El menú queda fijo en la pantalla: si cambia el tamaño, se cierra para no quedar suelto.
  useEffect(() => {
    if (!open) return;
    const close = () => menuRef.current?.hidePopover();
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [open]);

  // Se abre hacia arriba, del mismo ancho que el perfil, que está al pie de la barra.
  function place() {
    const button = buttonRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!button || !menu) return;
    menu.style.left = `${button.left}px`;
    menu.style.width = `${button.width}px`;
    menu.style.bottom = `${window.innerHeight - button.top + 6}px`;
  }

  // Primero se cierra el menú, así al cerrar la ventana el foco vuelve al perfil.
  function openDialog(dialog: RefObject<DialogHandle | null>) {
    menuRef.current?.hidePopover();
    dialog.current?.open();
  }

  return (
    <>
      <button ref={buttonRef} type="button" className="local" aria-expanded={open} popoverTarget={menuId}>
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c.8-3.6 4-5.5 8-5.5s7.2 1.9 8 5.5" />
        </svg>
        <span className="who">
          <b>Administrador</b>
          <small>Pomodoro &amp; Basilico</small>
        </span>
        <svg className="i chev" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 15l6-6 6 6" />
        </svg>
      </button>

      <div
        id={menuId}
        ref={menuRef}
        popover="auto"
        className="conv-menu account-menu"
        onBeforeToggle={(e) => {
          if (e.newState === "open") place();
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
      >
        <button type="button" onClick={() => openDialog(importRef)}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V4M7 9l5-5 5 5M4 15v5h16v-5" />
          </svg>
          Importar ventas
        </button>
        <button type="button" onClick={() => openDialog(recipesRef)}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h3" />
          </svg>
          Recetas
        </button>
        <button type="button" onClick={() => openDialog(productRef)}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v8M8 12h8" />
          </svg>
          Nuevo producto
        </button>
        <Link href={settingsHref} prefetch={false} onNavigate={onSettings}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
            <circle cx="16" cy="7" r="3" />
            <circle cx="8" cy="17" r="3" />
          </svg>
          Configuración
        </Link>
        <form action="/api/logout" method="post">
          <button type="submit">
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4" />
            </svg>
            Salir de la cuenta
          </button>
        </form>
      </div>

      {/* Fuera del menú: al abrir una ventana el menú se cierra y escondería lo que tenga adentro. */}
      <ImportDialog ref={importRef} />
      <RecipesDialog ref={recipesRef} />
      <ProductDialog ref={productRef} />
    </>
  );
}
