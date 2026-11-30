-- Etapa 5: búsqueda de tokens de acción activos por usuario y propósito.
CREATE INDEX "AuthActionToken_userId_purpose_usedAt_idx"
  ON "AuthActionToken" ("userId", "purpose", "usedAt");
