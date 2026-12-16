-- Track › Bandeja (Ramón, 16 dic 2026): separa los bookings activos en
--   solo     · se opera solo: en tránsito o por zarpar, naviera sin captcha al día (≤ 3 días),
--              sin pendientes vencidos ni por vencer y sin datos faltantes → te puedes desentender.
--   vigilar  · sin nada vencido, pero depende del correo, de una naviera con captcha/sesión,
--              del coloader o tiene un pendiente que vence en ≤ 3 días.
--   accion   · tiene algo concreto que hacer (pendiente vencido, demora, dato faltante o
--              erróneo, sin ejecutivo, o ya llegó/está en tránsito sin ninguna fuente).
--   cerrar   · en demora y zarpó antes del 15 sep: cerrar una sola vez.
-- Mismos filtros que Track (ejecutivos, estatus, periodo de ATD).
create or replace function public.track_bandeja(
  p_ejecutivos text[] default null,
  p_estatus text[] default null,
  p_atd text[] default null
) returns jsonb
language sql stable
set search_path to 'public'
as $function$
  with e as (
    select e.*
      from track_embarques e
     where (p_ejecutivos is null or cardinality(p_ejecutivos) = 0 or coalesce(e.ejecutivo, 'Sin ejecutivo') = any(p_ejecutivos))
       and (p_estatus is null or cardinality(p_estatus) = 0 or e.status_booking = any(p_estatus))
       and (p_atd is null or cardinality(p_atd) = 0 or e.periodo_atd = any(p_atd))
  ),
  h as (
    select id_booking,
           array_agg(hito || ' · ' || dias_atraso || ' d' order by dias_atraso desc) filter (where estado = 'atrasado') as vencidos,
           array_agg(hito || case when estado = 'hoy' then ' · hoy' else ' · ' || to_char(fecha_plan, 'DD/MM') end order by fecha_plan)
             filter (where estado in ('hoy', 'pronto')) as por_vencer
      from track_hitos
     where id_booking in (select id_booking from e)
     group by id_booking
  ),
  c as (
    select id_booking, max(fecha_correo) as ultimo_correo
      from info_correos
     where id_booking in (select id_booking from e)
     group by id_booking
  ),
  b as (
    select e.id_booking, e.no_booking, e.type, e.fecha, e.cliente, e.ejecutivo, e.etapa, e.etd_atd, e.eta, e.ata,
           e.dias_demora, e.ultimo_dia_libre_demoras, e.semaforo, e.siguiente_hito, e.siguiente_fecha,
           e.status_booking, e.periodo_atd, e.alerta_dato,
           coalesce(nullif(btrim(p.razonsocial), ''), 'Sin naviera en Cargolink') as naviera,
           coalesce(e.type, '') ilike 'LCL%' as lcl,
           t.naviera as rastreo_naviera,
           coalesce(t.ok, false) and t.consultado_at > now() - interval '3 days' as rastreo_al_dia,
           t.naviera in ('WAN HAI', 'HAPAG-LLOYD', 'EMIRATES', 'OOCL') as rastreo_con_sesion,
           t.consultado_at as rastreo_fecha,
           c.ultimo_correo,
           c.ultimo_correo > now() - interval '14 days' as correo_reciente,
           coalesce(h.vencidos, '{}') as vencidos,
           coalesce(h.por_vencer, '{}') as por_vencer
      from e
      join operaciones_maritima o using (id_booking)
      left join proveedores_cargolink p on p.id_proveedor::text = o.datos->>'buque_carrier'
      left join tracking_naviera t on t.id_booking = e.id_booking
      left join h on h.id_booking = e.id_booking
      left join c on c.id_booking = e.id_booking
  ),
  m as (
    select b.*,
           array_remove(array[
             case when etapa = 'En demora' then 'En demora' || coalesce(' · ' || dias_demora || ' d', '') end,
             alerta_dato,
             case when coalesce(ejecutivo, '') = '' and alerta_dato is distinct from 'Sin ejecutivo' then 'Sin ejecutivo' end,
             case when etapa in ('En tránsito', 'En puerto') and not rastreo_al_dia and not coalesce(correo_reciente, false)
                  then 'Sin información: ni naviera ni correo' end
           ]::text[] || vencidos, null) as motivos
      from b
  )
  select coalesce(jsonb_agg(r order by r.orden, r.fecha nulls last, r.no_booking), '[]'::jsonb)
  from (
    select m.*,
           case
             when etapa = 'En demora' and periodo_atd = 'antes' then 'cerrar'
             when cardinality(motivos) > 0 then 'accion'
             when etapa in ('En tránsito', 'Por zarpar') and rastreo_al_dia and not coalesce(rastreo_con_sesion, false)
                  and cardinality(por_vencer) = 0 then 'solo'
             else 'vigilar'
           end as grupo,
           -- Por qué se vigila (solo para el grupo vigilar).
           array_remove(array[
             case when cardinality(por_vencer) > 0 then 'Vence pronto: ' || array_to_string(por_vencer, ', ') end,
             case when rastreo_al_dia and rastreo_con_sesion then 'Naviera con captcha o sesión (' || rastreo_naviera || ')' end,
             case when not rastreo_al_dia and lcl and coalesce(correo_reciente, false) then 'LCL: solo avisos del coloader por correo' end,
             case when not rastreo_al_dia and not lcl and coalesce(correo_reciente, false) then 'Solo correo: la naviera no respondió' end,
             case when not rastreo_al_dia and not coalesce(correo_reciente, false) then 'Aún sin información (por zarpar)' end,
             case when etapa = 'En puerto' then 'En puerto: ' || coalesce(siguiente_hito, 'siguiente paso') end
           ]::text[], null) as vigilar_por,
           case when etapa = 'En demora' and periodo_atd = 'antes' then 4
                when cardinality(motivos) > 0 then 1
                when etapa in ('En tránsito', 'Por zarpar') and rastreo_al_dia and not coalesce(rastreo_con_sesion, false) and cardinality(por_vencer) = 0 then 3
                else 2 end as orden
      from m
  ) r;
$function$;

grant execute on function public.track_bandeja(text[], text[], text[]) to authenticated;
revoke execute on function public.track_bandeja(text[], text[], text[]) from public, anon;
