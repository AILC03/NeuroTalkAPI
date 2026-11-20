# Reglas de negocio

Las reglas siguientes recogen acuerdos de producto. Los mecanismos para aplicarlas están en arquitectura y modelo de datos.

| ID | Regla |
| --- | --- |
| RN-01 | Solo usuarios autenticados acceden a prácticas y datos personales; cada recurso pertenece a un usuario |
| RN-02 | El público de la Beta es mayor de 18 años; no recopilar diagnósticos ni datos personales innecesarios |
| RN-03 | Solo existe rol usuario. Escenarios y sus versiones se cargan por código, sin panel de administración |
| RN-04 | Catálogo inicial: nueve escenarios, tres categorías; fácil, medio y difícil; español |
| RN-05 | Cada práctica conserva escenario/versionado, personaje, objetivo, reglas, dificultad y contexto usados al iniciar; una edición posterior del catálogo no la modifica |
| RN-06 | Un usuario puede mantener cinco prácticas pendientes en total: ACTIVE + PAUSED. Generar feedback no consume un cupo porque la práctica ya terminó |
| RN-07 | El iniciador depende del escenario. Una instrucción de interfaz no es un mensaje del personaje ni un turno USER |
| RN-08 | Contexto personalizado opcional, con valores ficticios por defecto; nunca es obligatorio aportar CV o datos reales |
| RN-09 | Un mensaje USER contiene texto no vacío y como máximo 2,000 caracteres. No se permite editarlo después de enviarlo |
| RN-10 | Cada práctica admite como máximo 30 mensajes USER aceptados. Tras el 25 se avisa que cerrará al 30; un reintento del mismo envío no incrementa el contador |
| RN-11 | El mensaje 30 inicia el cierre; no admitir un 31. Si hay respuesta en proceso, cerrar al resolverla o declarar su fallo, sin bloquear indefinidamente |
| RN-12 | No aceptar otro mensaje mientras haya una respuesta pendiente. El usuario puede reintentar un fallo sin duplicar su mensaje |
| RN-13 | Pausar manualmente, al salir cuando sea notificable o tras 15 minutos de inactividad. Perder conexión no equivale a notificación garantizada |
| RN-14 | Reanudar conserva conversación y configuración. Pausas no cuentan como tiempo de práctica |
| RN-15 | Finalizar manualmente es posible en cualquier momento. Una práctica finalizada no se reabre; volver a practicar crea otra |
| RN-16 | Avance 2 usa respuestas simuladas identificadas. Su cierre muestra métricas reales y el aviso de feedback futuro, no observaciones inventadas |
| RN-17 | Retroalimentación real solo sobre una práctica finalizada: resumen, fortalezas observadas, aspectos por practicar y recomendación; sin diagnósticos ni puntuaciones globales |
| RN-18 | Menos de tres mensajes USER implica evidencia insuficiente; tres o más no garantizan suficiencia. No inventar fortalezas para rellenar secciones |
| RN-19 | Fallar el feedback no invalida el cierre. Reintentos no duplican el resultado visible |
| RN-20 | Estadísticas incluyen prácticas finalizadas con participación USER; separar simuladas y reales. No inferir mejora comunicativa de cantidad de sesiones o tiempo |
| RN-21 | Borrar una práctica elimina mensajes, actividad y feedback asociados y la excluye de métricas |
| RN-22 | Eliminar cuenta elimina sus datos asociados. El profesor solo necesita evidencias ficticias, no acceso a conversaciones de terceros |
| RN-23 | IA real desactivada durante desarrollo/Avance 2; habilitarla al final requiere clave backend y presupuesto explícito |
| RN-24 | Beta final incorpora verificación de correo y recuperación. El prototipo no debe aparentar que ya verifica cuentas |

## Excepciones que la implementación debe cubrir

- Una práctica pausada puede tener una respuesta que terminó de generarse: persistirla si la práctica sigue existiendo, sin reactivar automáticamente el tiempo.
- Borrar una práctica o cuenta mientras se genera una respuesta invalida la operación. Nunca recrear datos al recibir una respuesta tardía.
- Finalizar mientras hay respuesta pendiente impide mensajes nuevos; la política de cierre/resolución se detalla en arquitectura.
- Una práctica sin mensajes USER puede cerrarse y consultarse, pero no suma a estadísticas de prácticas realizadas ni produce feedback.
- Cambiar de proveedor no convierte una sesión simulada existente en real: debe crearse otra práctica.
