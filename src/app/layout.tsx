import type { Metadata, Viewport } from "next";
import { Nunito_Sans } from "next/font/google";
import { LOOK_SCRIPT } from "@/components/look";
import "./globals.css";

const nunito = Nunito_Sans({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
});

const title = "MuzzaBot";
const description = "Copiloto de producción para pizzerías: cuántas pizzas de cada sabor vas a vender y qué comprar.";

export const metadata: Metadata = {
  // La vista previa de un link necesita la dirección completa de la imagen (opengraph-image.png).
  metadataBase: new URL("https://muzzabuddy.vercel.app"),
  title,
  description,
  openGraph: { title, description, siteName: title, locale: "es_AR", type: "website" },
  twitter: { card: "summary_large_image" },
};

// En Android, al abrir el teclado la página se achica: así los botones de las ventanas quedan arriba de él.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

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
