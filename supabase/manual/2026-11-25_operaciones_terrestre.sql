-- Operaciones Terrestre Internacional (Track): réplica del tablero de Notion
-- "5 - TERRESTRE INTERNACIONAL" (cotizaciongonpal), con historial y comentarios.
-- Lectura y escritura solo por funciones (security definer). Borrado lógico.

create table if not exists public.operaciones_terrestre (
  id bigint generated always as identity primary key,
  notion_id text unique,
  booking text not null default '',
  ts text not null default '',
  cliente text not null default '',
  transportista text not null default '',
  carrier text not null default '',
  cantidad text not null default '',
  datos_unidad text not null default '',
  origen text not null default '',
  cruce text not null default '',
  destino text not null default '',
  pick_up date,
  eta date,
  status text not null default 'SIN COMENZAR',
  recolectado boolean not null default false,
  ci boolean not null default false,
  ci_enviada boolean not null default false,
  seguro boolean not null default false,
  seg_act boolean not null default false,
  facturacion boolean not null default false,
  finalizado boolean not null default false,
  nota_update text not null default '',
  archivos jsonb not null default '[]'::jsonb,
  creado_por text not null default 'importación Notion',
  creado_en timestamptz not null default now(),
  actualizado_por text,
  actualizado_en timestamptz not null default now(),
  borrado_en timestamptz
);
create index if not exists idx_ot_booking on public.operaciones_terrestre (booking);

create table if not exists public.operaciones_terrestre_eventos (
  id bigint generated always as identity primary key,
  operacion_id bigint not null references public.operaciones_terrestre(id),
  tipo text not null check (tipo in ('creacion','cambio','comentario','borrado')),
  usuario text not null,
  texto text not null default '',
  detalle jsonb,
  creado_en timestamptz not null default now()
);
create index if not exists idx_ot_eventos_op on public.operaciones_terrestre_eventos (operacion_id, creado_en);

alter table public.operaciones_terrestre enable row level security;
alter table public.operaciones_terrestre_eventos enable row level security;
revoke all on public.operaciones_terrestre, public.operaciones_terrestre_eventos from anon, authenticated;

create or replace function public._ot_acceso() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.app_user_permissions
    where user_id = auth.uid()
      and (coalesce(es_admin,false) or coalesce(puede_operaciones,true) or coalesce(puede_transporte_terrestre,false))
  );
$$;
revoke all on function public._ot_acceso() from public, anon;
grant execute on function public._ot_acceso() to authenticated;

create or replace function public.ot_lista()
returns setof public.operaciones_terrestre
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._ot_acceso() then raise exception 'sin acceso'; end if;
  return query select * from public.operaciones_terrestre where borrado_en is null
    order by booking desc, id desc;
end $$;

create or replace function public.ot_eventos(p_id bigint)
returns setof public.operaciones_terrestre_eventos
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._ot_acceso() then raise exception 'sin acceso'; end if;
  return query select * from public.operaciones_terrestre_eventos where operacion_id = p_id order by creado_en, id;
end $$;

