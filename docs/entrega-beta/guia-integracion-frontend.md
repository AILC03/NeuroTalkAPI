# Guía de integración del frontend — Beta

Documento para el repositorio `neurotalk-app`. Describe lo que el cliente debe hacer para
consumir el backend `beta-v1` desplegado en Render. El contrato completo está en
[`docs/api.md`](../../api.md); esta guía traduce ese contrato a trabajo concreto.

**Estado del backend:** desplegado y verificado. Evidencia en
[`docs/evidencias/2026-11-29-beta-v1.md`](../../evidencias/2026-11-29-beta-v1.md).

## 1. Configuración

```dotenv
EXPO_PUBLIC_API_URL="https://neurotalkapi.onrender.com"
```

- El cliente ya normaliza `/api/v1`; funciona con dominio solo o con dominio + prefijo.
- Ninguna clave de Gemini ni de Brevo va en el cliente. Si aparece `EXPO_PUBLIC_*KEY*`, es
  un error.
- Tras cambiar la variable, hay que **reconstruir** la exportación web.

## 2. Registro

El backend ahora exige tres consentimientos explícitos. El formulario necesita casillas
reales, no un valor fijo.

```ts
await request("/auth/register", "POST", {
  displayName,
  email,
  password,
  acceptances: {
    privacyNotice: true,
    aiProcessing: true,
    adultDeclaration: true,
  },
});
```

| Respuesta | Significado |
| --- | --- |
| 201 | Cuenta creada; no inicia sesión automáticamente |
| 400 `CONSENT_REQUIRED` | Falta aceptar algo o está en `false` |
| 409 `EMAIL_ALREADY_EXISTS` | Correo ya registrado |

El texto de las casillas debe mencionar: aviso de privacidad, procesamiento con IA y
mayoría de edad. Guardar la aceptación también en el backend evita discusiones posteriores.

## 3. Sesión

```ts
const result = await request<Tokens & { user: User }>("/auth/login", "POST", {
  email, password, platform: web ? "web" : "android",
});
```

- Web: el refresh viaja en cookie `HttpOnly`; el access se guarda **siempre en memoria**.
- Web: `login` y `refresh` necesitan `Origin` permitido y `X-CSRF-Token: 1`; el
  `http.ts` actual ya los envía.
- Renovar: `POST /auth/refresh` con `{ platform: "web" }`, sin cuerpo de token.
- **Una sola renovación a la vez**: dos pestañas renovando en paralelo hacen que la segunda
  reciba 401 por rotación.

### Diagnóstico entre Vercel y Render

1. Iniciar sesión y abrir DevTools → Application → Cookies.
2. Confirmar que `neurotalk_refresh` aparece con `HttpOnly` y `Secure`.
3. Recargar: si vuelve al login, el navegador no está enviando la cookie.
4. Probar en otro navegador antes de tocar código: es un bloqueo de cookies de terceros.
5. Solución real: dominio propio con API en subdominio, o proxy del mismo origen.

No intentar arreglarlo guardando el refresh en `localStorage`.

## 4. Perfil y consentimientos

`GET /users/me` devuelve:

```json
{
  "id": "...", "displayName": "...", "email": "...", "timeZone": "America/Tijuana",
  "emailVerifiedAt": null,
  "consents": [{ "type": "AI_PROCESSING", "policyVersion": "beta-1", "acceptedAt": "...", "revokedAt": null }]
}
```

- Mostrar el estado de la IA real según si `AI_PROCESSING` está vigente.
- Revocar: `DELETE /users/me/consents/AI_PROCESSING` → 204.
- Sin consentimiento vigente, crear práctica real devuelve `403 AI_CONSENT_REQUIRED`. El
  modo simulado sigue disponible.
- La verificación de correo **no bloquea** practicar; solo se informa.

## 5. Correo

### Verificación

```ts
await authorized("/auth/verification/request", "POST"); // 202, o 204 si ya estaba
```

El usuario recibe un enlace `APP_WEB_URL/?verify=TOKEN`. La pantalla debe:

1. Leer `verify` de la URL.
2. Llamar `POST /auth/verification/confirm` con `{ token }` **sin** `Authorization`.
3. Mostrar 204 como éxito y 400 como enlace inválido o vencido.
4. Limpiar el parámetro de la URL después de confirmar.

### Recuperación

```ts
await request("/auth/password-reset/request", "POST", { email }); // siempre 202
```

El enlace llega como `?reset=TOKEN`. La pantalla pide la nueva contraseña y llama
`POST /auth/password-reset/confirm` con `{ token, newPassword }`. Al responder 204 **todas
las sesiones se revocan**: hay que limpiar el estado local y volver al acceso.

## 6. Conversación

Flujo por turno:

1. `POST /practices` con `clientRequestId` UUID estable.
2. `POST /practices/:id/messages` con `clientMessageId` UUID estable.
3. Respuesta 202 con `replyOperationId`.
4. Si el estado no está listo, consultar `GET /practices/:id/replies/:operationId` con
   espera creciente (1 s, 2 s, 3 s… máximo 5 intentos).
