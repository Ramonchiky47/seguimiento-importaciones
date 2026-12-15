-- Track › Por naviera (Ramón, 15 dic 2026): bookings agrupados por la naviera
-- de Cargolink con el resultado del último rastreo, para asegurar que los de
-- navieras sin rastreo automático se capturen a mano. Mismos filtros que Track.
create or replace function public.track_por_naviera(
  p_ejecutivos text[] default null,
  p_estatus text[] default null,
  p_atd text[] default null
) returns jsonb
language sql stable
set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(r order by r.fecha nulls last, r.no_booking), '[]'::jsonb)
  from (
    select e.id_booking, e.no_booking, e.type, e.fecha, e.cliente, e.ejecutivo, e.etapa,
           e.etd_atd, e.eta, e.ata, e.pendientes, e.semaforo, e.max_dias_atraso,
           e.siguiente_hito, e.siguiente_fecha, e.status_booking,
           coalesce(nullif(btrim(p.razonsocial), ''), 'Sin naviera en Cargolink') as naviera,
           t.naviera as rastreo_naviera,
           t.ok as rastreo_ok,
           t.error as rastreo_error,
           t.consultado_at as rastreo_fecha,
           t.ultimo_evento as rastreo_evento
      from track_embarques e
      join operaciones_maritima o using (id_booking)
      left join proveedores_cargolink p on p.id_proveedor::text = o.datos->>'buque_carrier'
      left join tracking_naviera t on t.id_booking = e.id_booking
     where (p_ejecutivos is null or cardinality(p_ejecutivos) = 0 or coalesce(e.ejecutivo, 'Sin ejecutivo') = any(p_ejecutivos))
       and (p_estatus is null or cardinality(p_estatus) = 0 or e.status_booking = any(p_estatus))
       and (p_atd is null or cardinality(p_atd) = 0 or e.periodo_atd = any(p_atd))
  ) r;
$function$;

grant execute on function public.track_por_naviera(text[], text[], text[]) to authenticated;

revoke execute on function public.track_por_naviera(text[], text[], text[]) from public, anon;
