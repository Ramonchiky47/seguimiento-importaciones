-- track_hitos: el ATA solo cuenta como arribo si su fecha ya pasó (Ramón, 14 dic 2026).
-- Cargolink deja el ATA igual a la ETA con fecha futura; antes eso marcaba la etapa ATA
-- como hecha y las tareas como "Crítico · ya arribó". Aplicado como migración
-- track_hitos_ata_solo_si_ya_paso. Para revertir: volver a poner "o.ata," en el CTE base.
do $$
declare d text := pg_get_viewdef('public.track_hitos'::regclass);
begin
  d := replace(d, E'            o.ata,\n            o.revalidacion',
    E'            CASE WHEN o.ata <= ((now() AT TIME ZONE ''America/Mexico_City''::text))::date THEN o.ata ELSE NULL::date END AS ata,\n            o.revalidacion');
  if position('CASE WHEN o.ata <=' in d) = 0 then raise exception 'no se encontró o.ata en track_hitos'; end if;
  execute 'create or replace view public.track_hitos with (security_invoker = true) as ' || d;
end $$;
