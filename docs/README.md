# Base documental de NeuroTalk

Versión 0.1. Fuentes: anteproyecto, Avance 1 y respuestas del responsable del proyecto en esta conversación.

## Cómo leer los acuerdos

- **Aprobado:** requisito confirmado por Ángel.
- **Propuesta técnica:** detalle necesario para diseñar; puede modificarse antes de implementar y no se presenta como decisión de producto ya aprobada.
- **Pendiente:** información que no debe inventarse.

Las reglas identificadas como RN y los requisitos RF/RNF permiten vincular pruebas y endpoints. Los ADRs documentan razones y consecuencias, no certifican que exista código.

## Documentos

| Archivo | Propósito |
| --- | --- |
| `SRS.md` | Alcance y requisitos verificables |
| `reglas-de-negocio.md` | Reglas del dominio y excepciones |
| `arquitectura.md` | Componentes, estados, concurrencia y duración |
| `modelo-de-datos.md` | Relaciones, campos, restricciones e índices |
| `api.md` | Contrato REST preliminar |
| `escenarios.md` | Catálogo y simulación |
| `seguridad-privacidad.md` | Autenticación y tratamiento de datos |
| `pruebas.md` | Casos y trazabilidad |
| `plan.md` | Secuencia de trabajo sin estimaciones por horas |
| `validacion-inicial.md` | Comprobaciones ejecutadas y alertas de dependencias |
| `desarrollo-local.md` | Implementación actual, ejecución local y bloqueos de conexión |
| `registro-desarrollo.md` | Cambios implementados y evidencias por módulo |
| `pendientes-beta.md` | Pendientes del backend para la entrega funcional de la Beta |
| `entrega-beta/` | Entrega de la Beta: pendientes, specs, evidencias y guía del frontend |
| `adr/` | Decisiones arquitectónicas |

## Supuestos y pendientes antes de la Beta pública

1. Proveedor de correo, dominio/remitente y mecanismo de verificación de mayoría de edad. Se propone declaración 18+, sin fecha de nacimiento; requiere confirmación.
2. Modelo concreto de OpenAI, presupuesto máximo y límites diarios por usuario. Sin presupuesto aprobado, la integración real permanece deshabilitada.
3. Texto definitivo de términos, aviso de privacidad, versiones y plazos de conservación/backups. No están resueltos por la mera creación de tablas.
4. Fórmula técnica de tiempo activo y vencimiento de tokens propuesta en arquitectura/seguridad, a validar con pruebas.
5. Diseños de registro, perfil, estados vacíos, errores y prácticas pausadas: no están completos en los mockups aportados.
6. Objetivos medidos de rendimiento y concurrencia para el despliegue gratuito. No prometer tiempos del LLM ni disponibilidad del alojamiento sin medirlos.
7. Claves de API, conexiones Supabase y cuentas Render/Vercel: no configuradas.

No se incluyen voz, cámara, diagnósticos, panel administrativo, reporte de respuestas inadecuadas, pagos, modo sin conexión ni entrenamiento de un modelo propio.
