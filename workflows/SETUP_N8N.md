# Guía rápida de configuración de n8n (`blindhire_workflow.json`)

Sigue estos **3 pasos** la primera vez que arranques el stack con `docker compose up -d --build`.

---

## Paso 1 — Importar el flujo
1. Abre n8n en tu navegador: `http://localhost:5678` (crea tu usuario administrador local la primera vez).
2. En el menú superior derecho pulsa **`...` → Import from File**.
3. Selecciona `workflows/blindhire_workflow.json` (también disponible dentro del contenedor en `/workflows/blindhire_workflow.json`).

---

## Paso 2 — Configurar la credencial de Redis
El flujo usa una única credencial interna llamada **`BlindHire Redis`** para guardar y recuperar la bóveda temporal (`TTL 3600s` en RAM):

1. Abre cualquiera de los dos nodos Redis (**`Redis SET Boveda 1h`** o **`Redis GET Re-hidratacion`**).
2. En **Credential to connect with**, selecciona **Create New Credential**.
3. Rellena exactamente estos valores:
   - **Host:** `redis`
   - **Port:** `6379`
   - **Database Number:** `0`
   - **Password:** el valor de `REDIS_PASSWORD` definido en tu archivo `.env` (por defecto: `blindhire_local_secret_change_me`).
   - **SSL:** desactivado (tráfico en red Docker interna aislada `blindhire_net`).
4. Pulsa **Save** (verás el mensaje verde *Connection tested successfully*) y asegúrate de que ambos nodos Redis apuntan a esta credencial.

---

## Paso 3 — Activar el flujo
1. En la esquina superior derecha del editor de n8n, cambia el interruptor de **Inactive** a **Active** (verde).
2. Verifica que la URL de producción del nodo **`Webhook Trigger`** es:
   `POST http://localhost:5678/webhook/blindhire-screen`
   (la web se comunica internamente con `http://n8n:5678/webhook/blindhire-screen`).

---

## Variables opcionales (OpenRouter y Telegram)
No hace falta crear credenciales en la interfaz de n8n para Ollama, OpenRouter ni Telegram: el flujo las lee de las variables de entorno definidas en `.env` (con `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` ya activado en `docker-compose.yml`).

- **Modo Fallback sin clave Cloud:** Si `OPENROUTER_API_KEY` está vacío en `.env`, el nodo **`IF Usar OpenRouter Cloud`** enruta automáticamente la evaluación técnica a tu Ollama local (`qwen3.5:4b`).
- **Modo Cloud Híbrido:** Añade tu `OPENROUTER_API_KEY` en `.env` y reinicia n8n (`docker compose up -d n8n`).
- **Alertas Telegram (opcional, desactivado por defecto):** Pon `TELEGRAM_ENABLED=true`, `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` en `.env` y reinicia n8n. Solo enviará aviso cuando `score >= 7`.
