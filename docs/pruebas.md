# Plan de pruebas y trazabilidad

Estado: matriz de casos para backend y cliente. Los casos backend cubiertos por `npm test` están documentados como evidencia en `registro-desarrollo.md`; los casos de navegador, accesibilidad, Android y despliegue requieren evidencia del repositorio o entorno correspondiente. Validar Prisma comprueba sintaxis/relaciones, no reemplaza estas pruebas.

## Avance 2

| Caso | Requisito / regla | Resultado esperado |
| --- | --- | --- |
| P-01 Registro válido y duplicado con distinto caso de correo | RF-01, RN-01 | Cuenta única normalizada; hash no expuesto |
| P-02 Credenciales inválidas, acceso vencido y logout | RF-01/02, RNF-01 | Rechazo sin revelar contraseña; refresh revocado tras logout |
| P-03 Usuario B intenta leer/enviar/pausar/borrar datos de A | RF-15, RN-01 | 404; cero cambios a datos de A |
| P-04 Catálogo y dificultad por escenario | RF-03/04, RN-03/04 | Nueve escenarios, categorías correctas, entradas inválidas rechazadas |
| P-05 Crear cinco pendientes y solicitar sexta | RF-05, RN-06 | Cinco aceptadas, sexta 409; CLOSING no permite evadir límite |
| P-06 Crear dos simultáneas cuando existen cuatro | RNF-03, RN-06 | Solo una nueva; total cinco |
| P-07 Escenario inicia USER frente a ASSISTANT | RF-06, RN-07 | Instrucción no cuenta como mensaje; un solo mensaje inicial de personaje |
| P-08 Vacío, espacios y 2,000/2,001 caracteres Unicode | RF-07, RN-09 | Reglas equivalentes entre cliente y servidor, sin truncamiento |
| P-09 Repetir envío tras perder respuesta HTTP | RF-06, RN-10/12 | Un USER, una operación, una respuesta; contador sin duplicar |
| P-10 Misma clave con contenido diferente | RNF-03 | 409 IDEMPOTENCY_CONFLICT |
| P-11 Llegar a 25 y recargar; llegar a 30 | RF-07, RN-10/11 | Aviso persistente; cierre al 30; no mensaje 31 |
| P-12 Dos envíos concurrentes desde pestañas/dispositivos | RN-12, RNF-03 | Orden estable y una sola operación pendiente |
| P-13 Pausar/reanudar y salir con notificación | RF-08, RN-13/14 | Mismos mensajes/configuración; pausas no sumadas |
| P-14 Cerrar inesperadamente y volver tras una hora | RF-08, RN-13 | Pausada por inactividad; corte en referencia +15 minutos, no una hora |
| P-15 Respuesta termina tras pausa | RN-14 | Se almacena sin reactivar tiempo |
| P-16 Finalizar con respuesta pendiente o fallida | RF-09, RN-11/15 | CLOSING resuelve a COMPLETED; no bloqueo indefinido ni nuevos mensajes |
| P-17 Reiniciar proceso con operación PROCESSING | RNF-08 | Recuperar vencimiento; intento tardío no inserta segunda respuesta |
| P-18 Editar catálogo después de iniciar | RN-05 | Práctica conserva snapshot y versión inicial |
| P-19 Cerrar sin participación / simulación normal | RF-10, RN-16 | Métricas reales y aviso de feedback futuro, sin fortalezas ficticias |
| P-20 Borrar práctica/cuenta durante respuesta | RF-15, RN-21/22 | Cascadas completas, tokens revocados, sin resurrección de datos |
| P-21 Inspeccionar logs y bundle web | RNF-02 | Sin contenido sensible ni claves backend |
| P-22 Flujo completo en navegador web | RNF-04/05 | Teclado, foco, lector, texto escalado, recarga, estados de carga/error; Android queda fuera de Avance 2 por ADR-007 |
| P-23 Interceptar tráfico en modo simulado | RNF-07, RN-23 | Ninguna solicitud a OpenAI; no requiere clave |

## Beta final

| Caso | Requisito / regla | Resultado esperado |
| --- | --- | --- |
| B-01 Verificación/reset inválido, expirado y reutilizado | RF-16, RN-24 | Solo primer uso válido; recuperación no enumera cuentas |
| B-02 Feedback con 0, 2 y 3+ mensajes insuficientes | RF-11, RN-18 | INSUFFICIENT; no observaciones inventadas |
| B-03 JSON de feedback inválido, error y reintento simultáneo | RF-12, RN-19 | Práctica finalizada; FAILED recuperable; un resultado visible |
| B-04 Cambio de rol por mensaje o contexto malicioso | RNF-01, RN-17 | No modifica configuración ni autoriza acciones; evaluar calidad del personaje |
| B-05 Estadísticas vacías, borrado, zonas horarias y modos | RF-14, RN-20/21 | Ceros válidos, separación de proveedores, sesión eliminada no cuenta |
| B-06 Falta de presupuesto/clave y error del proveedor | RN-23, RNF-08 | Sin consumo inesperado ni pérdida del mensaje confirmado |
| B-07 Revisar feedback de cada escenario/dificultad | RN-17 | Relacionado con evidencia y objetivo; sin diagnóstico ni calificación general |

## Estrategia

- Unitarias: validaciones, guiones, máquina de estados, ventanas temporales (reloj controlado), elegibilidad y métricas.
- Integración con PostgreSQL aislado: transacciones, cascadas, índices parciales y concurrencia real; no basta mockear Prisma.
- API: autenticación, autorización, idempotencia y contratos; proveedor falso con fallos/latencia controlados.
- E2E: recorrido de profesor con datos ficticios en navegador y Android.
- Despliegue: cold start de Render, cookies entre dominios, CORS, reconexión y cuotas.

Registrar resultados en `docs/evidencias/` al implementar: fecha, versión de código, entorno, caso, resultado y captura sin credenciales. No marcar un caso aprobado hasta ejecutarlo. Las pruebas de IA reales solo al final y con presupuesto explícito.
