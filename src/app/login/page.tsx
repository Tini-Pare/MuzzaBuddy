import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";
import { Mascot } from "@/components/Mascot";

export const metadata: Metadata = { title: "Entrar a MuzzaBot" };

export default function LoginPage() {
  return (
    <main className="login">
      <Mascot />
      <h1>MuzzaBot</h1>
      <p>Entrá para ver las ventas y las compras del local.</p>
      <LoginForm />
    </main>
  );
}
