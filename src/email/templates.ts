export interface EmailTemplate {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function greeting(displayName?: string) {
  return displayName ? `Hola, ${displayName}:` : "Hola:";
}

/** Correo de verificación de la dirección de la cuenta. */
export function verificationEmail(input: { displayName?: string; link: string; expiresInHours: number }): EmailTemplate {
  const hours = input.expiresInHours === 1 ? "1 hora" : `${input.expiresInHours} horas`;
  const text = [
    greeting(input.displayName),
    "Confirma que esta dirección pertenece a tu cuenta de NeuroTalk abriendo este enlace:",
    input.link,
    `El enlace caduca en ${hours} y solo puede usarse una vez.`,
    "Si no solicitaste la verificación, ignora este mensaje.",
  ].join("\n\n");
  const html = `<p>${escapeHtml(greeting(input.displayName))}</p>
<p>Confirma que esta dirección pertenece a tu cuenta de NeuroTalk abriendo este enlace:</p>
<p><a href="${escapeHtml(input.link)}">Verificar mi correo</a></p>
<p>El enlace caduca en ${escapeHtml(hours)} y solo puede usarse una vez.</p>
<p>Si no solicitaste la verificación, ignora este mensaje.</p>`;
  return { subject: "Verifica tu correo en NeuroTalk", text, html };
}

/** Correo de recuperación de contraseña. */
export function passwordResetEmail(input: { displayName?: string; link: string; expiresInMinutes: number }): EmailTemplate {
  const minutes = input.expiresInMinutes === 1 ? "1 minuto" : `${input.expiresInMinutes} minutos`;
  const text = [
    greeting(input.displayName),
    "Recibimos una solicitud para restablecer la contraseña de tu cuenta de NeuroTalk.",
    "Abre este enlace para elegir una nueva contraseña:",
    input.link,
    `El enlace caduca en ${minutes} y solo puede usarse una vez.`,
    "Si no solicitaste el cambio, ignora este mensaje: tu contraseña actual sigue siendo válida.",
  ].join("\n\n");
  const html = `<p>${escapeHtml(greeting(input.displayName))}</p>
<p>Recibimos una solicitud para restablecer la contraseña de tu cuenta de NeuroTalk.</p>
<p><a href="${escapeHtml(input.link)}">Elegir nueva contraseña</a></p>
<p>El enlace caduca en ${escapeHtml(minutes)} y solo puede usarse una vez.</p>
<p>Si no solicitaste el cambio, ignora este mensaje: tu contraseña actual sigue siendo válida.</p>`;
  return { subject: "Restablece tu contraseña de NeuroTalk", text, html };
}
