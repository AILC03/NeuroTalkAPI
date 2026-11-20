# ADR-004 — Simulador gratuito primero, OpenAI al final

**Estado:** aprobado; interfaz y recuperación propuestas.

## Contexto

Proyecto escolar con objetivo de $0 durante desarrollo. ChatGPT Plus no incluye consumo de API. Avance 2 requiere respuestas simuladas, no LLM.

## Decisión

Definir proveedor conversacional sustituible. Usar guiones deterministas por escenario/dificultad durante desarrollo, sin clave ni llamadas a OpenAI. Mostrar modo de demostración. Persistir proveedor por práctica y no cambiarlo a mitad de conversación.

Al final, habilitar adaptador OpenAI con clave solo en backend y presupuesto aprobado. Simulación y análisis de feedback son procesos separados. Avance 2 presenta métricas reales y aviso de feedback futuro, no comentarios predefinidos como análisis del usuario.

## Alternativas

- Usar API desde el inicio: implica costo y dependencia innecesarios para validar el flujo.
- Automatizar la interfaz de ChatGPT Plus: no es la integración API prevista; descartado.
- Entrenar modelo propio: fuera del alcance.

## Consecuencias

Pruebas reproducibles y costo de IA cero en modo simulado; no se promete gratuidad del LLM final ni de alojamiento indefinidamente. Deben probarse diferencias entre guiones y generación real. El simulador no acredita calidad de un modelo ni genera feedback personalizado. Definir límites diarios/tokens, modelo y presupuesto antes de activar el adaptador real.
