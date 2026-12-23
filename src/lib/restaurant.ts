// El local de la demo. Es el mismo que carga supabase/seed.sql (tabla restaurants).
// La app es de un solo local, así que lo que no cambia vive en el código. La
// ubicación y los horarios se editan en "Administrador": ver data/restaurant.ts.
export const DEMO_RESTAURANT = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Pomodoro & Basilico",
  timezone: "America/Argentina/Buenos_Aires",
  countryCode: "AR",
} as const;
