-- fn_dataset(): entrega todo el dataset activo en el formato que consume el dashboard.
create or replace function public.fn_dataset() returns jsonb
language sql stable set search_path = public as $$
with t as (
  select (row_number() over (order by ti.id) - 1)::int as idx, ti.id, ti.codigo, ti.nombre,
         m.codigo as marca, ti.departamento_id, d.nombre as dep
  from tiendas ti join marcas m on m.id = ti.marca_id left join departamentos d on d.id = ti.departamento_id
  where ti.activo and m.activo)
select jsonb_build_object(
  'stores', coalesce((select jsonb_agg(jsonb_build_object('id',id,'k',codigo,'n',nombre,'b',marca,'dep',dep,'depId',departamento_id) order by idx) from t), '[]'::jsonb),
  'brands', coalesce((select jsonb_agg(jsonb_build_object('c',codigo,'n',nombre) order by codigo) from marcas where activo), '[]'::jsonb),
  'months', coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'y',p.anio,'m',p.mes,'sh',coalesce(p.hoja, p.anio::text||'-'||lpad(p.mes::text,2,'0')),
      'last',p.ultimo_dia,'dim',p.dias_mes,'td',p.total_dia,'oth',p.otros_canales,'mism',p.descuadres,'cerrado',p.cerrado,
      'r', coalesce((select jsonb_agg(jsonb_build_array(t.idx, v.monto) order by t.idx)
                     from ventas_tienda_mes v join t on t.id = v.tienda_id where v.periodo_id = p.id and v.activo), '[]'::jsonb)
    ) order by p.anio, p.mes) from periodos p where p.activo), '[]'::jsonb),
  'warn','[]'::jsonb,'skipped','[]'::jsonb)
$$;

-- fn_importar(): carga de Excel atómica. Reemplaza los meses del archivo (lo que no viene se desactiva, no se borra),
-- crea marcas/tiendas nuevas, asigna departamentos, exige confirmación para meses cerrados y registra auditoría.
create or replace function public.fn_importar(
  p_usuario uuid, p_email text, p_archivo text, p_data jsonb, p_forzar boolean default false)
returns jsonb language plpgsql set search_path = public as $$
declare
  rec record; mo jsonb; r jsonb;
  v_marca smallint; v_tienda int; v_dep smallint; v_per int; v_map int[] := '{}';
  v_cerrados text[] := '{}'; v_warn jsonb := '[]'::jsonb;
  v_filas int := 0; v_np int := 0; v_nt int := 0; v_n int;
  v_antes numeric; v_despues numeric; v_existe boolean;
  v_code text; v_name text; v_brand text; v_y int; v_m int; v_dim int; v_last int; v_val numeric;
