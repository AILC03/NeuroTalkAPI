# Plan técnico — Spec 007: Validación y entrega

Traduce la [spec](spec.md) aprobada. Solo backend (`neurotalk-api`).

**Estado:** aprobado el 29 de noviembre de 2026. Recorrido ejecutado por el agente,
merge a `main` autorizado y etiqueta `beta-v1`.

## Secuencia

1. Verificación local completa.
2. Migraciones a Supabase con conexión de sesión.
3. Configuración de Render documentada y confirmada.
4. Integración de `dev` en `main` y despliegue.
5. Recorrido desplegado con cuenta ficticia.
6. Evidencia, etiqueta y documentación.

## Detalle por paso

### 1. Verificación local (RF-1, RF-2, RF-3)

```powershell
npm run typecheck
npm run build
npm run db:validate
$env:TEST_DATABASE_URL="..."; npm test
npm audit
git status --short
git ls-files | Select-String -Pattern "^\.env$|secret|credential"
```

- Se exige **0 pruebas omitidas**.
- La auditoría debe coincidir con lo documentado: 3 alertas altas de Prisma/`effect`.
- Se confirma que `.env` no está versionado y que no hay claves en archivos rastreados.

### 2. Migraciones (RF-4, RF-5, RF-6)

```powershell
npm run db:migrate        # usa DIRECT_URL, la conexión de sesión
```

Verificación con consulta de solo lectura: las seis migraciones en
`_prisma_migrations` y las prácticas existentes conservan `provider`.

**Importante:** no usar `db:migrate:test` para producción; ese comando valida el sufijo
`_test` y reescribe `DIRECT_URL`.

### 3. Render (RF-7 a RF-10)

Variables necesarias:

| Variable | Valor |
| --- | --- |
| `CONVERSATION_PROVIDER` | `GEMINI` |
| `GEMINI_API_KEY` | clave del proyecto con nivel gratuito |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_TIMEOUT_MS` | `120000` |
| `TRUST_PROXY` | `true` |
| `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `APP_WEB_URL` | correo; opcionales en conjunto |
| `CLIENT_ORIGINS` | `https://neurotalk.vercel.app`, sin barra final |
| `NODE_ENV` | `production` |

Sin ellas, el servicio arranca en `SIMULATED` y los endpoints de correo responden 503;
no se rompe nada, pero la Beta no cumple RF-13.

### 4. Integración (RF-4, RF-20)

```powershell
git checkout main
git merge --no-ff dev
git push origin main
```

Render despliega al recibir `main`. Se vigila `/api/v1/health` hasta ver
`mode: "GEMINI"`, con un máximo de 10 minutos por el arranque en frío.

Reversión: en Render, *Rollback* al despliegue anterior; el commit previo es
`9c51bdf`. Las migraciones son aditivas y no bloquean volver al código anterior.

### 5. Recorrido desplegado (RF-11 a RF-16)

Script temporal con `BASE_URL`, nunca versionado, que:

1. Consulta `health`.
2. Registra una cuenta ficticia con consentimientos.
3. Inicia sesión y renueva con refresh por cookie.
4. Crea una práctica real y envía un mensaje; verifica `provider: GEMINI`.
5. Finaliza, solicita feedback y consulta el resultado y las estadísticas.
6. Elimina la cuenta y confirma 404 en el acceso.

Se registra únicamente: estado, códigos, tiempos y si el proveedor fue `GEMINI`. Nunca
tokens, cookies, claves ni contenido de mensajes.

### 6. Evidencia y cierre (RF-17 a RF-20)

`docs/evidencias/2026-11-29-beta-v1.md` con:

- Fecha, commit desplegado y URL.
- Comandos ejecutados y resultado.
- Recorrido paso a paso con códigos HTTP.
- Limitaciones: cookies entre dominios no verificadas desde navegador real, pruebas
  Android inexistentes.

Etiqueta:

```powershell
git tag -a beta-v1 -m "Beta funcional del backend"
git push origin beta-v1
```

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Render sin variables de Gemini | Health seguirá en `SIMULATED`; se avisa y no se declara cumplido |
| Migración fallida en Supabase | Detener el despliegue y conservar la versión actual |
| Cuota gratuita agotada en la prueba | Registrar el fallo como evidencia; el respaldo identificado mantiene la demo |
| Cookies bloqueadas entre dominios | Documentado; no se afirma validado desde navegador |
| Script de recorrido con datos reales | Cuenta ficticia con correo de ejemplo; se elimina al final |

## Trazabilidad

| RF | Paso | Evidencia |
| --- | --- | --- |
| RF-1, RF-3 | Verificación local | Salida de comandos |
| RF-2 | Auditoría | Resultado de `npm audit` |
| RF-4, RF-5, RF-6 | Migraciones | Consulta a `_prisma_migrations` |
| RF-7 a RF-10 | Configuración | Health y respuestas sin claves |
| RF-11 a RF-15 | Recorrido | Tabla de pasos con códigos |
| RF-16 | Manejo de fallo | Registro del error sin datos sensibles |
| RF-17 | Evidencia | Documento en `docs/evidencias/` |
| RF-18 | Reversión | Sección de rollback |
| RF-19 | Documentación | README y registro actualizados |
| RF-20 | Etiqueta | `beta-v1` en el repositorio |
