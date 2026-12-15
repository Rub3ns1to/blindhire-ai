"""Generate 10 diverse fictional PDF CVs in sample_cvs/lote_10_pdfs/ for batch testing."""

from __future__ import annotations

from pathlib import Path

from generate_pdfs import build_pdf_bytes

CVS: dict[str, str] = {
    "01_elena_navarro_data_scientist.pdf": """ELENA NAVARRO CASTILLO
Junior Data Scientist & NLP Engineer

DATOS PERSONALES
Nombre completo: Elena Navarro Castillo
DNI: 51482903R
Fecha de nacimiento: 18/03/2000 (26 años)
Género: Mujer
Nacionalidad: Española
Dirección: Calle de Velázquez 84, 3º Izq., 28006 Madrid, España
Teléfono: +34 622 419 803
Email: elena.navarro.ds@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/elena-navarro-ds-demo
GitHub: https://github.com/enavarro-nlp-demo

RESUMEN PROFESIONAL
Graduada en Ingeniería Matemática con Máster en Data Science & Inteligencia Artificial. Especializada en modelado predictivo, NLP con Transformers y experimentación A/B en entornos de publicidad digital y analítica web.

EXPERIENCIA PROFESIONAL
1. Junior Data Scientist (Beca / Prácticas 10 meses) — AdMetrics Europe (2025 - 2026)
- Modelos de clasificación contextual de artículos y segmentación de audiencias con Python, Scikit-learn y Hugging Face Transformers.
- Pipelines de datos diarios sobre BigQuery y PostgreSQL manejando +15M de eventos de impresión.
- Diseño y análisis estadístico de tests A/B para medir CTR y viewability de campañas.

FORMACIÓN
- Máster en Data Science & Big Data (2024 - 2025)
- Grado en Ingeniería Matemática — Universidad Complutense de Madrid (2019 - 2023)

STACK TÉCNICO
- Lenguajes: Python, SQL, R
- ML & NLP: PyTorch, Scikit-learn, Hugging Face, Pandas, NumPy, XGBoost
- Datos & MLOps: BigQuery, PostgreSQL, Docker, Git, MLflow

IDIOMAS
- Español: Nativo | Inglés: C1 (Advanced)""",

    "02_marcos_delgado_ml_junior.pdf": """MARCOS DELGADO PRADO
Junior Machine Learning Engineer

DATOS PERSONALES
Nombre completo: Marcos Delgado Prado
DNI: 49302817H
Fecha de nacimiento: 09/07/1999 (27 años)
Género: Hombre
Nacionalidad: Española
Dirección: Calle de Luchana 29, 2º B, 28010 Madrid, España
Teléfono: +34 639 501 274
Email: marcos.delgado.ml@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/marcos-delgado-ml-demo
GitHub: https://github.com/mdelgado-ml-demo

RESUMEN PROFESIONAL
Graduado en Estadística Aplicada con 1 año de experiencia desarrollando modelos supervisados en producción, pipelines de entrenamiento reproducibles y APIs de inferencia en Python.

EXPERIENCIA PROFESIONAL
1. Junior ML Engineer — PredictLab S.L. (2025 - Actualidad)
- Entrenamiento y optimización de modelos LightGBM y XGBoost para predicción de demanda y scoring de propensión.
- Extracción de embeddings visuales con PyTorch para categorización automática de creatividades.
- Orquestación de pipelines en Apache Airflow y empaquetado de modelos con FastAPI y Docker.

FORMACIÓN
- Grado en Estadística Aplicada — Universidad Carlos III de Madrid (2020 - 2024)
- Especialización en Machine Learning en Producción

STACK TÉCNICO
- Python, SQL, Scikit-learn, LightGBM, PyTorch, OpenCV, Airflow, Docker, Git

IDIOMAS
- Español: Nativo | Inglés: C1""",

    "03_sofia_herrera_ai_bigdata.pdf": """SOFÍA HERRERA VÁZQUEZ
AI & Big Data Junior Specialist

DATOS PERSONALES
Nombre completo: Sofía Herrera Vázquez
DNI: 54829104M
Fecha de nacimiento: 27/01/2001 (25 años)
Género: Mujer
Nacionalidad: Española
Dirección: Avenida de Blasco Ibáñez 62, Piso 5, 46021 Valencia, España
Teléfono: +34 654 908 112
Email: sofia.herrera.ai@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/sofia-herrera-ai-demo
GitHub: https://github.com/sherrera-ai-demo

RESUMEN PROFESIONAL
Matemática con Máster en IA y Big Data. Experiencia en procesamiento distribuido con PySpark, embeddings semánticos para recomendación de contenidos y visualización de métricas.

EXPERIENCIA PROFESIONAL
1. Data Science Intern (6 meses) — MediaPulse Analytics (2025 - 2026)
- Limpieza y agregación de logs publicitarios en PySpark y SQL.
- Prototipo de motor de similitud semántica de texto con sentence-transformers y Qdrant.
- Cuadros de seguimiento de precisión y latencia en Python.

FORMACIÓN
- Máster en Inteligencia Artificial y Big Data (2024 - 2025)
- Grado en Matemáticas — Universitat de València (2019 - 2024)

STACK TÉCNICO
- Python, PySpark, SQL, PyTorch, Hugging Face, Scikit-learn, Pandas, Qdrant, Docker, Git

IDIOMAS
- Español: Nativo | Inglés: C1""",

    "04_pablo_ruiz_data_analyst.pdf": """PABLO RUIZ MONTERO
Junior Data Analyst

DATOS PERSONALES
Nombre completo: Pablo Ruiz Montero
DNI: 47192835B
Fecha de nacimiento: 12/09/1998 (28 años)
Género: Hombre
Nacionalidad: Española
Dirección: Calle de San Vicente 18, 1º A, 48001 Bilbao, España
Teléfono: +34 618 330 741
Email: pablo.ruiz.analyst@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/pablo-ruiz-analyst-demo

RESUMEN PROFESIONAL
Analista de datos junior con 1,5 años de experiencia en reporting comercial, consultas SQL y automatización básica de informes en Python.

EXPERIENCIA PROFESIONAL
1. Junior Data Analyst — RetailNorte S.A. (2024 - Actualidad)
- Construcción de dashboards ejecutivos en Power BI conectados a PostgreSQL.
- Scripts semanales en Python (Pandas) para consolidar ficheros CSV de ventas y stock.
- Análisis descriptivo de cohortes de clientes y métricas de conversión.

FORMACIÓN
- Grado en Economía (2017 - 2021)
- Bootcamp en Data Analytics (2023)

STACK TÉCNICO
- SQL, Power BI, Excel avanzado, Python (Pandas, Matplotlib), PostgreSQL

IDIOMAS
- Español: Nativo | Inglés: B2""",

    "05_clara_gomez_fisica_datos.pdf": """CLARA GÓMEZ PEÑALVER
Graduada en Física · Orientación Ciencia de Datos

DATOS PERSONALES
Nombre completo: Clara Gómez Peñalver
DNI: 53019482W
Fecha de nacimiento: 04/12/2001 (25 años)
Género: Mujer
Nacionalidad: Española
Dirección: Calle Mayor 71, 4º D, 50001 Zaragoza, España
Teléfono: +34 667 120 495
Email: clara.gomez.fisica@ejemplo-correo.es
GitHub: https://github.com/cgomez-physics-demo

RESUMEN PROFESIONAL
Graduada en Física con sólida base matemática y estadística. Trabajo de Fin de Grado centrado en clasificación de series temporales con Python y Scikit-learn. Buscando primera oportunidad profesional como Junior Data Scientist.

EXPERIENCIA Y PROYECTOS ACADÉMICOS
1. Proyecto TFG — Detección de anomalías en señales con Machine Learning (2025)
- Preprocesado numérico en NumPy, SciPy y Pandas sobre 500.000 registros experimentales.
- Comparativa de Random Forest, SVM y redes neuronales sencillas en PyTorch.
2. Profesora particular de Matemáticas y Estadística (2023 - 2025)

FORMACIÓN
- Grado en Física — Universidad de Zaragoza (2020 - 2025)

STACK TÉCNICO
- Python (NumPy, SciPy, Pandas, Scikit-learn, PyTorch básico), LaTeX, Git, SQL básico

IDIOMAS
- Español: Nativo | Inglés: B2""",

    "06_diego_morales_backend_python.pdf": """DIEGO MORALES SALGADO
Desarrollador Backend Python

DATOS PERSONALES
Nombre completo: Diego Morales Salgado
DNI: 46820193K
Fecha de nacimiento: 30/06/1996 (30 años)
Género: Hombre
Nacionalidad: Española
Dirección: Rúa do Franco 44, 2º, 15702 Santiago de Compostela, España
Teléfono: +34 671 845 209
Email: diego.morales.py@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/diego-morales-py-demo
GitHub: https://github.com/dmorales-backend-demo

RESUMEN PROFESIONAL
Desarrollador Backend Python con 3 años de experiencia construyendo microservicios REST con FastAPI, bases de datos PostgreSQL y colas asíncronas. Sin experiencia directa entrenando modelos de Machine Learning.

EXPERIENCIA PROFESIONAL
1. Backend Python Developer — CloudPay Iberia (2023 - Actualidad)
- Desarrollo de APIs en FastAPI con Pydantic, JWT y tests automatizados en Pytest.
- Optimización de SQL en PostgreSQL, caché con Redis y despliegue en Docker Compose.

FORMACIÓN
- CFGS Desarrollo de Aplicaciones Multiplataforma (DAM) (2020 - 2022)

STACK TÉCNICO
- Python, FastAPI, Django, PostgreSQL, Redis, Celery, Docker, GitHub Actions, Pytest

IDIOMAS
- Español: Nativo | Inglés: B2""",

    "07_andrea_lopez_bi_analyst.pdf": """ANDREA LÓPEZ FERRER
Business Intelligence & Reporting Specialist

DATOS PERSONALES
Nombre completo: Andrea López Ferrer
NIE: Y4829104T
Fecha de nacimiento: 15/04/1997 (29 años)
Género: Mujer
Nacionalidad: Argentina / Española
Dirección: Rambla de Catalunya 90, 3º 2ª, 08008 Barcelona, España
Teléfono: +34 644 712 830
Email: andrea.lopez.bi@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/andrea-lopez-bi-demo

RESUMEN PROFESIONAL
Especialista en Business Intelligence con 3 años creando cuadros de mando financieros y operativos en Tableau y Excel avanzado. No programa en Python ni diseña modelos predictivos.

EXPERIENCIA PROFESIONAL
1. BI Analyst — Grupo Logístico Med (2023 - Actualidad)
- Modelado de vistas en SQL Server y creación de +20 informes ejecutivos en Tableau.
- Automatización de hojas de cálculo con Power Query y DAX.

FORMACIÓN
- Grado en Administración y Dirección de Empresas (ADE) (2015 - 2019)

STACK TÉCNICO
- Tableau, Power BI, SQL básico, Excel (Power Query / Macros), ERP SAP

IDIOMAS
- Español: Nativo | Inglés: B2""",

    "08_raul_sanchez_sysadmin_asir.pdf": """RAÚL SÁNCHEZ CABRERA
Administrador de Sistemas Informáticos en Red (ASIR)

DATOS PERSONALES
Nombre completo: Raúl Sánchez Cabrera
DNI: 45910284P
Fecha de nacimiento: 21/10/1994 (32 años)
Género: Hombre
Nacionalidad: Española
Dirección: Avenida de Andalucía 112, 5º C, 29007 Málaga, España
Teléfono: +34 609 384 512
Email: raul.sanchez.asir@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/raul-sanchez-asir-demo

RESUMEN PROFESIONAL
Técnico superior ASIR con 5 años de experiencia en administración de servidores Linux y Windows, redes corporativas, copias de seguridad y soporte de infraestructura IT.

EXPERIENCIA PROFESIONAL
1. Systems Administrator — Sistemas Sur S.L. (2021 - Actualidad)
- Administración de servidores Debian/Ubuntu, Nginx, Active Directory y virtualización Proxmox/VMware.
- Configuración de firewalls, VLANs, VPN WireGuard y monitorización con Zabbix y Grafana.

FORMACIÓN
- CFGS Administración de Sistemas Informáticos en Red (ASIR) (2018 - 2020)

STACK TÉCNICO
- Linux, Windows Server, Docker, Nginx, Bash, Ansible, Zabbix, Proxmox, Redes TCP/IP

IDIOMAS
- Español: Nativo | Inglés: B1""",

    "09_marta_jimenez_marketing_digital.pdf": """MARTA JIMÉNEZ PARDO
Digital Marketing & Paid Media Specialist

DATOS PERSONALES
Nombre completo: Marta Jiménez Pardo
DNI: 50293847J
Fecha de nacimiento: 08/02/1998 (28 años)
Género: Mujer
Nacionalidad: Española
Dirección: Calle de Serrano 140, 1º, 28006 Madrid, España
Teléfono: +34 685 219 043
Email: marta.jimenez.mkt@ejemplo-correo.es
LinkedIn: https://www.linkedin.com/in/marta-jimenez-mkt-demo

RESUMEN PROFESIONAL
Especialista en Marketing Digital con 4 años gestionando campañas de publicidad programática, Google Ads y Meta Ads. Conoce el ecosistema adtech desde negocio, sin perfil técnico de programación ni estadística avanzada.

EXPERIENCIA PROFESIONAL
1. Paid Media Manager — Agencia Impulso Digital (2022 - Actualidad)
- Planificación y optimización de presupuestos en Google Ads, Meta Ads y TikTok Ads.
- Seguimiento de ROAS, CPA y CTR en Google Analytics 4 y Looker Studio.

FORMACIÓN
- Grado en Publicidad y Relaciones Públicas (2016 - 2020)
- Máster en Marketing Digital

STACK TÉCNICO
- Google Ads, Meta Business Suite, Google Analytics 4, Looker Studio, HubSpot, Excel

IDIOMAS
- Español: Nativo | Inglés: C1""",

    "10_hugo_fernandez_frontend.pdf": """HUGO FERNÁNDEZ VEGA
Frontend Web Developer (React / TypeScript)

DATOS PERSONALES
Nombre completo: Hugo Fernández Vega
DNI: 48920174D
Fecha de nacimiento: 11/05/1997 (29 años)
Género: Hombre
Nacionalidad: Española
Dirección: Calle Uría 52, 4º A, 33003 Oviedo, España
Teléfono: +34 633 910 284
Email: hugo.fernandez.front@ejemplo-correo.es
GitHub: https://github.com/hfernandez-ui-demo

RESUMEN PROFESIONAL
Desarrollador Frontend con 3 años de experiencia diseñando interfaces web accesibles con React, TypeScript y Tailwind CSS. Sin experiencia en Python, estadística ni ciencia de datos.

EXPERIENCIA PROFESIONAL
1. Frontend Developer — StudioWeb Asturias (2023 - Actualidad)
- Desarrollo de SPAs con React 18, TypeScript, Tailwind CSS y consumo de APIs REST.
- Implementación de sistemas de diseño desde Figma y testing de interfaz con Vitest.

FORMACIÓN
- CFGS Desarrollo de Aplicaciones Web (DAW) (2020 - 2022)

STACK TÉCNICO
- TypeScript, JavaScript, React, Next.js, HTML5, CSS3, Tailwind CSS, Figma, Git

IDIOMAS
- Español: Nativo | Inglés: B2""",
}


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "lote_10_pdfs"
    out_dir.mkdir(parents=True, exist_ok=True)
    for filename, content in CVS.items():
        pdf_bytes = build_pdf_bytes(content)
        target = out_dir / filename
        target.write_bytes(pdf_bytes)
        print(f"Generated {target.name} ({len(pdf_bytes)} bytes)")


if __name__ == "__main__":
    main()
