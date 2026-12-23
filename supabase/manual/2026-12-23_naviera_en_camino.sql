-- Track y portal: una ATA no cuenta como llegada mientras la naviera diga que el buque sigue
-- en camino (Ramón, 23 dic 2026). Cargolink copia la ETA en el campo de ATA; cuando el buque se
-- retrasa, esa fecha pasa y Track y el portal lo daban por llegado (13 casos el 23 dic 2026).
--
-- La regla vive en un solo lugar: operaciones_maritima_vista.naviera_en_camino. Es verdadera si
-- la última consulta buena a la naviera (de los últimos 14 días) no reporta arribo y da una ETA
-- posterior a la ATA, de hoy en adelante. No aplica si:
--   · el vacío ya regresó, o la ETA queda a más de 45 días de la ATA (el contenedor ya viaja en otro embarque);
--   · la ATA está finalizada y la diferencia es de un día (misma tolerancia que arribo_confirmado.py).
-- La ATA de Cargolink se sigue mostrando y editando igual; solo deja de contar como arribo.
--
-- Aplicado como migración naviera_en_camino. Se edita la definición viva (igual que
-- 2026-12-14_track_hitos_ata_real.sql) y se detiene si no encuentra exactamente lo esperado.
-- Para revertir sin tocar nada más: en operaciones_maritima_vista cambiar
-- "nc.nc_id IS NOT NULL AS naviera_en_camino" por "false AS naviera_en_camino" y quitar
-- "nc.nc_id IS NULL AND" de los dos CASE; con eso todo lo demás vuelve a como estaba.

set local lock_timeout = '10s';

create function pg_temp.cambia(d text, viejo text, nuevo text, veces int) returns text language plpgsql as $f$
declare n int := (length(d) - length(replace(d, viejo, ''))) / length(viejo);
begin
  if n <> veces then raise exception 'Se esperaban % coincidencias y hay %: %', veces, n, viejo; end if;
  return replace(d, viejo, nuevo);
end $f$;

do $$
declare
  hoy constant text := '(now() AT TIME ZONE ''America/Mexico_City''::text)::date';
  d text;
