# Código fuente del backend

## Responsabilidad

Aplicación REST de NeuroTalk. Express recibe y valida solicitudes; los servicios aplican reglas del dominio y Prisma persiste en PostgreSQL. No hay acceso del frontend directamente a tablas ni llamadas a OpenAI en esta entrega.

## Entrada y composición

- `server.ts`: carga `.env`, valida configuración, compone Prisma/servicios, abre puerto y atiende señales de cierre. No imprime secretos.
- `app.ts`: construye Express sin abrir puerto (permite pruebas HTTP), instala middleware, health y rutas. Recibe servicios por inyección para pruebas.

## Carpetas

| Carpeta | Responsabilidad |
| --- | --- |
| [config](config/README.md) | Variables y validación de arranque |
| [http](http/README.md) | Errores seguros y validaciones compartidas |
| [db](db/README.md) | Prisma Client y adaptador PostgreSQL |
| [auth](auth/README.md) | Autenticación, sesiones revocables y perfil |
| [scenarios](scenarios/README.md) | Catálogo versionado, consultas y seed |
| [conversation](conversation/README.md) | Contrato de proveedor, adaptador de Gemini y simulador gratuito |
| [practices](practices/README.md) | Sesiones, mensajes, operaciones, tiempos y resultados |
| [feedback](feedback/README.md) | Retroalimentación estructurada con evidencia verificada |
| [statistics](statistics/README.md) | Historial avanzado y métricas descriptivas |
| [generated](generated/README.md) | Explicación del código administrado por Prisma |

## Convenciones

Cada carpeta de código propio mantiene su README con responsabilidad, archivos, seguridad, pruebas y límites. Al agregar un módulo, documentarlo aquí y en `docs/api.md`, añadir pruebas y actualizar `docs/registro-desarrollo.md`. No editar a mano los archivos generados por Prisma ni guardar contraseñas en código, ejemplos o logs.

Pruebas: `npm run typecheck`, `npm test`, `npm run build`. La suite de integración exige TEST_DATABASE_URL independiente, con sufijo `_test` sin distinguir mayúsculas. Ver `../docs/desarrollo-local.md` para configuración.
