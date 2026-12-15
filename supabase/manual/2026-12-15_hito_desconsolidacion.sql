-- Hito 12 "Desconsolidación" solo para bookings LCLI (Ramón, 15 dic 2026).
-- Fecha compromiso: ATA real + 3 días. Se da por hecho cuando el estatus del
-- coloader capturado en Track es "Disponible en almacén" o "Entregado".
do $mig$
declare d text;
begin
  d := pg_get_viewdef('public.track_hitos'::regclass);
  d := replace(d, 'AS es_lcl',
    $r$AS es_lcl,
            (o.no_booking ~~ '%LCLI'::text) AS es_lcli,
            ( SELECT COALESCE(ce.fecha, ((ce.created_at AT TIME ZONE 'America/Mexico_City'::text))::date)
                   FROM coloader_estatus ce
                  WHERE ce.id_booking = o.id_booking AND ce.estatus = ANY (ARRAY['disponible'::text, 'entregado'::text])
                  ORDER BY ce.created_at
                 LIMIT 1) AS f_descon$r$);
  d := replace(d, ')) x(orden',
    $r$), (12,'Desconsolidación'::text,'ATA + 3 días'::text,(b.ata + 3),(b.f_descon IS NOT NULL),b.f_descon,false,b.es_lcli,NULL::text)) x(orden$r$);
  d := replace(d, 'WHEN 11 THEN 15', 'WHEN 11 THEN 15 WHEN 12 THEN 85');
  execute 'create or replace view public.track_hitos with (security_invoker = true) as ' || d;
end
$mig$;