5. Insertar el mensaje ASSISTANT cuando llegue `READY`.

### Mostrar el proveedor

Cada respuesta trae `provider` y `fallbackReason`:

| Situación | UI sugerida |
| --- | --- |
| `provider: "GEMINI"` | Normal, sin aviso |
| `provider: "SIMULATED"` con `fallbackReason` | «Respuesta de respaldo: el modelo no estaba disponible» |
| `practice.fallbackMode: true` | Aviso persistente: «el resto de esta práctica usará el simulador» |
| `FAILED` con `errorCode: "BLOCKED"` | «El contenido fue bloqueado». Botón de reintento |

No ocultar el respaldo: es el punto donde el usuario podría creer que habló con IA cuando
no fue así.

### Reintentos e idempotencia

- Reintentar con **el mismo** `clientMessageId` no duplica el mensaje.
- Repetir con otro contenido devuelve `409 IDEMPOTENCY_CONFLICT`.
- Tras un `FAILED` recuperable, usar `POST /practices/:id/replies/:operationId/retry`.
- No reintentar tras `REPLY_SUPERSEDED`: significa que la conversación continuó.

## 7. Retroalimentación

Es **manual**: se solicita desde la pantalla de resultado.

```ts
const view = await authorized(`/practices/${id}/feedback`, "POST");
```

| `status` | Qué mostrar |
| --- | --- |
| `READY` | Resumen, fortalezas, aspectos y recomendación |
| `INSUFFICIENT` | «No hay participación suficiente para evaluar» |
| `NOT_AVAILABLE` | Práctica simulada: no hay feedback real |
| `PROCESSING` | Indicador y reintento de consulta |
| `FAILED` | Motivo y botón **Reintentar** (`POST /practices/:id/feedback/retry`) |

Cada fortaleza y aspecto trae `evidence`, una cita literal del usuario. Mostrarla como
cita textual; el backend ya verificó que existe en la conversación.

No añadir puntuaciones, niveles ni comparaciones: el backend las prohíbe y sería
contradictorio con el producto.

## 8. Historial

```ts
authorized(`/practices?status=COMPLETED&provider=GEMINI&from=2026-11-01&to=2026-12-01&limit=20`);
```

- `from` y `to` aceptan `YYYY-MM-DD` o fecha-hora ISO; el servidor los interpreta en la
  zona del perfil.
- Cada elemento trae `hasFeedback`; usar `GET /practices/:id/feedback` solo al abrir el
  detalle.
- Paginar con `nextCursor`; no calcular páginas por número.

## 9. Estadísticas

```ts
authorized(`/statistics?provider=GEMINI&from=2026-10-31&to=2026-11-30`);
```

`provider` es **obligatorio**: no mezclar simuladas y reales. La respuesta incluye
`period`, `eligibleDefinition`, `totals`, `activity`, `byCategory`, `byDifficulty`,
`frequentScenario` y `frequentScenarioTie`.

- Mostrar porcentajes solo si se calculan sobre `totals.practices`; el backend envía
  conteos.
- Si `frequentScenario` es `null`, mostrar estado vacío, no un escenario inventado.
- Si `frequentScenarioTie` es `true`, decir «dos escenarios empatan» en lugar de elegir uno
  como ganador.
- No presentar estas cifras como progreso o mejora: son descriptivas.

## 10. Errores

| Código | Mensaje al usuario |
| --- | --- |
| `UNAUTHENTICATED` | Vuelve a iniciar sesión |
| `CONSENT_REQUIRED` | Acepta los tres avisos para continuar |
| `AI_CONSENT_REQUIRED` | Activa el procesamiento con IA en tu perfil |
| `PRACTICE_NOT_COMPLETED` | Finaliza la práctica antes de pedir retroalimentación |
| `FEEDBACK_FAILED` | Usa el botón de reintento |
| `EMAIL_NOT_CONFIGURED` | El correo no está disponible en este entorno |
| `RATE_LIMITED` | Espera unos minutos |
| `INVALID_TOKEN` | El enlace caducó; solicita otro |

Usar siempre `error.message` del backend y `X-Request-Id` para soporte. Nunca mostrar
mensajes crudos de la red.

## 11. Comprobación sugerida

1. Registro sin aceptar consentimientos → error visible.
2. Registro completo, login, recarga de página → sesión restaurada.
3. Práctica real con tres mensajes; verificar aviso cuando `fallbackReason` exista.
4. Finalizar y solicitar feedback; comprobar las citas.
5. Historial filtrado por proveedor y fechas.
6. Estadísticas con `provider` cambiado: las cifras no se mezclan.
7. Enlace de verificación abierto desde el correo (`?verify=`) y confirmación en pantalla.
8. Eliminar cuenta y confirmar que el acceso ya no funciona.

Registrar cada resultado en `neurotalk-app/docs/registro-desarrollo.md`, distinguiendo
pruebas web de Android, que sigue fuera de alcance.
