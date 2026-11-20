# ADR-001 — Arquitectura cliente-servidor y dos repositorios

**Estado:** arquitectura/tecnologías y destinos aprobados; organización interna propuesta.

## Contexto

Proyecto individual, Android/web y una entrega inicial con chat simulado. Se necesitan credenciales privadas, reglas compartidas y PostgreSQL. El responsable eligió repositorios separados.

## Decisión

`neurotalk-app`: Expo/React Native/TypeScript, exportación web a Vercel. `neurotalk-api`: Express/Node/TypeScript, Render y Prisma/PostgreSQL en Supabase. REST entre cliente y servidor. Documentación principal en backend.

## Alternativas

- Monorepo: simplifica tipos compartidos, descartado por preferencia explícita.
- Acceso directo desde Expo a Supabase: no sustituye el backend elegido ni protege por sí solo claves del LLM/reglas del dominio.
- Aplicación web independiente: duplica trabajo; no es necesaria para el alcance aprobado.

## Consecuencias

Despliegues independientes y un solo cliente multiplataforma. Se necesita mantener contrato de API entre repositorios, resolver CORS/autenticación web y verificar límites gratuitos. Compartir código no elimina pruebas específicas Android/web. Sin iOS como criterio inicial.
