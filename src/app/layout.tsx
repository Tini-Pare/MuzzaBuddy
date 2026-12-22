import type { Metadata } from "next";
import { Nunito_Sans } from "next/font/google";
import { LOOK_SCRIPT } from "@/components/look";
import "./globals.css";

const nunito = Nunito_Sans({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "MuzzaBot",
  description: "Copiloto de producción para pizzerías: cuántas pizzas de cada sabor vas a vender y qué comprar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // El script cambia los atributos de <html> antes de que React hidrate.
    <html lang="es" className={nunito.variable} suppressHydrationWarning>
      <head>
        {/* Aplica la paleta y el tema guardados antes del primer pintado, para que no parpadee. */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
