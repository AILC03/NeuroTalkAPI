# generated — código derivado de Prisma

`prisma/` y sus subcarpetas (`models`, `internal`, etc.) se generan desde `prisma/schema.prisma` mediante `npm run db:generate`. No son código propio ni se documentan/editan archivo por archivo; regenerarlos puede reemplazar su contenido.

Este README sí se versiona; el árbol `prisma/` se excluye de Git. No cambiar tipos del cliente aquí para corregir un error: modificar el esquema, preparar migración cuando corresponda y regenerar. Las responsabilidades del modelo están en `docs/modelo-de-datos.md` y `src/db/README.md`.

El cliente usa versión 7.10.1, igual que CLI/adaptador. Se requiere generarlo después de instalar dependencias en un clon nuevo antes de compilar.
