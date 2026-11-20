# scenarios — biblioteca versionada

## Responsabilidad y archivos

- `catalog.ts`: nueve escenarios aprobados, tres categorías, iniciador, objetivo, contexto opcional, seis preguntas base y reglas. Entrevista incluye puesto y experiencia.
- `configuration.ts`: esquemas Zod para configuración y snapshot, campos personalizados permitidos y comparación canónica para idempotencia.
- `seed.ts`: carga por clave/versión; no borra prácticas ni sobrescribe versiones publicadas. Detectar una modificación del mismo número de versión produce error; publicar otra versión explícitamente.
- `service.ts`: consulta la última versión de cada escenario activo; devuelve solo metadatos públicos, campos opcionales e instrucción para escenarios que inicia USER.
- `routes.ts`: GET `/api/v1/scenarios` y `/:id`, ambos autenticados; filtros category y search.

## Carga

`npm run db:seed` usa DATABASE_URL y no crea cuentas de prueba. Puede repetirse sin duplicar catálogo. No reactiva escenarios desactivados ni altera versiones existentes. El catálogo inicial acotado devuelve todos los resultados y `nextCursor:null`; no hay panel administrativo ni endpoint de escritura.

No enviar guiones, reglas internas o snapshot completo al cliente. La práctica conserva una copia de la configuración efectiva, por lo que nuevas versiones no afectan sesiones abiertas.

Pruebas: `tests/practices.test.ts` verifica nueve escenarios, categorías/búsqueda, seed repetible, contexto, no exposición y conservación de versión al publicar otra. Contenido del guion es de demostración, no una evaluación de comunicación.
