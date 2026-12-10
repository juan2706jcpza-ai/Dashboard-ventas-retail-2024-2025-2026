# Dashboard Comercial Retail · Ventas 2024–2026

Dashboard (Resumen, Ventas totales, Mismas tiendas, Marcas, Tiendas, **Mapa del Perú**, Datos y validación, **Administración**)
conectado a una base de datos relacional en Supabase.

**Arquitectura:** navegador → servidor Node/Express (Render) → Supabase. La clave `service_role` vive solo en el servidor;
las tablas tienen RLS activo sin políticas, por lo que nadie puede leerlas directo desde internet.

## Roles
- **Administrador** (`juancarlos.peralta@forus.pe`): ve todo, carga Excel, agrega/modifica/desactiva tiendas, marcas, meses, ventas y usuarios, y ve la auditoría.
- **Lector** (máx. 5 activos): solo ve el dashboard. El administrador los crea en *Administración › Usuarios*.

## Base de datos (carpeta `db/`)
`departamentos` ← `tiendas` → `marcas`; `periodos` ← `ventas_tienda_mes` → `tiendas`; `perfiles` (usuarios), `cargas` y `auditoria`.
Eliminar = **desactivar** (se conserva el historial). Los meses de años anteriores se crean *cerrados* y pedir confirmación para reemplazarlos.

## Variables de entorno
Ver `.env.example`. Secretas (configurarlas en Render, nunca en GitHub): `SUPABASE_SERVICE_ROLE_KEY` y `ADMIN_PASSWORD` (≥ 10 caracteres, solo se usa para crear al administrador la primera vez).

## Local
```
cp .env.example .env   # completar las claves secretas
npm install
npm start              # http://localhost:3000
```

## Primera carga
Ingrese como administrador → **CARGAR / ACTUALIZAR EXCEL** → `carga_inicial/Carga_inicial_ventas.xlsx`.
Formato: una hoja por mes (`Ene24`, `Nov 26`…) con columnas `Tienda`, `Departamento` (opcional), `Ultimo Dia` (opcional) y `Total Mes`
(o columnas `Dia 01…31`). Complete la columna **Departamento** (celdas naranjas) antes de cargar; las que ya vienen son solo coincidencias evidentes por ciudad.
Si un mes ya existe, se reemplaza.