begin
  if p_data is null or jsonb_typeof(p_data->'stores') <> 'array' or jsonb_typeof(p_data->'months') <> 'array' then
    raise exception 'DATOS_INVALIDOS: estructura incorrecta'; end if;
  if jsonb_array_length(p_data->'months') = 0 then raise exception 'DATOS_INVALIDOS: el archivo no contiene meses'; end if;

  for mo in select value from jsonb_array_elements(p_data->'months') loop
    if exists (select 1 from periodos where anio = (mo->>'y')::int and mes = (mo->>'m')::int and cerrado and activo) then
      v_cerrados := v_cerrados || ((mo->>'y') || '-' || lpad(mo->>'m', 2, '0')); end if;
  end loop;
  if coalesce(array_length(v_cerrados,1),0) > 0 and not p_forzar then
    raise exception 'PERIODO_CERRADO:%', array_to_string(v_cerrados, ','); end if;

  for rec in select e.value as s, (e.ordinality - 1)::int as i
             from jsonb_array_elements(p_data->'stores') with ordinality as e(value, ordinality) loop
    v_code := upper(btrim(coalesce(rec.s->>'k',''))); v_name := btrim(coalesce(rec.s->>'n','')); v_brand := upper(btrim(coalesce(rec.s->>'b','')));
    if v_code = '' or v_name = '' or v_brand = '' then raise exception 'DATOS_INVALIDOS: tienda sin nombre o marca (posición %)', rec.i; end if;
    insert into marcas(codigo, nombre) values (v_brand, v_brand) on conflict (codigo) do nothing;
    select id into v_marca from marcas where codigo = v_brand;
    v_dep := null;
    if btrim(coalesce(rec.s->>'dep','')) <> '' then
      select id into v_dep from departamentos
       where translate(lower(nombre),'áéíóúü','aeiouu') = translate(lower(btrim(rec.s->>'dep')),'áéíóúü','aeiouu');
      if v_dep is null then v_warn := v_warn || to_jsonb('Departamento no reconocido "' || (rec.s->>'dep') || '" en tienda ' || v_name); end if;
    end if;
    select id into v_tienda from tiendas where codigo = v_code;
    if v_tienda is null then
      insert into tiendas(codigo, nombre, marca_id, departamento_id) values (v_code, v_name, v_marca, v_dep) returning id into v_tienda;
      v_nt := v_nt + 1;
    else
      update tiendas set nombre = v_name, departamento_id = coalesce(v_dep, departamento_id) where id = v_tienda;
    end if;
    v_map[rec.i + 1] := v_tienda;
  end loop;

  for mo in select value from jsonb_array_elements(p_data->'months') loop
    v_y := (mo->>'y')::int; v_m := (mo->>'m')::int; v_dim := (mo->>'dim')::int; v_last := coalesce((mo->>'last')::int, 0);
    if v_m not between 1 and 12 or v_y not between 2000 and 2100 or v_dim not between 28 and 31 then
      raise exception 'DATOS_INVALIDOS: periodo %-% inválido', v_y, v_m; end if;
    if v_last > v_dim then v_last := v_dim; end if;
    select id into v_per from periodos where anio = v_y and mes = v_m;
    v_existe := v_per is not null;
    if v_existe then
      select coalesce(sum(monto),0) into v_antes from ventas_tienda_mes where periodo_id = v_per and activo;
      update periodos set hoja = mo->>'sh', ultimo_dia = v_last, dias_mes = v_dim, total_dia = nullif(mo->>'td','')::numeric,
             otros_canales = coalesce((mo->>'oth')::numeric,0), descuadres = coalesce((mo->>'mism')::int,0), activo = true where id = v_per;
    else
      v_antes := 0;
      insert into periodos(anio, mes, hoja, ultimo_dia, dias_mes, total_dia, otros_canales, descuadres, cerrado)
      values (v_y, v_m, mo->>'sh', v_last, v_dim, nullif(mo->>'td','')::numeric, coalesce((mo->>'oth')::numeric,0),
              coalesce((mo->>'mism')::int,0), v_y < extract(year from current_date)::int) returning id into v_per;
    end if;
    update ventas_tienda_mes set activo = false where periodo_id = v_per;
    v_n := 0;
    for r in select value from jsonb_array_elements(coalesce(mo->'r','[]'::jsonb)) loop
      v_val := (r->>1)::numeric;
      if v_val < 0 then raise exception 'DATOS_INVALIDOS: venta negativa en %-%', v_y, v_m; end if;
      if v_map[(r->>0)::int + 1] is null then raise exception 'DATOS_INVALIDOS: tienda inexistente en %-%', v_y, v_m; end if;
      insert into ventas_tienda_mes(periodo_id, tienda_id, monto, activo) values (v_per, v_map[(r->>0)::int + 1], round(v_val,2), true)
      on conflict (periodo_id, tienda_id) do update set monto = excluded.monto, activo = true;
      v_n := v_n + 1;
    end loop;
    v_filas := v_filas + v_n; v_np := v_np + 1;
    select coalesce(sum(monto),0) into v_despues from ventas_tienda_mes where periodo_id = v_per and activo;
    insert into auditoria(usuario_id, email, accion, tabla, registro_id, antes, despues, detalle)
    values (p_usuario, p_email, 'CARGA', 'periodos', v_per::text, jsonb_build_object('existia', v_existe, 'total_tiendas', v_antes),
            jsonb_build_object('total_tiendas', v_despues, 'tiendas', v_n), 'Archivo: ' || coalesce(p_archivo,'') || ' · ' || v_y || '-' || lpad(v_m::text,2,'0'));
  end loop;
  insert into cargas(usuario_id, email, archivo, periodos, tiendas_nuevas, filas, advertencias) values (p_usuario, p_email, p_archivo, v_np, v_nt, v_filas, v_warn);
  return jsonb_build_object('periodos', v_np, 'tiendas_nuevas', v_nt, 'filas', v_filas, 'advertencias', v_warn, 'cerrados_reemplazados', to_jsonb(v_cerrados));
end $$;

revoke execute on function public.fn_dataset() from public, anon, authenticated;
revoke execute on function public.fn_importar(uuid,text,text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.fn_dataset() to service_role;
grant execute on function public.fn_importar(uuid,text,text,jsonb,boolean) to service_role;
