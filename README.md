# AlertaGol ⚽

Aplicación web instalable (**PWA**) multi-usuario de alertas de fútbol en tiempo real para **Liga 1 Perú, Copa Libertadores, Copa Sudamericana, UEFA Champions League, Premier League, LaLiga y Selecciones**.

- **Doble canal de alertas:** Web Push (PWA con VAPID + Service Worker) y Bot de Telegram en 1 clic (`/start <codigo>`).
- **Motor Fan-Out eficiente:** polling adaptativo cada **25 s** solo cuando hay partidos en curso (1 sola consulta por liga, nunca por usuario) + deduplicación estricta.
- **Proveedores:** `EspnProvider` (gratis, sin API key), `ApiFootballProvider` (activable con `API_FOOTBALL_KEY`) y **Simulador en Vivo** para demostraciones desde el panel Admin.
- **Dónde verlo en Perú:** sección legal con canal/plataforma oficial por liga o partido y soporte opcional para enlace oficial (`https://`, ej. YouTube Live o resumen oficial).

---

## 1. Arranque rápido en local

```bash
npm run install:all
cp .env.example .env
npm run generate:vapid
npm run dev
```

- Frontend PWA: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- En local usa **SQLite nativo** (`backend/data/golaltoque.db`), sin instalar PostgreSQL ni compiladores.
- **La primera cuenta registrada recibe rol `ADMIN` automáticamente** para acceder al panel **Simulador** y al botón **Sincronizar**.

---

## 2. Ejecutar con Docker + PostgreSQL

```bash
docker compose up --build
```

Levanta automáticamente:
- `db`: PostgreSQL 16 con volumen persistente `pgdata`.
- `app`: Build multi-stage (Frontend PWA + Backend Express en un solo puerto `:4000` con `NODE_ENV=production`).

Verifica el estado en `http://localhost:4000/api/health`.

---

## 3. Despliegue gratis en la nube (HTTPS)

### Opción A — Render (Blueprint 1-clic con `render.yaml`)
1. Sube este repositorio a GitHub.
2. En [Render](https://render.com) → **New → Blueprint** → selecciona tu repositorio.
3. Render detecta [render.yaml](render.yaml) y crea:
   - PostgreSQL gestionado (`golaltoque-db`).
   - Servicio web Docker HTTPS (`gol-al-toque`) con `JWT_SECRET`, `CRON_SECRET` y `TELEGRAM_WEBHOOK_SECRET` generados automáticamente.
4. En el panel **Environment** del servicio web, pega tus valores de:
   - `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (obtenidos con `npm run generate:vapid`).
   - *(Opcional)* `TELEGRAM_BOT_TOKEN` y `TELEGRAM_BOT_USERNAME`.
   - *(Opcional)* `API_FOOTBALL_KEY` para activar API-Football en lugar de ESPN.
5. **Webhook automático de Telegram:** Render inyecta `RENDER_EXTERNAL_URL` automáticamente; al iniciar en producción el backend registra `https://<tu-app>.onrender.com/api/telegram/webhook` sin pasos manuales.

### Opción B — Railway (`railway.toml`)
1. Crea un proyecto nuevo en [Railway](https://railway.app) conectado a tu repositorio.
2. Añade un servicio **PostgreSQL** (`DATABASE_URL` se conecta solo).
3. Añade las variables de `.env.example` en **Variables** (Railway inyecta `RAILWAY_PUBLIC_DOMAIN`, usado también para el webhook automático de Telegram).
4. Railway detecta [railway.toml](railway.toml) y construye con el `Dockerfile`.

---

## 4. Mantener despierto el servidor gratis (`POST /api/cron/tick`)

En planes gratuitos (ej. Render Free) el contenedor entra en reposo tras inactividad. Configura un cron externo gratuito (ej. [cron-job.org](https://cron-job.org)) en días de partido:

- **URL:** `https://<tu-dominio>/api/cron/tick` *(usa `?full=1` cada 10–15 min si deseas forzar agenda completa)*
- **Método:** `POST`
- **Header:** `x-cron-secret: <tu CRON_SECRET>`
- **Frecuencia recomendada:** cada 2–5 minutos durante la jornada de partidos.

Esto mantiene despierto el servidor y dispara un ciclo del monitor con respuesta ligera JSON.

---

## 5. Configurar Bot de Telegram en 2 minutos (opcional)

1. En Telegram abre **@BotFather** → envía `/newbot`.
2. Elige un nombre (ej. `AlertaGol`) y un username terminado en `bot` (ej. `AlertaGolAppBot`).
3. Copia el **token** en `TELEGRAM_BOT_TOKEN` y el **username** (sin `@`) en `TELEGRAM_BOT_USERNAME`.
4. Reinicia el servidor:
   - En **local**, usa long-polling automático (y limpia cualquier webhook previo).
   - En **producción HTTPS**, registra el webhook automáticamente.
5. Cada usuario entra a **Perfil → Bot de Telegram → Generar enlace** y queda vinculado en 1 clic.

---

## 6. Instalar la PWA en el celular y activar Web Push

- **Android (Chrome):** abre `https://<tu-dominio>` → acepta el aviso **"Instalar AlertaGol"** (o menú `⋮ → Instalar aplicación`) → inicia sesión → **Perfil → Activar alertas Push**.
- **iPhone (Safari iOS 16.4+):** abre `https://<tu-dominio>` en Safari → botón **Compartir** → **Añadir a pantalla de inicio** → abre la app **desde el ícono instalado** → inicia sesión → **Perfil → Activar alertas Push**.

*(Recuerda: Web Push en celulares reales requiere HTTPS, disponible automáticamente en Render/Railway).*
