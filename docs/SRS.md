# Especificación de requisitos de software (SRS)

**Actualización de alcance para la entrega:** por decisión del responsable del 18 de octubre de 2026, Avance 2 se valida exclusivamente en web. Móvil queda pendiente y no se vuelven a iniciar herramientas Android sin autorización nueva. La base multiplataforma se conserva para una etapa posterior; los objetivos originales no se presentan como funcionalidad nativa entregada. Ver ADR-007.

## 1. Propósito y usuarios

NeuroTalk permite practicar situaciones comunicativas por texto, con personajes simulados y, en la Beta final, con un LLM. Su finalidad es practicar, no diagnosticar ni determinar la capacidad comunicativa general.

La demostración inicial será usada por el profesor con cuentas/datos de prueba. El producto se diseña para usuarios mayores de 18 años; cualquier publicación abierta exige resolver los pendientes de privacidad y operación. Solo existe el rol de usuario.

## 2. Alcance por entrega

| Avance 2 (aproximadamente un mes desde la planificación) | Beta final |
| --- | --- |
| Web; registro/login y perfil básico | Verificación de correo y recuperación de contraseña |
| Nueve escenarios, entrevista como primer flujo vertical | OpenAI API habilitada explícitamente |
| Dificultad y contexto opcional | Resumen y retroalimentación estructurada |
| Chat de guiones, persistencia, pausa y reanudación | Historial completo y dashboard |
| Cierre con datos de sesión, sin feedback ficticio | Análisis descriptivo de actividad |
| Borrado de prácticas/cuenta y pruebas | Evaluación de seguridad, accesibilidad y calidad de IA |

Para el Avance 2 se requiere una lista mínima de prácticas pendientes para reanudar, aunque el historial completo pertenezca a la Beta.

## 3. Requisitos funcionales

| ID | Requisito | Criterio de aceptación |
| --- | --- | --- |
| RF-01 | Registrar y autenticar usuarios | Nombre para mostrar, correo único normalizado y contraseña; nunca devolver el hash; credenciales incorrectas no permiten acceso |
| RF-02 | Gestionar perfil y cierre de sesión | Consultar/editar nombre propio y cerrar sesión; modificar correo queda fuera del Avance 2 |
| RF-03 | Consultar biblioteca | Mostrar nueve escenarios activos por tres categorías y buscar por nombre; acceso a contexto público, objetivo y personaje |
| RF-04 | Configurar práctica | Elegir EASY/MEDIUM/HARD y contexto opcional; escenario no disponible o configuración inválida se rechazan |
| RF-05 | Crear hasta cinco prácticas pendientes | La sexta se rechaza incluso con solicitudes concurrentes; se permite otra al finalizar o eliminar una |
| RF-06 | Intercambiar mensajes simulados | Identificar modo simulado; conservar orden; seguir guion del escenario/dificultad y persistir mensajes |
| RF-07 | Limitar participación | Admitir como máximo 30 mensajes USER, 2,000 caracteres por mensaje; avisar tras el 25 y cerrar tras el 30 |
| RF-08 | Pausar y reanudar | Pausa manual, salida notificable e inactividad de 15 minutos; reanudar conserva configuración y mensajes |
| RF-09 | Finalizar práctica | Cierre manual o por límite, sin nuevos mensajes después; repetir cierre no altera resultados ni duplica operaciones |
| RF-10 | Presentar resultado del prototipo | Mostrar duración, dificultad, cantidad de mensajes y aviso de feedback futuro; no emitir análisis ficticio |
| RF-11 | Generar feedback en Beta | Solo sobre conversación propia finalizada, con evidencia suficiente; salida estructurada y sin diagnósticos/calificación global |
| RF-12 | Recuperar fallos de feedback | Sesión sigue finalizada; mostrar estado fallido y permitir reintento sin duplicar resultados |
| RF-13 | Consultar historial completo | Sesiones propias, con paginación y filtros de escenario/dificultad/fecha/estado; detalle con mensajes y feedback disponible |
| RF-14 | Consultar estadísticas | Sesiones finalizadas con participación, tiempo sin pausas, actividad semanal, categorías, dificultad y escenario frecuente; separar modos |
| RF-15 | Eliminar práctica/cuenta | Confirmación explícita; borrar datos asociados y excluirlos de estadísticas; no afectar otros usuarios |
| RF-16 | Verificar correo y recuperar contraseña | Beta: enlaces de un solo uso y caducidad; respuesta de recuperación no revela existencia de cuenta |

## 4. Requisitos no funcionales

| ID | Requisito verificable |
| --- | --- |
| RNF-01 | Seguridad: autorización por propietario en cada lectura/escritura; HTTPS en despliegue; validación del servidor |
| RNF-02 | Privacidad: credenciales y conversaciones ausentes de logs; claves externas solo en backend; mínimos datos personales |
| RNF-03 | Integridad: operaciones idempotentes de creación/envío/cierre; concurrencia no excede límites ni cambia orden |
| RNF-04 | Accesibilidad: controles etiquetados para lector de pantalla, foco/teclado web, texto escalable, contraste revisado, estados no dependientes solo del color |
| RNF-05 | Portabilidad: ejecutar el flujo principal en navegador durante Avance 2; Android queda pendiente de autorización y validación nativa |
| RNF-06 | Mantenibilidad: módulos separados, proveedor conversacional sustituible y documentación de API versionada |
| RNF-07 | Costos: modo simulado predeterminado, sin llamadas externas al LLM; no cambiar silenciosamente al proveedor real |
| RNF-08 | Resiliencia: conservar mensajes confirmados ante recarga/desconexión; feedback fallido no pierde la sesión |

## 5. Exclusiones

Voz, reconocimiento emocional, cámara, avatares 3D, entrenamiento propio, evaluaciones clínicas, puntuaciones globales, panel administrativo, pagos y reporte de respuestas inadecuadas. No se garantiza chat sin conexión: solo recuperación de datos ya confirmados por el servidor.

## 6. Validación de entrega

El Avance 2 se acepta con el flujo registro → biblioteca → configuración → chat simulado → pausa/reanudación → cierre, persistido en PostgreSQL, probado en navegador web, con autorización y eliminación verificadas. La validación Android queda fuera de esta entrega por ADR-007. Capturas y demostraciones usan datos ficticios. El 25% indicado en el Avance 1 era avance de planificación, no implementación.
