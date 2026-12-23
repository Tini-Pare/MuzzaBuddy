// Asocia lo que escribe el encargado ("muzzas", "napo", "morrones") con un
// nombre de la base. Es código, no el modelo, el que decide a qué producto o
// insumo corresponde cada palabra.

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Saca el plural de cada palabra: "napolitanas" → "napolitana", "morrones" → "morron". */
function singular(text: string): string {
  return text
    .split(" ")
    .map((w) =>
      w.length > 4 && w.endsWith("es") && !w.endsWith("ses")
        ? w.slice(0, -2)
        : w.length > 3 && w.endsWith("s")
          ? w.slice(0, -1)
          : w,
    )
    .join(" ");
}

export const PRODUCT_ALIASES: Record<string, string[]> = {
  Muzzarella: ["muzza", "mozzarella", "mozarella", "muzarella", "muzzarela", "mozzarela", "muzarela", "comun"],
  Napolitana: ["napo", "neapolitana"],
  "Jamón y morrones": ["jamon y morron", "jym", "jamon morron", "jamon"],
  Fugazzeta: ["fuga", "fugazeta", "fugazzetta"],
  Calabresa: ["calabre"],
  "Cuatro quesos": ["4 queso", "cuatro queso", "4q"],
};

export const INGREDIENT_ALIASES: Record<string, string[]> = {
  Harina: ["harina 000", "harina 0000"],
  Muzzarella: [
    "muzza",
    "mozzarella",
    "mozarella",
    "muzarella",
    "muzzarela",
    "mozzarela",
    "muzarela",
    "queso muzzarella",
  ],
  "Salsa de tomate": ["salsa", "pure de tomate", "tomate triturado"],
  Tomate: ["tomate fresco", "tomate perita"],
  Jamón: ["jamon cocido"],
  Morrón: ["morron", "pimiento", "morron rojo"],
  Cebolla: [],
  Longaniza: ["calabresa", "longaniza calabresa"],
  "Otros quesos": ["queso", "otro queso", "roquefort", "provolone", "parmesano"],
  Cajas: ["caja", "caja de pizza"],
};

/**
 * Devuelve el nombre de `names` que corresponde a `input`, o null si no hay
 * uno solo que coincida. Prueba: nombre exacto, alias y, por último, un único
 * nombre que empiece con lo escrito.
 */
export function matchName(input: string, names: string[], aliases: Record<string, string[]> = {}): string | null {
  const wanted = singular(normalize(input));
  if (!wanted) return null;
  for (const name of names) {
    const keys = [name, ...(aliases[name] ?? [])].map((k) => singular(normalize(k)));
    if (keys.includes(wanted)) return name;
  }
  const prefix = names.filter((n) => singular(normalize(n)).startsWith(wanted));
  return prefix.length === 1 ? prefix[0] : null;
}
