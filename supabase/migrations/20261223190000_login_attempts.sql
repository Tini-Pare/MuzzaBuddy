-- Límite de intentos para entrar y para cambiar la contraseña. Está en la base
-- y no en memoria porque en Vercel hay varias instancias: así todas comparten la
-- cuenta y no se pierde al reiniciar.
--   * Por IP: 5 intentos fallidos cada 10 minutos.
--   * Por cuenta: 20 por minuto entre todas las IP, para quien cambia de IP. La
--     espera es corta a propósito: con una larga, cualquiera podría dejar afuera
--     al dueño de la cuenta fallando a su nombre.
create table public.login_attempts (
  id         uuid primary key default gen_random_uuid(),
  ip         text not null,
  username   text not null,
  created_at timestamptz not null default now()
);

alter table public.login_attempts enable row level security;

-- Anota un intento antes de mirar la contraseña. Devuelve su id, o los segundos
-- a esperar si se pasó del límite. Si la contraseña es correcta, el servidor
-- borra la fila: solo quedan los fallidos. Los frenados no se anotan, así que
-- insistir no alarga la espera.
create function public.start_login_attempt(p_ip text, p_username text)
returns table (attempt_id uuid, retry_after_seconds integer)
language plpgsql
set search_path = ''
as $$
declare
  free_at timestamptz;
begin
  -- De a uno: sin esto, muchos pedidos a la vez contarían lo mismo y pasarían todos.
  lock table public.login_attempts in share row exclusive mode;

  delete from public.login_attempts where created_at <= now() - interval '10 minutes';

  -- Cuándo se libera el primer lugar de cada límite que esté completo.
  select greatest(
    (select min(created_at) + interval '10 minutes' from public.login_attempts
      where ip = p_ip having count(*) >= 5),
    (select min(created_at) + interval '1 minute' from public.login_attempts
      where username = p_username and created_at > now() - interval '1 minute' having count(*) >= 20)
  ) into free_at;

  if free_at is not null then
    return query select null::uuid, greatest(1, ceil(extract(epoch from free_at - now())))::integer;
    return;
  end if;

  return query
    insert into public.login_attempts (ip, username) values (p_ip, p_username)
    returning id, null::integer;
end;
$$;

-- Solo el servidor: con la clave pública no se puede llamar.
revoke execute on function public.start_login_attempt(text, text) from public, anon, authenticated;
grant execute on function public.start_login_attempt(text, text) to service_role;
