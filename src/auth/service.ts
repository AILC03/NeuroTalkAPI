import bcrypt from "bcrypt";
import type { PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { ACCESS_SECONDS, hashToken, newRefreshToken, REFRESH_MS, signAccess, verifyAccess } from "./security.js";

const publicUser = { id: true, displayName: true, email: true, timeZone: true, emailVerifiedAt: true } as const;
function invalidCredentials() { return new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos."); }
function unauthenticated() { return new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente."); }

export class AuthService {
  constructor(private readonly db: PrismaClient, private readonly secret: string) {}

  async register(input: { displayName: string; email: string; password: string }) {
    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      return await this.db.user.create({
        data: { displayName: input.displayName, email: input.email, passwordHash }, select: publicUser,
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Ese correo ya está registrado.");
      }
      throw error;
    }
  }

  async login(email: string, password: string) {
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
    return user;
  }

  async updateProfile(userId: string, data: { displayName?: string; timeZone?: string }) {
    return this.db.user.update({ where: { id: userId }, data, select: publicUser });
  }

  async deleteAccount(userId: string, password: string) {
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (!user || !await bcrypt.compare(password, user.passwordHash)) throw invalidCredentials();
    await this.db.user.delete({ where: { id: userId } });
  }
}

export type AuthApi = Pick<AuthService, "register" | "login" | "refresh" | "authenticate" | "logout" | "me" | "updateProfile" | "deleteAccount">;
