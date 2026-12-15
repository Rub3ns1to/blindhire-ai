# BlindHire AI — Cribado de CVs Ciegos con IA Híbrida (RGPD)

Sistema web de **selección de personal sin sesgos y cumplimiento RGPD por diseño** mediante arquitectura de **IA Híbrida (Local + Cloud)** con **n8n**, **Ollama (`qwen3.5:4b`)**, **Redis efímero en RAM**, **FastAPI** y **OpenRouter API**.

> **Principio de diseño:** *Ningún dato personal (PII) del candidato sale jamás de tu red local.* La IA local anonimiza y custodia la identidad; la IA en la nube evalúa únicamente el perfil técnico ciego (`[CAND-XXXX]`), y el sistema re-hidrata el veredicto en local al regresar.

---

## Arquitectura del Sistema

```mermaid
flowchart TB
    U["Navegador Web (HTML + Tailwind + JS)"] -->|"HTTP :8080 (PDF o texto)"| W["FastAPI BFF / Proxy (sin CORS)"]

    subgraph DOCKER["Red Docker Interna Aislada (blindhire_net)"]
        W -->|"POST /webhook/blindhire-screen"| N8N["n8n Orchestrator (:5678 loopback)"]

        subgraph Z1["Zona 1 — Local Segura (Privacidad)"]
            N8N --> L1["Capa 1: Extract PDF + Regex Determinista\n(Email, Teléfono, DNI/NIE, URLs + CAND-XXXX)"]
            L1 --> L2["Capa 2: Ollama Local (qwen3.5:4b)\n(Nombre, edad, género, nacionalidad, dirección)"]
            L2 --> GR["Guardrail Anti-Fugas\n(Re-chequeo determinista + 0 fugas)"]
            GR -->|"SET TTL 3600s"| REDIS[("Redis 7 Alpine\n100% RAM sin disco")]
        end

        subgraph Z2["Zona 2 — Evaluación Técnica Ciega"]
            GR -->|"Solo Oferta + CV Ciego [CAND-XXXX]"| SW{"¿OPENROUTER_API_KEY\nconfigurada?"}
            SW -- "Sí" --> OR["OpenRouter API (Cloud)"]
            SW -- "No / Modo Pruebas" --> FB["Fallback Local: Ollama (qwen3.5:4b)"]
        end

        subgraph Z3["Zona 3 — Cierre y Re-hidratación"]
            OR --> NV["Normalizar Veredicto JSON (1-10)"]
            FB --> NV
            NV -->|"GET CAND-XXXX"| REDIS
            REDIS --> RH["Re-hidratación Local + Log sin PII"]
            RH -->|"Respuesta 3 Columnas"| W
            RH -. "Opcional: Score >= 7\ny TELEGRAM_ENABLED=true" .-> TG["Bot Telegram Reclutador"]
        end
    end

    L2 <-->|"host.docker.internal:11434"| OLL["Ollama en Host (qwen3.5:4b)"]
    FB <-->|"host.docker.internal:11434"| OLL
```

---

## Medidas de Seguridad y Cumplimiento RGPD (Enfoque ASIR)

1. **Defensa en profundidad en 2 capas + Guardrail:**
   - **Capa 1 (Determinista):** Regex para emails, teléfonos españoles/internacionales, DNI/NIE y URLs personales (`LinkedIn`, `GitHub`), sustituidos por tokens `[..._REDACTED]` antes de pasar el texto al LLM local.
   - **Capa 2 (Semántica Local):** `qwen3.5:4b` en Ollama extrae y reemplaza datos contextuales (nombre completo, fecha de nacimiento/edad, género, nacionalidad, dirección postal) devolviendo JSON estricto (`think: false`).
   - **Guardrail Anti-Fugas:** Re-aplica de forma determinista el borrado de tokens de nombre y patrones Regex sobre el texto ciego final y verifica `zero_leak_verified = true` antes de emitir el payload saliente.
2. **Bóveda efímera en memoria (`redis:7-alpine`):**
   - Sin puertos expuestos al host (accesible solo desde `blindhire_net`).
   - Persistencia en disco desactivada (`--save "" --appendonly no`) y expiración automática (`TTL 3600s`) para minimizar la retención de datos personales.
3. **Aislamiento de red y mínimo privilegio:**
   - Puertos `8080` y `5678` ligados únicamente a `127.0.0.1` en el host.
   - El contenedor `web` corre como usuario no-root (`appuser`) y nunca expone `OPENROUTER_API_KEY` al frontend.
