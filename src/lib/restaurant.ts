// El local de la demo. Es el mismo que carga supabase/seed.sql (tabla restaurants).
// La app es de un solo local y sin login, así que estos datos viven en el código
// para no consultar la base en cada llamada a una API externa.
export const DEMO_RESTAURANT = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Pomodoro & Basilico",
  lat: -34.5885,
  lon: -58.4306,
  timezone: "America/Argentina/Buenos_Aires",
  countryCode: "AR",
} as const;
