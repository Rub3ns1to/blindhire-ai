/**
 * Cross-industry predefined job offers and fallback sample CVs.
 */

export const OFFER_PRESETS = {
  atencion_operaciones: {
    id: 'atencion_operaciones',
    title: 'Responsable de Atención al Cliente y Operaciones',
    description: `Puesto: Responsable de Atención al Cliente y Operaciones
Modalidad: Presencial / Híbrido

Requisitos imprescindibles:
- Experiencia previa de al menos 2 años coordinando equipos de atención al cliente, soporte o back-office.
- Excelente comunicación escrita y oral, resolución de incidencias y trato empático con clientes.
- Manejo fluido de herramientas de gestión (CRM, hojas de cálculo, ticketing) y seguimiento de KPIs de satisfacción.
- Capacidad de organización, priorización de tareas y elaboración de informes operativos.

Se valorará:
- Experiencia en mejora de procesos internos o automatización básica de flujos de trabajo.
- Nivel de inglés B2 o superior.`
  },
  asir: {
    id: 'asir',
    title: 'Administrador de Sistemas Linux & DevOps (ASIR)',
    description: `Puesto: Administrador de Sistemas Linux & DevOps (ASIR)
Modalidad: Híbrida (Madrid)

Requisitos imprescindibles:
- Formación CFGS en ASIR o experiencia equivalente demostrable (+3 años).
- Administración avanzada de servidores Linux (Debian/Ubuntu/RHEL).
- Experiencia sólida con Docker, Docker Compose y orquestación (k3s / Kubernetes).
- Configuración de Nginx como proxy inverso, certificados TLS y hardening SSH/firewall (nftables/UFW).
- Automatización con Ansible y Bash, además de monitorización con Prometheus y Grafana.
- Conocimientos de redes (VLAN, DNS, VPN WireGuard) y buenas prácticas de seguridad RGPD / ENS.

Se valorará:
- Certificación LPIC-1 o especialización en Ciberseguridad.
- Gestión de copias de seguridad 3-2-1 y entornos híbridos con Active Directory.`
  },
  ai_data: {
    id: 'ai_data',
    title: 'Junior AI & Big Data Engineer',
    description: `Puesto: Junior AI & Big Data Engineer
Modalidad: Remoto / Híbrido

Requisitos imprescindibles:
- Grado técnico o Máster en Inteligencia Artificial y Big Data.
- Dominio de Python para ingeniería de datos y Machine Learning (Pandas, PyTorch, Scikit-learn).
- Conocimientos prácticos en SQL, modelado de datos y bases vectoriales o Redis/PostgreSQL.
- Experiencia en prototipado con LLMs locales (Ollama), arquitecturas RAG o automatización con n8n.
- Uso habitual de Git y contenedores Docker para desplegar servicios de IA.

Se valorará:
- Experiencia con PySpark, FastAPI y seguimiento de experimentos (MLflow).
- Nivel de inglés B2/C1.`
  },
  backend_python: {
    id: 'backend_python',
    title: 'Desarrollador Backend Python (FastAPI / PostgreSQL)',
    description: `Puesto: Desarrollador Backend Python (FastAPI / PostgreSQL)
Modalidad: Remoto (España)

Requisitos imprescindibles:
- +3 años desarrollando APIs REST en Python con FastAPI o Django REST Framework.
- Diseño y optimización de bases de datos relacionales (PostgreSQL, SQLAlchemy) y caché con Redis.
- Implementación de autenticación segura (JWT / OAuth2) y validación de esquemas (Pydantic).
- Experiencia con colas asíncronas (Celery / RabbitMQ) y testing automatizado con Pytest.
- Contenerización con Docker Compose y flujos CI/CD en GitHub Actions.

Se valorará:
- Experiencia en arquitectura de microservicios y despliegue tras proxy inverso Nginx.`
  }
};

export const FALLBACK_DEMO_CVS = [
  {
    id: 'cv_asir_senior',
    filename: 'cv_asir_senior.txt',
    title: 'Carlos Mendoza Serrano — ASIR',
    content: `CARLOS MENDOZA SERRANO
Administrador de Sistemas Linux & DevOps (ASIR)

DATOS PERSONALES
Nombre completo: Carlos Mendoza Serrano
DNI: 48291736L
Fecha de nacimiento: 14/05/1993 (33 años)
Género: Hombre
Nacionalidad: Española
Dirección: Calle de Alcalá 218, 4º B, 28027 Madrid, España
Teléfono: +34 612 498 310
Email: carlos.mendoza.asir@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/carlos-mendoza-asir-demo

RESUMEN PROFESIONAL
Técnico Superior en ASIR con 6 años de experiencia en Linux, Docker, Kubernetes (k3s), Nginx, Ansible, Prometheus, Grafana, WireGuard y cumplimiento RGPD/ENS.`
  }
];
