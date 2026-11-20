# ADR-006 — Datos mínimos y estadísticas descriptivas

**Estado:** minimización/borrado/métricas aprobados; consultas y conservación propuestas.

## Contexto

NeuroTalk no es una herramienta diagnóstica. Las conversaciones pueden contener información personal; el profesor solo necesita evidencias ficticias. El usuario puede borrar prácticas y cuenta.

## Decisión

Recopilar nombre para mostrar, correo y contraseña, con metadatos operativos necesarios. No dar al profesor acceso a conversaciones ajenas. Borrado físico en base activa con cascadas y descarte de resultados tardíos.

Calcular estadísticas por consulta sobre datos existentes, incluyendo solo prácticas finalizadas con participación. Separar proveedores, excluir pausas y prácticas eliminadas. No almacenar puntuación global ni atribuir porcentajes de mejora comunicativa a frecuencia/tiempo. No incorporar reporte de respuestas inadecuadas en esta etapa.

## Alternativas

- Dashboard con resultados clínicos o puntuación global: contrario al objetivo y alcance.
- Agregados históricos que sobreviven al borrado: complican la expectativa de exclusión; innecesarios para escala inicial.
- Acceso profesor/administrador a todas las prácticas: no solicitado y aumenta exposición.

## Consecuencias

Modelo sencillo de autorización y métricas coherentes con eliminación. La privacidad exige revisar también logs, backups y políticas del proveedor externo; cascadas por sí solas no resuelven esas copias. Antes de publicar: aviso, conservación, consentimiento/información de procesamiento IA y controles 18+ pendientes de concreción.
