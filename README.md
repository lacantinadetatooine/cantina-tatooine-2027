# La Cantina de Tatooine · Datapad 2027

Aplicación web progresiva (**PWA**) personal con estética de la **Alianza Rebelde** para registrar todo el contenido de **La Cantina de Tatooine** durante 2027:

- **Cómics** (*Star Wars*, *Marvel* y *Otros*) con filtros y **botones de un toque**:
  - Lectura: `No leído` (por defecto), `En lectura`, `Leído`
  - Reseña: `Reseñar`, `Reseñado`, `No reseña`
- **Libros (Star Wars)**: filtro por `Novela / Libro`, `Libro de arte`, `Estudio / Ref.` y `Otros`, con los mismos botones rápidos de lectura y reseña.
- **Películas de cine**: control de películas `Por ver` / `Vista`, cine, valoración, reseña y precio de entrada.
- **Compras**: registro de gastos con precio manual (€) y opción para sumar automáticamente los precios de cómics, libros y películas.
- **Contenido (Redes)**: cola de ideas con estado `Guardado`, `Quiero revisar` y `Revisado`.
- **Café con Droides**: apartado reservado para **artistas invitados** (Fase 2), con lista opcional para apuntar candidatos.
- **Portadas duales**: pega cualquier **URL de internet** o **sube una imagen** desde tu móvil/PC (se optimiza automáticamente).
- **Recap 2027 (estilo Wrapped)**: presentación deslizable con las métricas del año y descarga de tarjeta resumen en **PNG (1080×1350)** lista para redes.
- **Sincronización en la nube + traspaso entre cuentas**:
  - Funciona desde el primer segundo en modo **Local-first** (IndexedDB).
  - Compatible con **Supabase** (Auth + Postgres con RLS + Storage para portadas) usando [`supabase/schema.sql`](./supabase/schema.sql).
  - **Exportar / Importar `.json`** (Fusionar o Reemplazar) y **Exportar `.csv`** para pasar tus datos de una cuenta a otra fácilmente.

## Instalar en el móvil (PWA)

Una vez desplegada en GitHub Pages:

- **Android (Chrome):** abre la URL → menú `⋮` → **Instalar aplicación**.
- **iPhone (Safari):** abre la URL → botón **Compartir** → **Añadir a pantalla de inicio**.

## Activar GitHub Pages

El repositorio incluye el workflow automático `.github/workflows/pages.yml`:

1. Ve a **Settings → Pages** en GitHub.
2. En *Source*, selecciona **GitHub Actions**.
3. Cada push a `main` publicará automáticamente la app.

## Conectar sincronización en la nube (Supabase)

1. Crea un proyecto gratuito en [Supabase](https://supabase.com/).
2. Abre **SQL Editor**, pega el contenido de [`supabase/schema.sql`](./supabase/schema.sql) y pulsa **Run**.
3. En **Project Settings → API**, copia la **Project URL** y la **anon public key**.
4. En la app, entra en **Nube y ajustes**, pega ambos valores, inicia sesión o crea cuenta y pulsa **Sincronizar ahora**.

## Pasar datos de una cuenta a otra

1. En la cuenta original → **Nube y ajustes** → **Exportar copia completa (.json)**.
2. Inicia sesión en la nueva cuenta (o dispositivo).
3. Pulsa **Importar copia (.json)** y elige **Reemplazar todo** (o **Fusionar** si quieres combinar ambas cuentas).
4. Si usas Supabase, pulsa **Sincronizar ahora** para subir todo a la nueva cuenta.
