# Arquitectura propuesta

## Componentes

```mermaid
flowchart TD
  Android[Expo Android] --> API[Express REST /api/v1 - Render]
  Web[Expo Web - Vercel] --> API
  API --> DB[(PostgreSQL - Supabase / local)]
  API --> Simulator[Proveedor de guiones - Avance 2]
  API -. Beta habilitada expresamente .-> OpenAI[OpenAI API]
  API -. Beta .-> Mail[Servicio de correo por elegir]
```

Dos repositorios. El cliente nunca accede directamente a tablas ni a OpenAI. Supabase se utiliza como PostgreSQL gestionado, no como sustituto automático de Express o como autenticación paralela.

Propuesta de módulos backend: `auth`, `users`, `scenarios`, `practice-sessions`, `messages`, `feedback`, `statistics`, con validación/controlador → servicio de aplicación → Prisma. Los adaptadores externos se separan de las reglas del dominio.

## Proveedor intercambiable

`ConversationProvider` recibe configuración inmutable + contexto ordenado y devuelve respuesta de personaje. Adaptadores `SimulatedProvider` y futuro `OpenAIProvider`. El simulador usa pasos/ramas por escenario/dificultad; no llama a OpenAI ni evalúa capacidades del usuario.

El proveedor se fija al crear la práctica. La falta de clave o de presupuesto no produce una conmutación silenciosa. Registrar metadatos técnicos de generación, sin cuerpo de conversación en logs.

## Estados de práctica

Propuesta técnica que concreta los acuerdos:

```mermaid
stateDiagram-v2
  [*] --> ACTIVE
  ACTIVE --> PAUSED: pausa / salida notificable / inactividad
  PAUSED --> ACTIVE: reanudar
  ACTIVE --> COMPLETED: finalizar / mensaje 30
  PAUSED --> COMPLETED: finalizar
  ACTIVE --> CLOSING: cierre con respuesta pendiente
  CLOSING --> COMPLETED: respuesta guardada o fallo resuelto
```

`CLOSING` es transitorio y cuenta como pendiente para el límite de cinco hasta `COMPLETED`. No admite nuevos mensajes ni reanudación. Se incluye para evitar que otra pestaña envíe mientras termina una generación. El contador de cupos considera ACTIVE, PAUSED y CLOSING; este último es un estado técnico de una práctica todavía no finalizada.

Al alcanzar 30, pasar a CLOSING en la misma transacción que acepta el mensaje. Tras respuesta o fallo definitivo, establecer `finishedAt` y COMPLETED. En el prototipo esta transición será rápida; en Beta requerirá recuperación de operaciones abandonadas.

Feedback usa estados independientes: NOT_REQUESTED, PENDING, PROCESSING, READY, FAILED, INSUFFICIENT, NOT_AVAILABLE. NOT_AVAILABLE corresponde al simulador, sin feedback falso. COMPLETED no significa que el feedback esté listo.

## Orden, reintentos y concurrencia

1. Para crear una práctica, bloquear la fila del usuario en una transacción y contar prácticas pendientes; rechazar la sexta. Un simple `count` seguido de `create` no basta.
2. Para enviar, bloquear la práctica y comprobar propietario/estado/inactividad/límite. Una clave `clientMessageId` identifica el envío en esa práctica.
3. Persistir mensaje USER y reservar una única operación de respuesta con estado PENDING. Asignar secuencia bajo bloqueo. Incrementar el contador solo por un mensaje nuevo.
4. Confirmar transacción **antes** de llamar al proveedor. No mantener transacciones abiertas durante llamadas externas.
5. Finalizar la respuesta en otra transacción si la operación conserva su identificador de intento y no fue borrada. Mensaje ASSISTANT referencia la operación con unicidad; respuestas tardías de intentos anteriores no se insertan.
6. Reintentar reutiliza la operación y el mensaje USER, pero usa un nuevo identificador de intento. No prometer cobro exactamente una vez en el proveedor externo tras fallos ambiguos.
7. Cierre y feedback usan comparación de estados y unicidad. Borrado gana frente a respuestas tardías; no usar `upsert` que reconstruya prácticas.

Propuesta Beta: arrendamiento de 60 segundos por operación, timeout de proveedor menor al arrendamiento y recuperación de operaciones vencidas por tarea y en cada acceso. Ajustar con mediciones; no reintentar automáticamente llamadas cuyo resultado/cobro sea ambiguo.

## Inactividad y duración

La aplicación ofrece pausa explícita y notifica salida cuando puede. Heartbeats de una pantalla abierta **no reinician la inactividad conversacional**. Solo un envío aceptado, respuesta persistida o reanudación actualiza la referencia de actividad.

Propuesta para medir: intervalos `PracticeActivity` abiertos al iniciar/reanudar, cerrados al pausar/finalizar. Si pasan 15 minutos sin actividad conversacional, el servidor cierra el intervalo en `lastInteractionAt + 15 min`, no cuando el usuario regresa horas después. Cada endpoint normaliza primero una sesión vencida; una tarea periódica es optimización, no requisito de exactitud.

La duración incluye espera entre mensajes hasta el umbral de inactividad: no equivale a tiempo cognitivo ni tiempo escribiendo. La UI la denomina "tiempo de práctica" y explica su cálculo. No sumar espera de feedback. Una respuesta recibida estando pausada no abre un intervalo. Cerrar el intervalo de actividad al solicitar cierre, no tras esperar al proveedor.

## Borrado y estadísticas

Estadísticas calculadas por consulta inicialmente, sin tabla de dashboard ni copias agregadas. Borrar datos hace que dejen de contar inmediatamente. Agrupar por fecha de finalización en la zona horaria del usuario (valor IANA; propuesta de respaldo `America/Tijuana`). Semana propuesta: lunes a domingo. Tiempo de una práctica se atribuye a su día de cierre en esta primera versión; no afirmar distribución minuto a minuto entre días.

## Despliegue

Web estática Expo → Vercel; API → Render; PostgreSQL → Supabase. Configurar CORS con orígenes explícitos, HTTPS, variables secretas, conexiones con TLS y presupuestos/cuotas. Revisar conexión directa o pool apto para Prisma y migraciones según disponibilidad de IPv4/IPv6. Ningún despliegue ni conexión remota ha sido realizado.
