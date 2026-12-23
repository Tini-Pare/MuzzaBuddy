-- Horario de cada turno, para que el local lo cambie desde su perfil.
-- Son horas enteras porque el pronóstico viene por hora: el turno va desde
-- "from" (incluida) hasta "to" (sin incluir). Los valores por defecto son los
-- que antes estaban fijos en el código, así el local existente no cambia.
alter table public.restaurants
  add column mediodia_from smallint not null default 11,
  add column mediodia_to   smallint not null default 16,
  add column noche_from    smallint not null default 19,
  add column noche_to      smallint not null default 24,
  add constraint restaurants_shift_hours_check check (
    0 <= mediodia_from and mediodia_from < mediodia_to
    and mediodia_to <= noche_from
    and noche_from < noche_to and noche_to <= 24
  );