4. **Logs de auditoría sin PII:** n8n registra únicamente `candidate_id`, motor usado, `score`, conteo de entidades bloqueadas y estado de verificación.

---

## Estructura del Proyecto

```text
blindhire-ai/
├── docker-compose.yml              # Stack ASIR: redis + n8n + web en red aislada
├── .env.example                    # Plantilla de configuración
├── README.md
├── sample_cvs/                     # 3 CVs ficticios en TXT/PDF + generador puro Python
│   ├── cv_asir_senior.txt / .pdf
│   ├── cv_ai_data_junior.txt / .pdf
│   ├── cv_backend_python.txt / .pdf
│   └── generate_pdfs.py
├── workflows/
│   ├── blindhire_workflow.json     # Flujo completo exportable de n8n (3 zonas)
│   └── SETUP_N8N.md                # Guía rápida de importación y credencial Redis
└── web/
    ├── Dockerfile
    ├── requirements.txt
    ├── app/
    │   ├── batch_worker.py         # Cola asíncrona en segundo plano (Redis DB 1, hasta 100 CVs)
    │   ├── config.py
    │   └── main.py                 # Proxy FastAPI (/api/batches, /api/import-linkedin, /api/screen)
    └── static/
        ├── index.html              # Interfaz clara RRHH + Barra de progreso ETA + Drawer
        ├── css/styles.css
        └── js/                     # Módulos ES6 (main, api, offers, presets, renderer)
```

---

## Puesta en Marcha Paso a Paso

### 1. Preparar Ollama en el host
Asegúrate de tener Ollama corriendo en tu máquina host y descargado el modelo `qwen3.5:4b`:

```bash
ollama pull qwen3.5:4b
ollama list
```

> En Windows/macOS con Docker Desktop o Linux con `host-gateway`, Ollama escuchando en el puerto `11434` será accesible desde los contenedores vía `http://host.docker.internal:11434`. Si en Linux Ollama solo escucha en `127.0.0.1`, configura `OLLAMA_HOST=0.0.0.0` en el servicio de Ollama.

### 2. Configurar variables de entorno
Copia `.env.example` a `.env`:

```bash
cp .env.example .env
```

- Para probar **sin clave de OpenRouter**, deja `OPENROUTER_API_KEY=` vacío: el sistema activará automáticamente el **Modo Fallback Local (`qwen3.5:4b`)**.
- Para activar la evaluación en la nube, añade tu `OPENROUTER_API_KEY` en `.env`.

### 3. Levantar el stack con Docker Compose

```bash
docker compose up -d --build
```

Comprueba que los 3 contenedores están activos:

```bash
docker compose ps
```

### 4. Importar y activar el flujo en n8n
1. Abre `http://localhost:5678` y crea tu usuario local de n8n.
2. Importa `workflows/blindhire_workflow.json`.
3. Crea la credencial Redis (`host: redis`, `port: 6379`, `password` de tu `.env`).
4. Activa el flujo (**Active**) siguiendo [workflows/SETUP_N8N.md](workflows/SETUP_N8N.md).

### 5. Probar la aplicación web
1. Abre `http://localhost:8080`.
2. **Paso 1 — Oferta de empleo:** Importa una oferta pública desde una URL de LinkedIn, elige una plantilla de ejemplo o escribe el puesto y compártelo con un enlace (`?offer=...`) si colaboras con otros reclutadores. Cada oferta guarda su propio historial en el panel lateral **"Mis Ofertas"**.
3. **Paso 2 — Lote de CVs en segundo plano (hasta 100):** Arrastra hasta **100 CVs en PDF** (o pulsa **"+ Cargar 3 CVs de prueba"**) y haz clic en **"Enviar lote en segundo plano"**.
   - Los nombres de archivo permanecen ocultos desde el momento de la carga y el servidor mezcla su orden aleatoriamente.
   - Una barra de progreso con tiempo estimado (ETA) consulta el avance en Redis DB 1 (separado de la bóveda PII de Redis DB 0); puedes cerrar la pestaña y volver más tarde.
   - Cada archivo temporal se borra inmediatamente del servidor tras su anonimización.
4. **Paso 3 — Ranking ciego por oferta, Selección y Contacto:** Los candidatos aparecen ordenados por encaje únicamente con su código **`CAND-XXXX`**. Pulsa **"Elegir"** (o **"Revelar identidad"** dentro de **Inspeccionar**) para ver nombre, email (`mailto:`) y teléfono (`tel:`) de los finalistas, junto con su informe y auditoría RGPD.

### Regenerar los CVs de prueba en PDF (opcional)
```bash
python sample_cvs/generate_pdfs.py
```