-- Crea (p_id nulo) o edita. Registra antes → después de cada campo cambiado.
create or replace function public.ot_guardar(p_id bigint, p_campos jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_u text := coalesce((select email from auth.users where id = auth.uid()), 'desconocido');
  v_id bigint := p_id;
  v_antes jsonb; v_despues jsonb; v_diff jsonb := '{}'::jsonb; k text;
  campos text[] := array['booking','ts','cliente','transportista','carrier','cantidad','datos_unidad','origen','cruce','destino',
                         'pick_up','eta','status','recolectado','ci','ci_enviada','seguro','seg_act','facturacion','finalizado','nota_update'];
begin
  if not public._ot_acceso() then raise exception 'sin acceso'; end if;
  if v_id is null then
    insert into public.operaciones_terrestre (creado_por, actualizado_por) values (v_u, v_u) returning id into v_id;
    insert into public.operaciones_terrestre_eventos (operacion_id, tipo, usuario) values (v_id, 'creacion', v_u);
  end if;
  select to_jsonb(o) into v_antes from public.operaciones_terrestre o where id = v_id and borrado_en is null;
  if v_antes is null then raise exception 'no existe'; end if;

  update public.operaciones_terrestre o set
    booking       = case when p_campos ? 'booking'       then coalesce(trim(p_campos->>'booking'),'') else o.booking end,
    ts            = case when p_campos ? 'ts'            then coalesce(p_campos->>'ts','') else o.ts end,
    cliente       = case when p_campos ? 'cliente'       then coalesce(trim(p_campos->>'cliente'),'') else o.cliente end,
    transportista = case when p_campos ? 'transportista' then coalesce(p_campos->>'transportista','') else o.transportista end,
    carrier       = case when p_campos ? 'carrier'       then coalesce(p_campos->>'carrier','') else o.carrier end,
    cantidad      = case when p_campos ? 'cantidad'      then coalesce(p_campos->>'cantidad','') else o.cantidad end,
    datos_unidad  = case when p_campos ? 'datos_unidad'  then coalesce(p_campos->>'datos_unidad','') else o.datos_unidad end,
    origen        = case when p_campos ? 'origen'        then coalesce(p_campos->>'origen','') else o.origen end,
    cruce         = case when p_campos ? 'cruce'         then coalesce(p_campos->>'cruce','') else o.cruce end,
    destino       = case when p_campos ? 'destino'       then coalesce(p_campos->>'destino','') else o.destino end,
    pick_up       = case when p_campos ? 'pick_up'       then nullif(p_campos->>'pick_up','')::date else o.pick_up end,
    eta           = case when p_campos ? 'eta'           then nullif(p_campos->>'eta','')::date else o.eta end,
    status        = case when p_campos ? 'status'        then coalesce(nullif(p_campos->>'status',''),'SIN COMENZAR') else o.status end,
    recolectado   = case when p_campos ? 'recolectado'   then (p_campos->>'recolectado')::boolean else o.recolectado end,
    ci            = case when p_campos ? 'ci'            then (p_campos->>'ci')::boolean else o.ci end,
    ci_enviada    = case when p_campos ? 'ci_enviada'    then (p_campos->>'ci_enviada')::boolean else o.ci_enviada end,
    seguro        = case when p_campos ? 'seguro'        then (p_campos->>'seguro')::boolean else o.seguro end,
    seg_act       = case when p_campos ? 'seg_act'       then (p_campos->>'seg_act')::boolean else o.seg_act end,
    facturacion   = case when p_campos ? 'facturacion'   then (p_campos->>'facturacion')::boolean else o.facturacion end,
    finalizado    = case when p_campos ? 'finalizado'    then (p_campos->>'finalizado')::boolean else o.finalizado end,
    nota_update   = case when p_campos ? 'nota_update'   then coalesce(p_campos->>'nota_update','') else o.nota_update end,
    actualizado_por = v_u,
    actualizado_en = now()
  where id = v_id;

  select to_jsonb(o) into v_despues from public.operaciones_terrestre o where id = v_id;
  foreach k in array campos loop
    if (v_antes->k) is distinct from (v_despues->k) then
      v_diff := v_diff || jsonb_build_object(k, jsonb_build_object('antes', v_antes->k, 'despues', v_despues->k));
    end if;
  end loop;
  if v_diff <> '{}'::jsonb and p_id is not null then
    insert into public.operaciones_terrestre_eventos (operacion_id, tipo, usuario, detalle) values (v_id, 'cambio', v_u, v_diff);
  end if;
  return v_id;
end $$;

create or replace function public.ot_comentar(p_id bigint, p_texto text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public._ot_acceso() then raise exception 'sin acceso'; end if;
  insert into public.operaciones_terrestre_eventos (operacion_id, tipo, usuario, texto)
  values (p_id, 'comentario', coalesce((select email from auth.users where id = auth.uid()), 'desconocido'), left(p_texto, 5000));
end $$;

-- Borrado lógico (se puede recuperar).
create or replace function public.ot_borrar(p_id bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare v_u text := coalesce((select email from auth.users where id = auth.uid()), 'desconocido');
begin
  if not public._ot_acceso() then raise exception 'sin acceso'; end if;
  update public.operaciones_terrestre set borrado_en = now(), actualizado_por = v_u where id = p_id and borrado_en is null;
  insert into public.operaciones_terrestre_eventos (operacion_id, tipo, usuario) values (p_id, 'borrado', v_u);
end $$;

revoke all on function public.ot_lista(), public.ot_eventos(bigint), public.ot_guardar(bigint, jsonb),
  public.ot_comentar(bigint, text), public.ot_borrar(bigint) from public, anon;
grant execute on function public.ot_lista(), public.ot_eventos(bigint), public.ot_guardar(bigint, jsonb),
  public.ot_comentar(bigint, text), public.ot_borrar(bigint) to authenticated;
