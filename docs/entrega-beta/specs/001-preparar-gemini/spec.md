# Spec 001 — Preparar Gemini sin costo

Etapa 1 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Esta spec describe el **qué** y el **por qué**; el cómo técnico
se detalla en el plan.

## Contexto y objetivo

El Avance 2 funciona íntegramente con un proveedor simulado: las respuestas siguen
guiones deterministas y no hay retroalimentación real. Para la Beta demostrable al
profesor se requiere conversación generada por un modelo de lenguaje, sin costo y
sin depender de una cuenta de pago.

El objetivo de esta etapa es **dejar el backend preparado para usar Gemini** con el
nivel gratuito: configuración explícita, modelo identificado y trazable, y modo real
inhabilitable cuando falte configuración. En esta etapa **todavía no se genera
conversación real** con usuarios; eso corresponde a la etapa 2.

## Usuarios / actores

- **Responsable del proyecto:** crea el proyecto en Google AI Studio y configura el
  entorno del servidor.
- **Servicio backend:** valida la configuración al arrancar y decide si el modo real
  está disponible.
- **Profesor (indirecto):** demostración limitada, con datos ficticios.

## Historias de usuario

- H1: Como responsable quiero que el servidor me diga si el modo con IA real está
  bien configurado para no descubrir el problema durante la demostración.
- H2: Como responsable quiero identificar qué modelo respondió cada práctica para
  poder explicar y auditar el comportamiento.
- H3: Como responsable quiero que la clave del proveedor permanezca solo en el
  backend para no exponerla en el cliente ni en el repositorio.

## Requisitos funcionales (criterios de aceptación en EARS)

### Configuración del proveedor

- **RF-1:** EL SISTEMA admitirá un proveedor `SIMULATED` y un proveedor de IA real
  identificado como `GEMINI`, conservando `SIMULATED` como valor predeterminado.
- **RF-2:** CUANDO la configuración indique el modo real, EL SISTEMA exigirá la clave
  del proveedor, el identificador de modelo y un timeout válido en el entorno del
  servidor.
- **RF-3:** SI el modo real está solicitado y falta o es inválida alguna de sus
  variables, ENTONCES EL SISTEMA rechazará el arranque con un mensaje que nombre las
  variables faltantes, sin imprimir sus valores.
- **RF-4:** SI el modo real no está solicitado, ENTONCES EL SISTEMA iniciará con el
  proveedor simulado y sin requerir clave externa.
- **RF-5:** EL SISTEMA rechazará valores de proveedor distintos de los admitidos, sin
  aceptar selección arbitraria desde el cliente.

### Trazabilidad del modelo

- **RF-6:** CUANDO se cree una práctica en modo real, EL SISTEMA registrará el
  proveedor utilizado y el identificador de modelo configurado.
- **RF-7:** EL SISTEMA conservará las prácticas existentes con proveedor `SIMULATED`
  después de aplicar la migración, sin reescribir su historial.
- **RF-8:** CUANDO se consulte una práctica, EL SISTEMA devolverá el proveedor con el
  que fue creada y nunca un cambio silencioso de modo.

### Protección de la clave

- **RF-9:** EL SISTEMA no incluirá la clave del proveedor en respuestas HTTP, logs,
  mensajes de error ni datos persistidos.
- **RF-10:** SI ocurre un error al contactar al proveedor, ENTONCES EL SISTEMA
  devolverá un código de error propio sin exponer mensajes internos del proveedor.
- **RF-11:** EL SISTEMA verificará la cuota disponible del nivel gratuito antes de
  habilitar la demostración y dejará constancia del resultado de esa verificación en
  la documentación de entrega.
- **RF-12:** SI el timeout configurado del proveedor es mayor o igual al
  arrendamiento de la operación persistida, ENTONCES EL SISTEMA rechazará el arranque,
  para no descartar respuestas válidas por vencimiento del arrendamiento.

## Requisitos no funcionales

- **Costo:** únicamente nivel gratuito; sin facturación habilitada ni proveedor de
  pago como respaldo automático.
- **Seguridad:** la clave existe solo en el entorno del servidor; nunca en Git, en
  documentación ni en variables públicas del cliente.
- **Trazabilidad:** modelo y versión quedan documentados antes de integrar, sin
  fijarlos por suposición.
- **Compatibilidad:** el modo simulado sigue funcionando sin red ni clave, incluido
  el entorno de pruebas.
- **Idioma:** código e identificadores en inglés; documentación y mensajes al
  usuario en español.
- **Migraciones:** cambios de esquema versionados y aplicables sin pérdida de datos
  existentes.

## Casos límite

- Clave presente pero modelo ausente.
- Modelo inexistente o retirado por el proveedor.
- Timeout mayor o igual al arrendamiento de la operación persistida.
- Modo real solicitado en desarrollo sin red disponible.
- Práctica creada en modo simulado antes de la migración.
- Cuota del nivel gratuito agotada al momento de la verificación.
- Variable de entorno con espacios o valor vacío.

## Fuera de alcance

- Generar respuestas reales para usuarios (etapa 2).
- Retroalimentación con el modelo (etapa 3).
- Cambios en el cliente, Vercel o cualquier interfaz.
- Comparación de calidad entre modelos más allá de la verificación de disponibilidad.
- Facturación, presupuestos de pago o proveedores alternativos.

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- El esquema migrado conserva las prácticas existentes y admite el proveedor real.
- Un arranque con configuración incompleta falla con mensaje claro y sin filtrar
  valores; un arranque simulado funciona sin clave.
- La cuota gratuita y el modelo elegido quedan registrados con fecha en la
  documentación de entrega.
- Un timeout igual o mayor al arrendamiento impide el arranque con mensaje claro.

## Decisiones acordadas

| Tema | Decisión |
| --- | --- |
| Proveedor | Google Gemini, nivel gratuito, sin facturación habilitada |
| Modelo | `gemini-3.5-flash-lite` (15 RPM, 250 000 TPM, 500 RPD) |
| Timeout del proveedor | 120 000 ms (2 minutos) |
| Arrendamiento de la operación | 150 000 ms, superior al timeout para no descartar respuestas válidas |
| Cambio de modelo | Actualizar la variable de entorno y registrar el cambio; no exige spec nueva |
| Cuota verificada | Se consulta en AI Studio para el proyecto y se anota con fecha |

## Dudas abiertas

- Ninguna pendiente de decisión del responsable. El valor exacto de cuotas
  gratuitas (RPM, TPM y RPD) se obtiene del panel de AI Studio durante la etapa.