begin
  -- 1) Vista base: la regla, y sin último día libre ni demora mientras no llegue.
  d := pg_get_viewdef('public.operaciones_maritima_vista'::regclass, true);
  d := pg_temp.cambia(d, 'WHEN ata IS NOT NULL AND dias_libres_demora > 0', 'WHEN ata IS NOT NULL AND nc.nc_id IS NULL AND dias_libres_demora > 0', 2);
  d := pg_temp.cambia(d, E'his_mov_mercancia\n   FROM operaciones_maritima o\n',
    E'his_mov_mercancia,\n    nc.nc_id IS NOT NULL AS naviera_en_camino\n   FROM operaciones_maritima o\n'
    || E'     LEFT JOIN ( SELECT t.id_booking AS nc_id, t.eta_naviera AS nc_eta\n'
    || E'           FROM tracking_naviera t\n'
    || E'          WHERE t.ok AND t.ata_naviera IS NULL AND t.eta_naviera >= ' || hoy || E'\n'
    || E'            AND t.consultado_at >= (now() - ''14 days''::interval)) nc\n'
    || E'       ON nc.nc_id = o.id_booking AND o.regreso_vacio IS NULL\n'
    || E'      AND o.ata < nc.nc_eta AND (nc.nc_eta - o.ata) <= 45\n'
    || E'      AND (o.his_mov_ata IS DISTINCT FROM ''FINALIZADO''::text OR (nc.nc_eta - o.ata) > 1)\n', 1);
  execute 'create or replace view public.operaciones_maritima_vista with (security_invoker = true) as ' || d;

  -- 2) Hitos: ATA, Aviso de ATA, días libres y desconsolidación parten de esta ATA.
  d := pg_get_viewdef('public.track_hitos'::regclass, true);
  d := pg_temp.cambia(d, 'WHEN o.ata <= ' || hoy || ' THEN o.ata', 'WHEN o.ata <= ' || hoy || ' AND NOT o.naviera_en_camino THEN o.ata', 1);
  execute 'create or replace view public.track_hitos with (security_invoker = true) as ' || d;

  -- 3) Embarques: la etapa sigue "En tránsito".
  d := pg_get_viewdef('public.track_embarques'::regclass, true);
  d := pg_temp.cambia(d, 'WHEN o.ata IS NOT NULL AND o.ata <= o.hoy', 'WHEN o.ata IS NOT NULL AND o.ata <= o.hoy AND NOT o.naviera_en_camino', 2);
  d := pg_temp.cambia(d, E'v.sin_dias_libres,\n            NULL::text AS operativo_cargolink', E'v.sin_dias_libres,\n            v.naviera_en_camino,\n            NULL::text AS operativo_cargolink', 1);
  d := pg_temp.cambia(d, E'o.sin_dias_libres\n   FROM ( SELECT v.id_booking', E'o.sin_dias_libres,\n    o.naviera_en_camino\n   FROM ( SELECT v.id_booking', 1);
  execute 'create or replace view public.track_embarques with (security_invoker = true) as ' || d;

  -- 4) Funciones que comparaban la ATA con hoy por su cuenta.
  d := pg_get_functiondef('public.track_vacios(text[],text[],text[])'::regprocedure);
  execute pg_temp.cambia(d, 'where e.ata is not null and e.ata <= (now() at time zone ''America/Mexico_City'')::date',
    'where e.ata is not null and e.ata <= (now() at time zone ''America/Mexico_City'')::date and not e.naviera_en_camino', 1);

  d := pg_get_functiondef('public.track_conteos_q(text[],text[],text[],text)'::regprocedure);
  execute pg_temp.cambia(d, 'and ata is not null and ata <= hoy)', 'and ata is not null and ata <= hoy and not naviera_en_camino)', 1);

  d := pg_get_functiondef('public.reporte_operativos(date,date,text,text,text,text)'::regprocedure);
  execute pg_temp.cambia(d, 'sin_dias_libres and ata <= current_date', 'sin_dias_libres and ata <= current_date and not naviera_en_camino', 2);

  d := pg_get_functiondef('public.reporte_operativos_estatus(text,text,text,text)'::regprocedure);
  d := pg_temp.cambia(d, 'v.sin_dias_libres and v.ata <= current_date', 'v.sin_dias_libres and v.ata <= current_date and not v.naviera_en_camino', 1);
  execute pg_temp.cambia(d, '''eta'', eta, ''ata'', ata,', '''eta'', eta, ''ata'', case when not naviera_en_camino then ata end,', 1);

  -- 5) Portal de clientes: sin ATA mientras siga en camino (muestra la llegada estimada).
  d := pg_get_functiondef('public._portal_embarques(text)'::regprocedure);
  execute pg_temp.cambia(d, '''eta'', v.eta, ''ata'', v.ata,', '''eta'', v.eta, ''ata'', case when not v.naviera_en_camino then v.ata end,', 1);

  -- 6) Listas de Track que muestran la columna ATA: reciben la marca para decir "Sin confirmar".
  d := pg_get_functiondef('public.track_bandeja(text[],text[],text[])'::regprocedure);
  execute pg_temp.cambia(d, 'e.dias_demora, e.ultimo_dia_libre_demoras, e.semaforo', 'e.naviera_en_camino, e.dias_demora, e.ultimo_dia_libre_demoras, e.semaforo', 1);

  d := pg_get_functiondef('public.track_por_naviera(text[],text[],text[])'::regprocedure);
  execute pg_temp.cambia(d, 'e.etd_atd, e.eta, e.ata, e.pendientes', 'e.etd_atd, e.eta, e.ata, e.naviera_en_camino, e.pendientes', 1);
end $$;

comment on column public.operaciones_maritima_vista.naviera_en_camino is
  'La ATA de Cargolink no cuenta como arribo: la naviera da una ETA posterior y no reporta la llegada (Ramón, 23 dic 2026)';
