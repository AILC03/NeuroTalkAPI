# ADR-007 — Avance 2 web y aplazamiento móvil

**Estado:** aprobado por el responsable el 18 de octubre de 2026.

## Contexto

Las pruebas Android/Android Studio congelaron el equipo. El responsable pidió detener ese trabajo y dejar bien preparado el recorrido web para la entrega escolar.

## Decisión

Priorizar exclusivamente web en Avance 2. No iniciar Android Studio, emuladores ni herramientas nativas sin una autorización nueva. Conservar Expo/React Native y dependencias compartidas, sin borrar trabajo, para evaluar móvil posteriormente.

La validación de interfaz se realiza con navegador de escritorio y ventanas web estrechas. La automatización usa Edge headless con un único worker y bases locales de pruebas; un viewport de 390 px no se denomina prueba Android.

## Consecuencias

- Criterio inmediato: recorrido web completo, errores/recuperación, navegación, historial, límites de prácticas y persistencia.
- Móvil sigue pendiente, sin promesa de APK o validación nativa terminada.
- Backend REST, PostgreSQL y modo simulado no cambian. No se habilita OpenAI ni se incurre en consumo del modelo.
- La entrega se demuestra localmente con datos ficticios. Las alertas de dependencias y requisitos pendientes de privacidad/despliegue impiden equiparar la demostración con una publicación pública aprobada.
- README, manual y registro del frontend se actualizan para evitar volver a iniciar herramientas que afectaron el equipo.
