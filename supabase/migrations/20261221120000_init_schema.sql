-- =============================================================================
-- MuzzaBot: copiloto de operaciones para restaurantes con delivery propio
-- Migración inicial: chat persistente, feedback, observabilidad de tools,
-- historial de ventas por turno y por sabor, recetas, insumos y listas de compras.
-- =============================================================================
-- Convenciones:
--   * snake_case, plural, PK uuid con gen_random_uuid() salvo messages.id
--     (lo genera el Vercel AI SDK en el cliente/servidor y es un string).
--   * Valores cerrados con CHECK en lugar de ENUM de Postgres: se evolucionan
--     con un ALTER sin migrar tipos, y el mismo set vive en los schemas de Zod.
--   * timestamptz siempre (se guarda en UTC); las fechas de negocio (día del
--     turno) son date en hora de Buenos Aires.
--   * RLS activado en todas las tablas y SIN políticas: la clave anon no puede
--     leer ni escribir nada. Solo el servidor (route handlers de Next.js con la
--     service_role key) accede, porque service_role saltea RLS.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Helper: mantener updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- restaurants: el local y su ubicación (coordenadas para el pronóstico).
-- -----------------------------------------------------------------------------
create table public.restaurants (
  id                         uuid primary key default gen_random_uuid(),
  name                       text not null check (length(name) between 1 and 120),
  timezone                   text not null default 'America/Argentina/Buenos_Aires',
  country_code               char(2) not null default 'AR',  -- para Nager.Date
  lat                        double precision not null check (lat between -90 and 90),
  lon                        double precision not null check (lon between -180 and 180),
  address                    text,
  created_at                 timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- conversations / messages: historial persistente del chat.
-- messages.parts guarda el array "parts" del UIMessage del AI SDK tal cual
-- (texto, tool calls, tool results), así se puede rehidratar useChat sin
-- reconstruir nada.
-- -----------------------------------------------------------------------------
create table public.conversations (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  title          text check (title is null or length(title) <= 200),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index conversations_restaurant_updated_idx
  on public.conversations (restaurant_id, updated_at desc);

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.messages (
  id               text primary key check (length(id) between 1 and 100),
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  -- seq da un orden total y estable: dos mensajes insertados en la misma
  -- transacción tienen el mismo now(), y ordenar solo por created_at empata.
  seq              bigint generated always as identity,
  role             text not null check (role in ('user', 'assistant', 'system')),
  parts            jsonb not null check (jsonb_typeof(parts) = 'array'),
  -- Datos de observabilidad del turno del asistente: modelo, tokens, latencia,
  -- finishReason. Libre a propósito; el schema lo fija Zod en la app.
  metadata         jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at       timestamptz not null default now()
);

create index messages_conversation_seq_idx
  on public.messages (conversation_id, seq);

-- Tocar la conversación cada vez que entra un mensaje (para ordenar el
-- listado de chats por actividad reciente).
create or replace function public.touch_conversation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.conversations
     set updated_at = now()
   where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- -----------------------------------------------------------------------------
-- message_feedback: pulgar arriba/abajo por respuesta del asistente.
-- Una fila por mensaje (la app no tiene usuarios): votar de nuevo hace upsert.
-- -----------------------------------------------------------------------------
create table public.message_feedback (
  id          uuid primary key default gen_random_uuid(),
  message_id  text not null unique references public.messages(id) on delete cascade,
  rating      smallint not null check (rating in (-1, 1)),
  comment     text check (comment is null or length(comment) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger message_feedback_set_updated_at
  before update on public.message_feedback
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- tool_runs: una fila por ejecución de tool. Sirve para el panel de debug,
-- para observabilidad (latencia, errores HTTP, rate limits) y para citar
-- fuentes (source_url + fetched_at).
-- -----------------------------------------------------------------------------
create table public.tool_runs (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid references public.conversations(id) on delete cascade,
  message_id       text references public.messages(id) on delete set null,
  tool_call_id     text,  -- toolCallId del AI SDK, para cruzar con messages.parts
  -- Sin lista cerrada: las tools cambian más seguido que el esquema y el
  -- nombre ya lo valida Zod en la app.
  tool_name        text not null check (tool_name ~ '^[a-zA-Z][a-zA-Z0-9_]{0,63}$'),
  input            jsonb not null default '{}'::jsonb,
  output           jsonb,
  status           text not null check (status in ('ok', 'error', 'timeout', 'rate_limited', 'invalid_response')),
  http_status      smallint check (http_status is null or http_status between 100 and 599),
  latency_ms       integer check (latency_ms is null or latency_ms >= 0),
  error_message    text,
  source_url       text,
  fetched_at       timestamptz,
  created_at       timestamptz not null default now()
);

create index tool_runs_conversation_created_idx
  on public.tool_runs (conversation_id, created_at desc);
create index tool_runs_tool_status_idx
  on public.tool_runs (tool_name, status, created_at desc);

-- -----------------------------------------------------------------------------
-- football_matches: calendario de partidos importantes. No hay una API
-- gratuita confiable del fútbol argentino, así que se carga a mano (o por
-- seed). Sirve para saber si el turno a predecir tiene partido.
-- -----------------------------------------------------------------------------
create table public.football_matches (
  id           uuid primary key default gen_random_uuid(),
  kickoff_at   timestamptz not null,
  home_team    text not null check (length(home_team) between 1 and 80),
  away_team    text not null check (length(away_team) between 1 and 80),
  competition  text not null check (length(competition) between 1 and 80),
  importance   text not null default 'alta' check (importance in ('alta', 'media')),
  source       text not null default 'manual' check (source in ('manual', 'fixture_oficial', 'simulado')),
  created_at   timestamptz not null default now(),
  unique (kickoff_at, home_team, away_team)
);

create index football_matches_kickoff_idx on public.football_matches (kickoff_at);

-- -----------------------------------------------------------------------------
-- shift_history: una fila = un turno de un día. Guarda el resultado total y
-- la foto de las variables explicativas (clima, feriado, partido). El detalle
-- por sabor está en shift_product_sales.
-- -----------------------------------------------------------------------------
create table public.shift_history (
  id                    uuid primary key default gen_random_uuid(),
  restaurant_id         uuid not null references public.restaurants(id) on delete cascade,
  shift_date            date not null,
  shift                 text not null check (shift in ('mediodia', 'noche')),
  -- 1 = lunes ... 7 = domingo (ISO). Generada: no puede quedar desalineada.
  day_of_week           smallint generated always as (extract(isodow from shift_date)::smallint) stored,
  -- Resultado observado: tickets (un pedido puede llevar varias pizzas)
  orders_count          integer not null check (orders_count >= 0),
  -- Variables explicativas
  temperature_c         numeric(4,1) not null check (temperature_c between -20 and 50),
  precipitation_mm      numeric(5,1) not null default 0 check (precipitation_mm >= 0),
  is_holiday            boolean not null default false,
  holiday_name          text,
  is_big_match          boolean not null default false,
  match_id              uuid references public.football_matches(id) on delete set null,
  weather_source        text not null default 'simulated' check (weather_source in ('simulated', 'open-meteo')),
  created_at            timestamptz not null default now(),
  unique (restaurant_id, shift_date, shift),
  check (is_holiday or holiday_name is null),
  check (is_big_match or match_id is null)
);
-- El unique (restaurant_id, shift_date, shift) ya crea el índice que usa
-- predictDemand para leer "los turnos parecidos de este local".

-- -----------------------------------------------------------------------------
-- products: la carta (sabores). ingredients: insumos que se compran.
-- recipe_items: cuánto de cada insumo lleva una unidad de producto.
-- Con esto, "pizzas que se van a vender" se convierte en "kilos a comprar"
-- con una multiplicación en TypeScript, fuera del LLM.
-- -----------------------------------------------------------------------------
create table public.products (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  name           text not null check (length(name) between 1 and 80),
  category       text not null default 'pizza' check (category in ('pizza', 'empanada', 'bebida', 'postre', 'otro')),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (restaurant_id, name)
);

create table public.ingredients (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid not null references public.restaurants(id) on delete cascade,
  name              text not null check (length(name) between 1 and 80),
  unit              text not null check (unit in ('kg', 'l', 'unidad')),
  -- Cómo lo vende el proveedor: se compra en múltiplos de pack_size.
  pack_size         numeric(8,3) check (pack_size is null or pack_size > 0),
  pack_label        text,
  -- Stock contado por el encargado. Una sola foto: no es un sistema de
  -- inventario, solo lo que hace falta para restar de la necesidad.
  stock_on_hand     numeric(10,3) not null default 0 check (stock_on_hand >= 0),
  stock_counted_at  timestamptz,
  created_at        timestamptz not null default now(),
  unique (restaurant_id, name),
  check ((pack_size is null) = (pack_label is null))
);

create table public.recipe_items (
  product_id     uuid not null references public.products(id) on delete cascade,
  ingredient_id  uuid not null references public.ingredients(id) on delete restrict,
  quantity       numeric(8,3) not null check (quantity > 0),  -- en la unidad del insumo, por unidad de producto
  primary key (product_id, ingredient_id)
);

create index recipe_items_ingredient_idx on public.recipe_items (ingredient_id);

-- -----------------------------------------------------------------------------
-- shift_product_sales: unidades vendidas de cada sabor en cada turno.
-- Es lo que permite responder "los viernes se venden más napolitanas".
-- -----------------------------------------------------------------------------
create table public.shift_product_sales (
  shift_history_id  uuid not null references public.shift_history(id) on delete cascade,
  product_id        uuid not null references public.products(id) on delete cascade,
  units_sold        integer not null check (units_sold >= 0),
  primary key (shift_history_id, product_id)
);

create index shift_product_sales_product_idx on public.shift_product_sales (product_id);

-- -----------------------------------------------------------------------------
-- shopping_lists / shopping_list_items: la lista de compras que propone el
-- copiloto para uno o más turnos. Se guarda para mostrarla, citarla en el
-- resumen del día y marcarla como comprada.
-- -----------------------------------------------------------------------------
create table public.shopping_lists (
  id               uuid primary key default gen_random_uuid(),
  restaurant_id    uuid not null references public.restaurants(id) on delete cascade,
  conversation_id  uuid references public.conversations(id) on delete set null,
  target_date      date not null,
  shifts           text[] not null check (shifts <@ array['mediodia', 'noche']::text[] and cardinality(shifts) > 0),
  status           text not null default 'proposed' check (status in ('proposed', 'purchased', 'discarded')),
  -- Pizzas predichas por sabor y cómo se calcularon (turnos usados, promedio).
  forecast         jsonb not null default '{}'::jsonb check (jsonb_typeof(forecast) = 'object'),
  created_at       timestamptz not null default now()
);

create index shopping_lists_restaurant_date_idx
  on public.shopping_lists (restaurant_id, target_date desc);

create table public.shopping_list_items (
  shopping_list_id  uuid not null references public.shopping_lists(id) on delete cascade,
  ingredient_id     uuid not null references public.ingredients(id) on delete restrict,
  required_qty      numeric(10,3) not null check (required_qty >= 0),
  stock_qty         numeric(10,3) not null check (stock_qty >= 0),
  to_buy_qty        numeric(10,3) not null check (to_buy_qty >= 0),
  packs             integer check (packs is null or packs >= 0),
  primary key (shopping_list_id, ingredient_id)
);

-- -----------------------------------------------------------------------------
-- Seguridad: RLS sin políticas en todas las tablas.
-- -----------------------------------------------------------------------------
alter table public.restaurants       enable row level security;
alter table public.conversations     enable row level security;
alter table public.messages          enable row level security;
alter table public.message_feedback  enable row level security;
alter table public.tool_runs         enable row level security;
alter table public.football_matches     enable row level security;
alter table public.shift_history        enable row level security;
alter table public.products             enable row level security;
alter table public.ingredients          enable row level security;
alter table public.recipe_items         enable row level security;
alter table public.shift_product_sales  enable row level security;
alter table public.shopping_lists       enable row level security;
alter table public.shopping_list_items  enable row level security;

-- Las funciones de trigger no necesitan exponerse por la API.
revoke execute on function public.set_updated_at()      from anon, authenticated;
revoke execute on function public.touch_conversation()  from anon, authenticated;
