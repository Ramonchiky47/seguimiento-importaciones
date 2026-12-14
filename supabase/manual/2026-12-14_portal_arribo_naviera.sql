-- Portal de clientes: _portal_embarques también entrega si hay rastreo de naviera (nr)
-- y el arribo que reporta la naviera (nata), para no tomar la ETA como llegada.
-- Aplicado como migración portal_arribo_confirmado_naviera (14 dic 2026).
CREATE OR REPLACE FUNCTION public._portal_embarques(p_clave text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x order by x->>'b'), '[]'::jsonb) from (
    select jsonb_build_object(
      'b', t.no_booking, 'atd', v.etd_atd, 'etd', v.datos->>'fecha_estimada', 'eta', v.eta, 'ata', v.ata,
      'dl', t.dias_libres_demora, 'udl', t.ultimo_dia_libre_demoras,
      'o', v.origen, 'd', v.destino, 'sh', v.shipper, 'm', v.mercancia, 'c', v.contenedores, 'inc', v.incoterm,
      'mbl', v.mbl, 'rev', v.revalidacion, 'th', v.telex_house_bl, 'tm', v.telex_master_bl, 'rv', v.regreso_vacio,
      'bq', v.datos->>'buque', 'ej', v.ejecutivo,
      'nav', n.naviera, 'en', n.eta_naviera, 'tr', n.transbordos, 'ue', n.ultimo_evento, 'uef', n.ultimo_evento_fecha,
      'nr', n.id_booking is not null, 'nata', n.ata_naviera) x
    from portal_clientes c
    join track_embarques t on t.status_booking = '1'
    join operaciones_maritima_vista v on v.id_booking = t.id_booking and v.id_cliente = c.id_cliente
    left join tracking_naviera n on n.id_booking = t.id_booking
    where c.clave = p_clave and c.activo
  ) s;
$function$;
