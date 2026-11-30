import bcrypt from "bcrypt";
import type { PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { ACCESS_SECONDS, hashToken, newRefreshToken, passwordSchema, REFRESH_MS, signAccess, verifyAccess } from "./security.js";
import { consumeActionToken, issueActionToken } from "./actionTokens.js";
import { assertAcceptances, listConsents, recordConsents, revokeConsent, type Acceptances, type ConsentType } from "./consents.js";
import { RESET_TOKEN_TTL_MS, VERIFICATION_TOKEN_TTL_MS } from "../config/limits.js";
import { passwordResetEmail, verificationEmail } from "../email/templates.js";
import type { EmailSender } from "../email/brevo.js";
import { purgeExpired } from "./cleanup.js";

const publicUser = { id: true, displayName: true, email: true, timeZone: true, emailVerifiedAt: true } as const;
function invalidCredentials() { return new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos."); }
function unauthenticated() { return new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente."); }
function invalidToken() { return new AppError(400, "INVALID_TOKEN", "El enlace no es válido o caducó. Solicita uno nuevo."); }
function emailNotConfigured() { return new AppError(503, "EMAIL_NOT_CONFIGURED", "El envío de correo no está configurado en este servidor."); }
function emailUnavailable() { return new AppError(503, "EMAIL_UNAVAILABLE", "No se pudo enviar el correo. Intenta más tarde."); }

/** Dependencias opcionales de correo; sin ellas los endpoints responden 503. */
export interface AuthEmailOptions {
  sender: EmailSender;
  appUrl: string;
}

export class AuthService {
  constructor(private readonly db: PrismaClient, private readonly secret: string, private readonly email?: AuthEmailOptions,
    private readonly purgeFn?: () => Promise<unknown>) {}

  /**
   * Purga oportunista: se ejecuta sin bloquear la respuesta y un fallo no altera la
   * operación del usuario.
   */
  private purgeNow() {
    const run = this.purgeFn ?? (() => purgeExpired(this.db));
    void run().catch(() => undefined);
  }

  async register(input: { displayName: string; email: string; password: string; acceptances: Acceptances }) {
    this.purgeNow();
    assertAcceptances(input.acceptances);
    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      return await this.db.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { displayName: input.displayName, email: input.email, passwordHash }, select: publicUser,
        });
        await recordConsents(tx, created.id);
        return created;
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Ese correo ya está registrado.");
      }
      throw error;
    }
  }

  async login(email: string, password: string) {
    this.purgeNow();
    const user = await this.db.user.findUnique({ where: { email } });
    // Un hash válido ficticio evita omitir todo el costo bcrypt si no existe el correo.
    const valid = await bcrypt.compare(password, user?.passwordHash ?? "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW");
    if (!user || !valid) throw invalidCredentials();
    const refreshToken = newRefreshToken();
    const session = await this.db.authSession.create({ data: {
      userId: user.id, refreshTokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + REFRESH_MS),
    } });
    return { user: await this.me(user.id), ...this.tokens(user.id, session.id, refreshToken) };
  }

  private tokens(userId: string, sessionId: string, refreshToken: string) {
    return { accessToken: signAccess(userId, sessionId, this.secret), expiresIn: ACCESS_SECONDS, refreshToken };
  }

  async refresh(token: string) {
    this.purgeNow();
    const now = new Date();
    const tokenHash = hashToken(token);
    const refreshToken = newRefreshToken();
    // Compare-and-swap: solo una renovación concurrente puede consumir el hash anterior.
    const session = await this.db.$transaction(async (tx) => {
      const existing = await tx.authSession.findUnique({ where: { refreshTokenHash: tokenHash } });
      if (!existing || existing.revokedAt || existing.expiresAt <= now) throw unauthenticated();
      const updated = await tx.authSession.updateMany({
        where: { id: existing.id, refreshTokenHash: tokenHash, revokedAt: null, expiresAt: { gt: now } },
        data: { refreshTokenHash: hashToken(refreshToken) },
      });
      if (updated.count !== 1) throw unauthenticated();
      return existing;
    });
    return this.tokens(session.userId, session.id, refreshToken);
  }

  async authenticate(accessToken: string) {
    const identity = verifyAccess(accessToken, this.secret);
    const session = await this.db.authSession.findFirst({ where: {
      id: identity.sessionId, userId: identity.userId, revokedAt: null, expiresAt: { gt: new Date() },
    } });
    if (!session) throw unauthenticated();
    return identity;
  }

  async logout(sessionId: string, userId: string) {
    await this.db.authSession.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async me(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: publicUser });
    if (!user) throw unauthenticated();
    return { ...user, consents: await listConsents(this.db, userId) };
  }

  async revokeConsent(userId: string, type: ConsentType) {
    await revokeConsent(this.db, userId, type);
  }

  async updateProfile(userId: string, data: { displayName?: string; timeZone?: string }) {
    return this.db.user.update({ where: { id: userId }, data, select: publicUser });
  }

  async deleteAccount(userId: string, password: string) {
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (!user || !await bcrypt.compare(password, user.passwordHash)) throw invalidCredentials();
    await this.db.user.delete({ where: { id: userId } });
  }

  async requestVerification(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (!user) throw unauthenticated();
    // Una cuenta ya verificada no necesita otro correo.
    if (user.emailVerifiedAt) return { alreadyVerified: true };
    if (!this.email) throw emailNotConfigured();
    const token = await issueActionToken(this.db, userId, "VERIFY_EMAIL", VERIFICATION_TOKEN_TTL_MS);
    const link = `${this.email.appUrl}/?verify=${encodeURIComponent(token)}`;
    try {
      await this.email.sender.send({ to: user.email,
        ...verificationEmail({ displayName: user.displayName, link, expiresInHours: 24 }) });
    } catch {
      // El token emitido no debe quedar válido si el correo no salió.
      await this.db.authActionToken.updateMany({ where: { userId, purpose: "VERIFY_EMAIL", usedAt: null }, data: { usedAt: new Date() } });
      throw emailUnavailable();
    }
    return { alreadyVerified: false };
  }

  async confirmVerification(token: string) {
    const userId = await consumeActionToken(this.db, "VERIFY_EMAIL", token);
    if (!userId) throw invalidToken();
    await this.db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  }

  /**
   * Siempre responde igual: si la cuenta no existe no se envía nada y el cliente
   * no puede deducir si el correo está registrado.
   */
  async requestPasswordReset(email: string) {
    if (!this.email) throw emailNotConfigured();
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user) return;
    const token = await issueActionToken(this.db, user.id, "RESET_PASSWORD", RESET_TOKEN_TTL_MS);
    const link = `${this.email.appUrl}/?reset=${encodeURIComponent(token)}`;
    try {
      await this.email.sender.send({ to: user.email,
        ...passwordResetEmail({ displayName: user.displayName, link, expiresInMinutes: 30 }) });
    } catch {
      // Se invalida el token y se mantiene la respuesta uniforme; el fallo no se propaga.
      await this.db.authActionToken.updateMany({ where: { userId: user.id, purpose: "RESET_PASSWORD", usedAt: null }, data: { usedAt: new Date() } });
    }
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) throw new AppError(400, "INVALID_PASSWORD", "La contraseña no cumple los requisitos.");
    const userId = await consumeActionToken(this.db, "RESET_PASSWORD", token);
    if (!userId) throw invalidToken();
    const passwordHash = await bcrypt.hash(parsed.data, 12);
    const now = new Date();
    await this.db.$transaction([
      this.db.user.update({ where: { id: userId }, data: { passwordHash } }),
      // Cambiar la contraseña cierra todas las sesiones existentes.
      this.db.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    ]);
  }
}

export type AuthApi = Pick<AuthService, "register" | "login" | "refresh" | "authenticate" | "logout" | "me" | "updateProfile" | "deleteAccount"
  | "requestVerification" | "confirmVerification" | "requestPasswordReset" | "confirmPasswordReset" | "revokeConsent">;
