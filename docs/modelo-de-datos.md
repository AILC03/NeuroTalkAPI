# Modelo de datos y diccionario

El archivo `prisma/schema.prisma` es una **propuesta técnica inicial**, no una base desplegada. IDs UUID como detalle técnico; fechas `timestamptz` en UTC. Los ejemplos de categorías/dificultad se traducen al español en UI, no en los valores de API.

```mermaid
erDiagram
  User ||--o{ PracticeSession : realiza
  User ||--o{ AuthSession : autentica
  User ||--o{ AuthActionToken : recibe
  User ||--o{ UserConsent : acepta
  Scenario ||--|{ ScenarioVersion : versiona
  ScenarioVersion ||--o{ PracticeSession : origina
  PracticeSession ||--o{ Message : contiene
  PracticeSession ||--o{ PracticeActivity : registra
  PracticeSession ||--o{ ReplyOperation : genera
  PracticeSession ||--o| Feedback : produce
  ReplyOperation ||--o| Message : responde
```

## Diccionario resumido

| Modelo | Campos / significado |
| --- | --- |
| User | `displayName`, `email` normalizado único, `passwordHash`, `timeZone`, `emailVerifiedAt`, marcas de tiempo |
| AuthSession | Sesión de acceso por dispositivo/navegador; hash de refresh token, expiración y revocación. No confundir con práctica |
| AuthActionToken | Beta: hash de token de verificación o recuperación, propósito, expiración y consumo |
| UserConsent | Beta: tipo/versión de aviso o consentimiento, fecha de aceptación/revocación; texto y mecanismo legal pendientes |
| Scenario | Clave estable única y disponibilidad; nueve registros iniciales |
| ScenarioVersion | Número de versión por escenario; título, categoría, descripción pública, contexto, rol IA, objetivo, iniciador, duración estimada, configuración/guiones versionados |
| PracticeSession | Propietario, versión del escenario, instantánea de configuración, contexto personalizado, dificultad, proveedor y modelo del proveedor, estados de práctica/feedback, conteo USER, actividad y cierre |
| PracticeActivity | Intervalo de tiempo abierto/cerrado de práctica; no es telemetría de teclado |
| Message | Rol USER/ASSISTANT, texto, secuencia, ID de envío cliente para USER y vínculo único a operación para respuesta ASSISTANT |
| ReplyOperation | Respuesta pendiente/en proceso/lista/fallida; vínculo único a un USER o mensaje inicial, ID de intento y vencimiento; modelo/prompt/tokens opcionales |
| Feedback | Un resultado visible por práctica; resumen, listas de fortalezas/aspectos y recomendación; versiones/modelo y momento de generación |

`scenarioSnapshot` contiene la configuración efectiva completa al iniciar (incluye versión, comportamiento por dificultad y versión de guion/prompt). `customContext` solo campos permitidos por escenario; validar con esquema de entrada. JSON no significa entrada arbitraria confiable. Las instantáneas no se devuelven completas al cliente si contienen instrucciones internas.

`provider` admite `SIMULATED`, `GEMINI` y `OPENAI`; este último se conserva para no romper datos históricos. `providerModel` registra el identificador de modelo usado en una práctica real y debe quedar nulo cuando el proveedor es `SIMULATED` (restricción `PracticeSession_model_matches_provider`).

Para el Avance 2 se implementan User, Scenario, ScenarioVersion, PracticeSession, Message, PracticeActivity, ReplyOperation y AuthSession. Feedback, tokens de correo y consentimientos se dejan diseñados para la Beta; no se afirma que sus flujos estén implementados.

## Integridad ya expresada en Prisma

- Correo, clave de escenario, versión por escenario, secuencia por práctica y clave de creación por usuario: únicos.
- Mensaje de envío: único por `(sessionId, clientMessageId)` cuando existe.
- Una respuesta ASSISTANT como máximo por operación; un feedback visible como máximo por práctica.
- Cascada al eliminar usuario → prácticas → mensajes/operaciones/intervalos/feedback; sesiones de autenticación, tokens y consentimientos también se eliminan.
- Escenarios/versiones referenciados no se borran en cascada: desactivar catálogo o crear otra versión.
- Índices para propietario/estado, historial, operaciones pendientes y actividad.

## Restricciones que requieren SQL o transacciones

No todo cabe en Prisma. La migración `202610160001_integrity` aplica CHECKs de conteo/texto/fechas/roles, correo normalizado e índices únicos parciales de intervalos y operaciones. **Aplicada en desarrollo y pruebas locales.** Los servicios de prácticas ya usan bloqueos de usuario/práctica, idempotencia y autorización; concurrencia y cascadas se probaron con PostgreSQL real. Lista de restricciones a conservar:

1. `CHECK` de conteo USER entre 0 y 30; texto USER no vacío y `char_length(content) <= 2000` (acordar conteo Unicode con frontend; no depender de `string.length` JS para equivalencia).
2. Intervalos `endedAt >= startedAt`, fin de sesión posterior al inicio y coherencia de COMPLETED con `finishedAt`.
3. Índice único parcial: un intervalo abierto por práctica (`endedAt IS NULL`).
4. Índice único parcial: una operación PENDING/PROCESSING por práctica. Una operación inicial como máximo por práctica (`sourceMessageId IS NULL`).
5. Bloqueo del usuario para límite de cinco y de práctica para secuencias, conteos y transiciones. Validar pertenencia del mensaje origen a la misma práctica y rol USER.
6. Inmutabilidad de versiones publicadas, snapshots y mensajes desde los servicios; no existen endpoints de edición de mensajes.
7. Normalizar correo antes de guardar y consultar; considerar índice funcional `lower(email)` como defensa si se permite escritura fuera del servicio.
8. Una clave de idempotencia repetida con otro contenido debe devolver conflicto, no reutilizar silenciosamente el recurso.

Los UUID no sustituyen autorización. No confiar en permisos de frontend ni asumir que las políticas RLS de Supabase protegen conexiones backend privilegiadas.

## Seeds planificados

Crear nueve escenarios con clave estable y versión 1, validar contenido de cada nivel y cargar de manera idempotente. No editar una versión usada: aumentar el número. Las semillas no deben borrar sesiones o crear usuarios con contraseñas conocidas en producción. El catálogo detallado está en `escenarios.md`.
