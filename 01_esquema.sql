-- Esquema relacional de ventas retail. Ya aplicado en el proyecto Supabase "dashboard-ventas-retail".
create table public.departamentos (id smallint primary key, codigo char(2) not null unique, nombre text not null unique);
insert into public.departamentos (id, codigo, nombre) values
 (1,'01','Amazonas'),(2,'02','Áncash'),(3,'03','Apurímac'),(4,'04','Arequipa'),(5,'05','Ayacucho'),(6,'06','Cajamarca'),(7,'07','Callao'),
 (8,'08','Cusco'),(9,'09','Huancavelica'),(10,'10','Huánuco'),(11,'11','Ica'),(12,'12','Junín'),(13,'13','La Libertad'),(14,'14','Lambayeque'),
 (15,'15','Lima'),(16,'16','Loreto'),(17,'17','Madre de Dios'),(18,'18','Moquegua'),(19,'19','Pasco'),(20,'20','Piura'),(21,'21','Puno'),
 (22,'22','San Martín'),(23,'23','Tacna'),(24,'24','Tumbes'),(25,'25','Ucayali');

create table public.marcas (
  id smallint generated always as identity primary key,
  codigo text not null unique check (codigo = upper(btrim(codigo)) and codigo <> ''),
  nombre text not null check (btrim(nombre) <> ''),
  activo boolean not null default true,
  creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now());
insert into public.marcas (codigo, nombre) values ('HP','Hush Puppies'),('HPK','Hush Puppies Kids'),('RKF','Rockford'),('SE','Shoe Express');

create table public.tiendas (
  id integer generated always as identity primary key,
  codigo text not null unique check (codigo = upper(btrim(codigo)) and codigo <> ''),
  nombre text not null check (btrim(nombre) <> ''),
  marca_id smallint not null references public.marcas(id) on update cascade on delete restrict,
  departamento_id smallint references public.departamentos(id) on update cascade on delete restrict,
  activo boolean not null default true,
  creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now());
create index tiendas_marca_idx on public.tiendas(marca_id);
create index tiendas_departamento_idx on public.tiendas(departamento_id);

create table public.periodos (
  id integer generated always as identity primary key,
  anio smallint not null check (anio between 2000 and 2100),
  mes smallint not null check (mes between 1 and 12),
  hoja text,
  ultimo_dia smallint not null default 0 check (ultimo_dia between 0 and 31),
  dias_mes smallint not null check (dias_mes between 28 and 31),
  total_dia numeric(16,2),
  otros_canales numeric(16,2) not null default 0,
  descuadres integer not null default 0 check (descuadres >= 0),
  cerrado boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now(),
  unique (anio, mes), check (ultimo_dia <= dias_mes));

create table public.ventas_tienda_mes (
  periodo_id integer not null references public.periodos(id) on update cascade on delete restrict,
  tienda_id integer not null references public.tiendas(id) on update cascade on delete restrict,
  monto numeric(16,2) not null check (monto >= 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now(),
  primary key (periodo_id, tienda_id));
create index ventas_tienda_idx on public.ventas_tienda_mes(tienda_id);

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique, nombre text,
  rol text not null default 'lector' check (rol in ('admin','lector')),
  activo boolean not null default true, creado_en timestamptz not null default now());
create unique index perfiles_un_solo_admin on public.perfiles(rol) where rol = 'admin';

create table public.cargas (
  id bigint generated always as identity primary key,
  usuario_id uuid references public.perfiles(id) on delete set null, email text, archivo text,
  periodos integer not null default 0, tiendas_nuevas integer not null default 0, filas integer not null default 0,
  advertencias jsonb not null default '[]'::jsonb, creado_en timestamptz not null default now());

create table public.auditoria (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  usuario_id uuid references public.perfiles(id) on delete set null, email text,
  accion text not null check (accion in ('CREAR','MODIFICAR','DESACTIVAR','REACTIVAR','CARGA')),
  tabla text not null, registro_id text, antes jsonb, despues jsonb, detalle text);
create index auditoria_fecha_idx on public.auditoria(creado_en desc);
create index auditoria_tabla_idx on public.auditoria(tabla, registro_id);

create or replace function public.fn_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado_en := now(); return new; end $$;
create trigger t_marcas_touch before update on public.marcas for each row execute function public.fn_touch();
create trigger t_tiendas_touch before update on public.tiendas for each row execute function public.fn_touch();
create trigger t_periodos_touch before update on public.periodos for each row execute function public.fn_touch();
create trigger t_ventas_touch before update on public.ventas_tienda_mes for each row execute function public.fn_touch();

-- Seguridad: RLS activo sin políticas = nadie accede directo desde internet; solo el servidor (service_role).
alter table public.departamentos enable row level security; alter table public.marcas enable row level security;
alter table public.tiendas enable row level security; alter table public.periodos enable row level security;
alter table public.ventas_tienda_mes enable row level security; alter table public.perfiles enable row level security;
alter table public.cargas enable row level security; alter table public.auditoria enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
