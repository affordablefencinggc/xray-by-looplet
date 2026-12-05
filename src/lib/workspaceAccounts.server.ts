import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Sql } from "./db.ts";

export type WorkspaceRole = "owner" | "admin" | "engineer" | "estimator" | "viewer" | "guest";
export type InvitedRole = Exclude<WorkspaceRole, "owner">;

export interface RestrictedRateItem {
  code: string;
  description: string;
  quantity: number;
  unit: string;
  unitRateCents: number;
  supplierCostCents: number;
  marginPct: number;
}

export interface TransmittalRecipient {
  name: string;
  email: string;
  organization: string;
  accessLevel: "read-only" | "comment" | "guest-package";
}

export interface SessionContext {
  tokenHash: string;
  userId: string;
  orgId: string;
  orgName: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  team: string;
  requireMfa: boolean;
  ssoProvider: string | null;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  mfaReenrollRequired: boolean;
}

export class WorkspaceAuthError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "WorkspaceAuthError";
    this.status = status;
    this.code = code;
  }
}

export const SESSION_COOKIE_NAME = "xray_ws_session";

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function makeId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function hashPassword(password: string, salt = randomBytes(16).toString("hex")): { salt: string; hash: string } {
  if (typeof password !== "string" || password.length < 8) {
    throw new WorkspaceAuthError(400, "weak_password", "Password must be at least 8 characters.");
  }
  const derived = scryptSync(password, salt, 32).toString("hex");
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(scryptSync(password, salt, 32).toString("hex"), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** RFC 6238 TOTP (6 digits, 30s period, HMAC-SHA1) using Node crypto only. */
export function generateTotpCode(secretHex: string, nowMs = Date.now()): string {
  const counter = Math.floor(nowMs / 1000 / 30);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac("sha1", Buffer.from(secretHex, "hex")).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(secretHex: string, code: string, nowMs = Date.now()): boolean {
  const clean = String(code ?? "").trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (const step of [-1, 0, 1]) {
    const candidate = generateTotpCode(secretHex, nowMs + step * 30_000);
    if (timingSafeEqual(Buffer.from(clean, "utf8"), Buffer.from(candidate, "utf8"))) {
      return true;
    }
  }
  return false;
}

const CAN_EDIT_PROJECT = new Set<WorkspaceRole>(["owner", "admin", "engineer", "estimator"]);
const CAN_APPROVE_ENGINEERING = new Set<WorkspaceRole>(["owner", "admin", "engineer"]);
const CAN_VIEW_RESTRICTED_RATES = new Set<WorkspaceRole>(["owner", "admin", "estimator"]);
const CAN_MANAGE_ORG = new Set<WorkspaceRole>(["owner", "admin"]);

function sanitizeEmail(email: string): string {
  const clean = String(email ?? "").trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new WorkspaceAuthError(400, "invalid_email", "A valid email address is required.");
  }
  return clean;
}

function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function redactRatesForRole(role: WorkspaceRole, rates: RestrictedRateItem[]) {
  if (CAN_VIEW_RESTRICTED_RATES.has(role)) {
    return {
      ratesVisible: true,
      rates,
    };
  }
  return {
    ratesVisible: false,
    rates: rates.map((r) => ({
      code: r.code,
      description: r.description,
      quantity: r.quantity,
      unit: r.unit,
      unitRateCents: null,
      supplierCostCents: null,
      marginPct: null,
      restrictedNotice: "Restricted commercial rate hidden for role",
    })),
  };
}

export function createWorkspaceAccountsService(sql: Pick<Sql, "query">) {
  async function logActivity(entry: {
    actorUserId: string;
    actorOrgId: string;
    targetOrgId: string;
    resourceType: string;
    resourceId: string;
    action: string;
    outcome: "allow" | "deny";
    detail: string;
  }) {
    await sql.query(
      `insert into public.ws_activity_logs
        (id, actor_user_id, actor_org_id, target_org_id, resource_type, resource_id, action, outcome, detail)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        makeId("act"),
        entry.actorUserId,
        entry.actorOrgId,
        entry.targetOrgId,
        entry.resourceType,
        entry.resourceId,
        entry.action,
        entry.outcome,
        entry.detail,
      ],
    );
  }

  async function requireSession(rawToken: string | null | undefined, opts?: { allowPendingMfa?: boolean }): Promise<SessionContext> {
    if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 16) {
      throw new WorkspaceAuthError(401, "unauthenticated", "Authentication required.");
    }
    const tokenHash = sha256(rawToken.trim());
    const rows = await sql.query<{
      token_hash: string;
      user_id: string;
      org_id: string;
      org_name: string;
      email: string;
      display_name: string;
      role: WorkspaceRole;
      team: string;
      require_mfa: boolean;
      sso_provider: string | null;
      mfa_enabled: boolean;
      mfa_verified: boolean;
      mfa_reenroll_required: boolean;
      expires_at: string | Date;
      revoked_at: string | Date | null;
      offboarded_at: string | Date | null;
    }>(
      `select s.token_hash, s.user_id, s.org_id, o.name as org_name, u.email, u.display_name, u.role, u.team,
              o.require_mfa, o.sso_provider, u.mfa_enabled, s.mfa_verified, u.mfa_reenroll_required,
              s.expires_at, s.revoked_at, u.offboarded_at
         from public.ws_sessions s
         join public.ws_users u on u.id = s.user_id
         join public.ws_orgs o on o.id = s.org_id
        where s.token_hash = $1`,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) {
      throw new WorkspaceAuthError(401, "invalid_session", "Session is invalid or signed out.");
    }
    if (row.revoked_at !== null) {
      throw new WorkspaceAuthError(401, "session_revoked", "Session has been revoked.");
    }
    if (row.offboarded_at !== null) {
      throw new WorkspaceAuthError(403, "user_offboarded", "Account has been offboarded.");
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      throw new WorkspaceAuthError(401, "session_expired", "Session expired.");
    }
    if (!opts?.allowPendingMfa && row.require_mfa && (!row.mfa_verified || row.mfa_reenroll_required)) {
      throw new WorkspaceAuthError(403, "mfa_required", "Organization identity policy requires active MFA verification.");
    }
    return {
      tokenHash: row.token_hash,
      userId: row.user_id,
      orgId: row.org_id,
      orgName: row.org_name,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      team: row.team,
      requireMfa: Boolean(row.require_mfa),
      ssoProvider: row.sso_provider,
      mfaEnabled: Boolean(row.mfa_enabled),
      mfaVerified: Boolean(row.mfa_verified),
      mfaReenrollRequired: Boolean(row.mfa_reenroll_required),
    };
  }

  async function issueSession(userId: string, orgId: string, mfaVerified: boolean, ttlMs = 8 * 3600_000) {
    const token = randomBytes(32).toString("hex");
    const tokenHash = sha256(token);
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    await sql.query(
      `insert into public.ws_sessions (token_hash, user_id, org_id, mfa_verified, expires_at)
       values ($1, $2, $3, $4, $5)`,
      [tokenHash, userId, orgId, mfaVerified, expiresAt],
    );
    return { token, tokenHash, expiresAt };
  }

  return {
    /** A-01 / A-02 / A-08: Create an isolated organization workspace with an owner account. */
    async createOrganization(input: {
      orgName: string;
      ownerEmail: string;
      ownerName: string;
      password: string;
      requireMfa?: boolean;
      ssoProvider?: string | null;
    }) {
      const orgName = String(input.orgName ?? "").trim();
      const ownerName = String(input.ownerName ?? "").trim();
      if (!orgName || !ownerName) {
        throw new WorkspaceAuthError(400, "invalid_input", "Organization name and owner name are required.");
      }
      const email = sanitizeEmail(input.ownerEmail);
      const existing = await sql.query<{ id: string }>("select id from public.ws_users where email = $1", [email]);
      if (existing.length > 0) {
        throw new WorkspaceAuthError(409, "email_exists", "An account with this email already exists.");
      }
      const orgId = makeId("org");
      const userId = makeId("usr");
      const { salt, hash } = hashPassword(input.password);
      const requireMfa = Boolean(input.requireMfa);
      const mfaSecret = requireMfa ? randomBytes(20).toString("hex") : null;
      const rawRecoveryCodes = requireMfa
        ? Array.from({ length: 4 }, () => `REC-${randomBytes(4).toString("hex").toUpperCase()}`)
        : [];
      const hashedRecoveryCodes = rawRecoveryCodes.map((c) => ({ hash: sha256(c), used: false }));

      await sql.query(
        `insert into public.ws_orgs (id, name, require_mfa, sso_provider) values ($1, $2, $3, $4)`,
        [orgId, orgName, requireMfa, input.ssoProvider ?? null],
      );
      await sql.query(
        `insert into public.ws_users
          (id, org_id, email, display_name, password_salt, password_hash, role, team, mfa_secret, mfa_enabled, mfa_reenroll_required, recovery_codes_json)
         values ($1,$2,$3,$4,$5,$6,'owner','Leadership',$7,$8,false,$9)`,
        [userId, orgId, email, ownerName, salt, hash, mfaSecret, requireMfa, JSON.stringify(hashedRecoveryCodes)],
      );
      const session = await issueSession(userId, orgId, !requireMfa || Boolean(mfaSecret));
      await logActivity({
        actorUserId: userId,
        actorOrgId: orgId,
        targetOrgId: orgId,
        resourceType: "organization",
        resourceId: orgId,
        action: "create_org",
        outcome: "allow",
        detail: `Created workspace ${orgName} (requireMfa=${requireMfa})`,
      });
      return {
        org: { id: orgId, name: orgName, requireMfa, ssoProvider: input.ssoProvider ?? null },
        user: { id: userId, orgId, email, displayName: ownerName, role: "owner" as WorkspaceRole, team: "Leadership" },
        sessionToken: session.token,
        mfaSecret,
        recoveryCodes: rawRecoveryCodes,
      };
    },

    /** A-02 / A-08: Individual sign-in with scrypt password check and enforced TOTP MFA when required. */
    async signIn(input: { email: string; password: string; totpCode?: string; nowMs?: number }) {
      const email = sanitizeEmail(input.email);
      const rows = await sql.query<{
        id: string;
        org_id: string;
        org_name: string;
        display_name: string;
        password_salt: string;
        password_hash: string;
        role: WorkspaceRole;
        team: string;
        mfa_secret: string | null;
        mfa_enabled: boolean;
        mfa_reenroll_required: boolean;
        offboarded_at: string | Date | null;
        require_mfa: boolean;
        sso_provider: string | null;
      }>(
        `select u.id, u.org_id, o.name as org_name, u.display_name, u.password_salt, u.password_hash,
                u.role, u.team, u.mfa_secret, u.mfa_enabled, u.mfa_reenroll_required, u.offboarded_at,
                o.require_mfa, o.sso_provider
           from public.ws_users u
           join public.ws_orgs o on o.id = u.org_id
          where u.email = $1`,
        [email],
      );
      const user = rows[0];
      if (!user || !verifyPassword(input.password, user.password_salt, user.password_hash)) {
        throw new WorkspaceAuthError(401, "invalid_credentials", "Invalid email or password.");
      }
      if (user.offboarded_at !== null) {
        await logActivity({
          actorUserId: user.id,
          actorOrgId: user.org_id,
          targetOrgId: user.org_id,
          resourceType: "session",
          resourceId: user.id,
          action: "sign_in",
          outcome: "deny",
          detail: "Blocked offboarded staff sign-in",
        });
        throw new WorkspaceAuthError(403, "user_offboarded", "This account has been offboarded and can no longer access the organization.");
      }

      const needsMfa = Boolean(user.require_mfa || user.mfa_enabled);
      if (user.mfa_reenroll_required && user.require_mfa) {
        throw new WorkspaceAuthError(403, "mfa_reenroll_required", "Account recovery completed; organization MFA policy requires re-enrollment before access.");
      }
      let mfaVerified = !needsMfa;
      if (needsMfa) {
        if (!user.mfa_secret || !verifyTotpCode(user.mfa_secret, input.totpCode ?? "", input.nowMs)) {
          await logActivity({
            actorUserId: user.id,
            actorOrgId: user.org_id,
            targetOrgId: user.org_id,
            resourceType: "session",
            resourceId: user.id,
            action: "sign_in_mfa",
            outcome: "deny",
            detail: "Invalid or missing MFA TOTP code",
          });
          throw new WorkspaceAuthError(403, "mfa_code_invalid", "Valid 6-digit MFA code required by organization identity policy.");
        }
        mfaVerified = true;
      }

      const session = await issueSession(user.id, user.org_id, mfaVerified);
      await logActivity({
        actorUserId: user.id,
        actorOrgId: user.org_id,
        targetOrgId: user.org_id,
        resourceType: "session",
        resourceId: session.tokenHash.slice(0, 12),
        action: "sign_in",
        outcome: "allow",
        detail: `Signed in ${email} (role=${user.role}, mfaVerified=${mfaVerified})`,
      });
      return {
        sessionToken: session.token,
        expiresAt: session.expiresAt,
        user: {
          id: user.id,
          orgId: user.org_id,
          orgName: user.org_name,
          email,
          displayName: user.display_name,
          role: user.role,
          team: user.team,
          requireMfa: Boolean(user.require_mfa),
          ssoProvider: user.sso_provider,
          mfaEnabled: Boolean(user.mfa_enabled),
        },
      };
    },

    /** A-02: Sign-out revokes active session immediately. */
    async signOut(rawToken: string | null | undefined) {
      if (!rawToken) return { signedOut: true };
      const tokenHash = sha256(rawToken.trim());
      await sql.query("update public.ws_sessions set revoked_at = now() where token_hash = $1 and revoked_at is null", [tokenHash]);
      return { signedOut: true };
    },

    /** Read current authenticated identity. */
    async whoAmI(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      return {
        userId: ctx.userId,
        orgId: ctx.orgId,
        orgName: ctx.orgName,
        email: ctx.email,
        displayName: ctx.displayName,
        role: ctx.role,
        team: ctx.team,
        requireMfa: ctx.requireMfa,
        ssoProvider: ctx.ssoProvider,
        mfaEnabled: ctx.mfaEnabled,
        mfaVerified: ctx.mfaVerified,
      };
    },

    /** A-08: Account recovery consumes a single-use recovery code, resets password, revokes prior sessions, and PRESERVES enforced org MFA policy. */
    async recoverAccount(input: { email: string; recoveryCode: string; newPassword: string }) {
      const email = sanitizeEmail(input.email);
      const rows = await sql.query<{
        id: string;
        org_id: string;
        recovery_codes_json: string;
        offboarded_at: string | Date | null;
        require_mfa: boolean;
      }>(
        `select u.id, u.org_id, u.recovery_codes_json, u.offboarded_at, o.require_mfa
           from public.ws_users u
           join public.ws_orgs o on o.id = u.org_id
          where u.email = $1`,
        [email],
      );
      const user = rows[0];
      if (!user) throw new WorkspaceAuthError(404, "not_found", "Account not found.");
      if (user.offboarded_at !== null) {
        throw new WorkspaceAuthError(403, "user_offboarded", "Offboarded accounts cannot be recovered into active organization access.");
      }
      const codes = JSON.parse(user.recovery_codes_json || "[]") as Array<{ hash: string; used: boolean }>;
      const codeHash = sha256(String(input.recoveryCode ?? "").trim());
      const match = codes.find((c) => !c.used && c.hash === codeHash);
      if (!match) {
        throw new WorkspaceAuthError(403, "invalid_recovery_code", "Recovery code is invalid or already used.");
      }
      match.used = true;
      const { salt, hash } = hashPassword(input.newPassword);
      const newMfaSecret = user.require_mfa ? randomBytes(20).toString("hex") : null;
      await sql.query(
        `update public.ws_users
            set password_salt = $1,
                password_hash = $2,
                recovery_codes_json = $3,
                mfa_secret = $4,
                mfa_enabled = $5,
                mfa_reenroll_required = $6
          where id = $7`,
        [salt, hash, JSON.stringify(codes), newMfaSecret, Boolean(user.require_mfa), Boolean(user.require_mfa), user.id],
      );
      await sql.query("update public.ws_sessions set revoked_at = now() where user_id = $1 and revoked_at is null", [user.id]);
      await logActivity({
        actorUserId: user.id,
        actorOrgId: user.org_id,
        targetOrgId: user.org_id,
        resourceType: "user",
        resourceId: user.id,
        action: "account_recovery",
        outcome: "allow",
        detail: `Recovered account; org requireMfa=${Boolean(user.require_mfa)} remains enforced`,
      });
      return {
        recovered: true,
        requireMfaStillEnforced: Boolean(user.require_mfa),
        mfaReenrollRequired: Boolean(user.require_mfa),
        newMfaSecret,
      };
    },

    /** A-08: Complete MFA re-enrollment after recovery by verifying a fresh TOTP code against the newly issued secret. */
    async completeMfaReenrollment(input: { email: string; password: string; totpCode: string; nowMs?: number }) {
      const email = sanitizeEmail(input.email);
      const rows = await sql.query<{
        id: string;
        org_id: string;
        password_salt: string;
        password_hash: string;
        mfa_secret: string | null;
        offboarded_at: string | Date | null;
      }>("select id, org_id, password_salt, password_hash, mfa_secret, offboarded_at from public.ws_users where email = $1", [email]);
      const user = rows[0];
      if (!user || user.offboarded_at !== null || !verifyPassword(input.password, user.password_salt, user.password_hash)) {
        throw new WorkspaceAuthError(401, "invalid_credentials", "Invalid credentials.");
      }
      if (!user.mfa_secret || !verifyTotpCode(user.mfa_secret, input.totpCode, input.nowMs)) {
        throw new WorkspaceAuthError(403, "mfa_code_invalid", "Valid TOTP code required to finish MFA re-enrollment.");
      }
      await sql.query("update public.ws_users set mfa_enabled = true, mfa_reenroll_required = false where id = $1", [user.id]);
      const session = await issueSession(user.id, user.org_id, true);
      return { reenrolled: true, sessionToken: session.token };
    },

    /** A-03: Create a role-scoped single-use staff invitation. */
    async createInvitation(rawToken: string | null | undefined, input: { email: string; invitedRole: InvitedRole; team?: string; ttlMs?: number }) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role)) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: ctx.orgId,
          resourceType: "invitation",
          resourceId: "new",
          action: "create_invitation",
          outcome: "deny",
          detail: `Role ${ctx.role} cannot invite staff`,
        });
        throw new WorkspaceAuthError(403, "forbidden", "Only organization owners or admins can invite staff.");
      }
      const allowedRoles: InvitedRole[] = ["admin", "engineer", "estimator", "viewer", "guest"];
      if (!allowedRoles.includes(input.invitedRole)) {
        throw new WorkspaceAuthError(400, "invalid_role", "Invalid invited role.");
      }
      const email = sanitizeEmail(input.email);
      const inviteToken = `inv_${randomBytes(16).toString("hex")}`;
      const tokenHash = sha256(inviteToken);
      const expiresAt = new Date(Date.now() + (input.ttlMs ?? 24 * 3600_000)).toISOString();
      const team = String(input.team ?? "General").trim() || "General";
      await sql.query(
        `insert into public.ws_invitations (token_hash, org_id, email, invited_role, team, invited_by, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [tokenHash, ctx.orgId, email, input.invitedRole, team, ctx.userId, expiresAt],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "invitation",
        resourceId: tokenHash.slice(0, 12),
        action: "create_invitation",
        outcome: "allow",
        detail: `Invited ${email} strictly as ${input.invitedRole} (${team})`,
      });
      return { inviteToken, email, invitedRole: input.invitedRole, team, expiresAt };
    },

    /** A-03: Accept invitation — grants STRICTLY the invited role (ignores any tampered role request). */
    async acceptInvitation(input: { inviteToken: string; displayName: string; password: string }) {
      const tokenHash = sha256(String(input.inviteToken ?? "").trim());
      const rows = await sql.query<{
        token_hash: string;
        org_id: string;
        email: string;
        invited_role: InvitedRole;
        team: string;
        expires_at: string | Date;
        accepted_at: string | Date | null;
        require_mfa: boolean;
      }>(
        `select i.token_hash, i.org_id, i.email, i.invited_role, i.team, i.expires_at, i.accepted_at, o.require_mfa
           from public.ws_invitations i
           join public.ws_orgs o on o.id = i.org_id
          where i.token_hash = $1`,
        [tokenHash],
      );
      const inv = rows[0];
      if (!inv) throw new WorkspaceAuthError(404, "invalid_invitation", "Invitation token not found.");
      if (inv.accepted_at !== null) throw new WorkspaceAuthError(410, "invitation_used", "Invitation has already been accepted.");
      if (new Date(inv.expires_at).getTime() <= Date.now()) throw new WorkspaceAuthError(410, "invitation_expired", "Invitation has expired.");

      const userId = makeId("usr");
      const displayName = String(input.displayName ?? "").trim() || inv.email;
      const { salt, hash } = hashPassword(input.password);
      const mfaSecret = inv.require_mfa ? randomBytes(20).toString("hex") : null;
      const rawRecoveryCodes = inv.require_mfa
        ? Array.from({ length: 4 }, () => `REC-${randomBytes(4).toString("hex").toUpperCase()}`)
        : [];
      const hashedRecoveryCodes = rawRecoveryCodes.map((c) => ({ hash: sha256(c), used: false }));

      await sql.query(
        `insert into public.ws_users
          (id, org_id, email, display_name, password_salt, password_hash, role, team, mfa_secret, mfa_enabled, mfa_reenroll_required, recovery_codes_json)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,$11)`,
        [userId, inv.org_id, inv.email, displayName, salt, hash, inv.invited_role, inv.team, mfaSecret, Boolean(inv.require_mfa), JSON.stringify(hashedRecoveryCodes)],
      );
      await sql.query("update public.ws_invitations set accepted_at = now(), accepted_user_id = $1 where token_hash = $2", [userId, tokenHash]);
      const session = await issueSession(userId, inv.org_id, true);
      await logActivity({
        actorUserId: userId,
        actorOrgId: inv.org_id,
        targetOrgId: inv.org_id,
        resourceType: "invitation",
        resourceId: tokenHash.slice(0, 12),
        action: "accept_invitation",
        outcome: "allow",
        detail: `Accepted invitation for ${inv.email} with granted role=${inv.invited_role}`,
      });
      return {
        user: { id: userId, orgId: inv.org_id, email: inv.email, displayName, role: inv.invited_role as WorkspaceRole, team: inv.team },
        sessionToken: session.token,
        mfaSecret,
        recoveryCodes: rawRecoveryCodes,
      };
    },

    /** A-09: Staff directory list and team/role reassignment preserving immutable historical authorship. */
    async listStaff(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") {
        throw new WorkspaceAuthError(403, "forbidden", "Guests cannot browse the organization staff directory.");
      }
      const rows = await sql.query<{
        id: string;
        email: string;
        display_name: string;
        role: WorkspaceRole;
        team: string;
        offboarded_at: string | Date | null;
      }>(
        `select id, email, display_name, role, team, offboarded_at
           from public.ws_users
          where org_id = $1
          order by created_at asc`,
        [ctx.orgId],
      );
      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.display_name,
        role: r.role,
        team: r.team,
        offboardedAt: r.offboarded_at ? new Date(r.offboarded_at).toISOString() : null,
      }));
    },

    async reassignStaff(rawToken: string | null | undefined, input: { userId: string; newTeam: string; newRole?: InvitedRole }) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role)) {
        throw new WorkspaceAuthError(403, "forbidden", "Only owners/admins can reassign staff.");
      }
      const targets = await sql.query<{ id: string; org_id: string; role: WorkspaceRole }>(
        "select id, org_id, role from public.ws_users where id = $1",
        [input.userId],
      );
      const target = targets[0];
      if (!target || target.org_id !== ctx.orgId) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: target?.org_id ?? "unknown",
          resourceType: "user",
          resourceId: input.userId,
          action: "reassign_staff",
          outcome: "deny",
          detail: "Blocked cross-organization staff reassignment",
        });
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Cannot modify staff outside your organization.");
      }
      const nextRole = input.newRole ?? target.role;
      await sql.query("update public.ws_users set team = $1, role = $2 where id = $3 and org_id = $4", [
        input.newTeam.trim(),
        nextRole,
        target.id,
        ctx.orgId,
      ]);
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "user",
        resourceId: target.id,
        action: "reassign_staff",
        outcome: "allow",
        detail: `Reassigned ${target.id} to team=${input.newTeam} role=${nextRole} (historical authorship untouched)`,
      });
      return { userId: target.id, team: input.newTeam.trim(), role: nextRole };
    },

    /** A-07: Explicitly revoke a user's active sessions immediately. */
    async revokeUserSessions(rawToken: string | null | undefined, targetUserId: string) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role) && ctx.userId !== targetUserId) {
        throw new WorkspaceAuthError(403, "forbidden", "Not permitted to revoke sessions for this user.");
      }
      const targets = await sql.query<{ id: string; org_id: string }>("select id, org_id from public.ws_users where id = $1", [targetUserId]);
      const target = targets[0];
      if (!target || target.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Cannot revoke sessions outside your organization.");
      }
      const revoked = await sql.query<{ token_hash: string }>(
        "update public.ws_sessions set revoked_at = now() where user_id = $1 and org_id = $2 and revoked_at is null returning token_hash",
        [target.id, ctx.orgId],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "session",
        resourceId: target.id,
        action: "revoke_sessions",
        outcome: "allow",
        detail: `Revoked ${revoked.length} active session(s)`,
      });
      return { revokedCount: revoked.length };
    },

    /** A-11: Offboard staff member — atomically marks offboarded, revokes all sessions & connector tokens, preserves historical authorship. */
    async offboardStaff(rawToken: string | null | undefined, targetUserId: string) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role)) {
        throw new WorkspaceAuthError(403, "forbidden", "Only owners/admins can offboard staff.");
      }
      if (targetUserId === ctx.userId) {
        throw new WorkspaceAuthError(400, "cannot_self_offboard", "Owners cannot offboard themselves while active.");
      }
      const targets = await sql.query<{ id: string; org_id: string; email: string }>(
        "select id, org_id, email from public.ws_users where id = $1",
        [targetUserId],
      );
      const target = targets[0];
      if (!target || target.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Cannot offboard staff outside your organization.");
      }
      await sql.query("update public.ws_users set offboarded_at = now() where id = $1 and org_id = $2", [target.id, ctx.orgId]);
      const revokedSessions = await sql.query<{ token_hash: string }>(
        "update public.ws_sessions set revoked_at = now() where user_id = $1 and revoked_at is null returning token_hash",
        [target.id],
      );
      const revokedConnectors = await sql.query<{ id: string }>(
        "update public.ws_connectors set revoked_at = now() where user_id = $1 and revoked_at is null returning id",
        [target.id],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "user",
        resourceId: target.id,
        action: "offboard_staff",
        outcome: "allow",
        detail: `Offboarded ${target.email}; revoked ${revokedSessions.length} session(s) and ${revokedConnectors.length} connector grant(s)`,
      });
      return {
        offboarded: true,
        userId: target.id,
        revokedSessions: revokedSessions.length,
        revokedConnectors: revokedConnectors.length,
      };
    },

    /** A-01 / A-04 / A-05 / B-06: Create a tenant-scoped project with optional restricted commercial rates. */
    async createProject(
      rawToken: string | null | undefined,
      input: { name: string; payload: Record<string, unknown>; restrictedRates?: RestrictedRateItem[]; deviceLabel?: string },
    ) {
      const ctx = await requireSession(rawToken);
      if (!CAN_EDIT_PROJECT.has(ctx.role)) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: ctx.orgId,
          resourceType: "project",
          resourceId: "new",
          action: "create_project",
          outcome: "deny",
          detail: `Role ${ctx.role} cannot create projects`,
        });
        throw new WorkspaceAuthError(403, "forbidden_role", `Role '${ctx.role}' is read-only and cannot create or edit projects.`);
      }
      const name = String(input.name ?? "").trim();
      if (!name) throw new WorkspaceAuthError(400, "invalid_input", "Project name is required.");
      const id = makeId("prj");
      const payloadJson = JSON.stringify(input.payload ?? {});
      const payloadSha256 = sha256(payloadJson);
      const ratesJson = JSON.stringify(input.restrictedRates ?? []);
      await sql.query(
        `insert into public.ws_projects
          (id, org_id, name, revision, payload_json, payload_sha256, restricted_rates_json, created_by, created_by_name, updated_by, updated_by_name)
         values ($1,$2,$3,1,$4,$5,$6,$7,$8,$7,$8)`,
        [id, ctx.orgId, name, payloadJson, payloadSha256, ratesJson, ctx.userId, ctx.displayName],
      );
      await sql.query(
        `insert into public.ws_project_revisions
          (id, project_id, org_id, revision, payload_json, payload_sha256, author_user_id, author_display_name, device_label)
         values ($1,$2,$3,1,$4,$5,$6,$7,$8)`,
        [makeId("rev"), id, ctx.orgId, payloadJson, payloadSha256, ctx.userId, ctx.displayName, input.deviceLabel ?? "device-a"],
      );
      return { id, orgId: ctx.orgId, name, revision: 1, payloadSha256, authorDisplayName: ctx.displayName };
    },

    /** A-04 / B-06: Save a confirmed cross-device project revision (viewer/guest refused; cross-org refused; monotonic revision enforced). */
    async saveProjectRevision(
      rawToken: string | null | undefined,
      input: { projectId: string; expectedRevision: number; payload: Record<string, unknown>; restrictedRates?: RestrictedRateItem[]; deviceLabel?: string },
    ) {
      const ctx = await requireSession(rawToken);
      if (!CAN_EDIT_PROJECT.has(ctx.role)) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: ctx.orgId,
          resourceType: "project",
          resourceId: input.projectId,
          action: "edit_project",
          outcome: "deny",
          detail: `Role ${ctx.role} attempted to edit project`,
        });
        throw new WorkspaceAuthError(403, "forbidden_role", `Role '${ctx.role}' cannot edit project records.`);
      }
      const rows = await sql.query<{ id: string; org_id: string; revision: number; restricted_rates_json: string }>(
        "select id, org_id, revision, restricted_rates_json from public.ws_projects where id = $1",
        [input.projectId],
      );
      const proj = rows[0];
      if (!proj || proj.org_id !== ctx.orgId) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: proj?.org_id ?? "unknown",
          resourceType: "project",
          resourceId: input.projectId,
          action: "edit_project",
          outcome: "deny",
          detail: "Blocked cross-organization project write",
        });
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Project belongs to another organization.");
      }
      if (proj.revision !== input.expectedRevision) {
        throw new WorkspaceAuthError(409, "revision_conflict", `Expected revision ${input.expectedRevision}, current revision is ${proj.revision}.`);
      }
      const nextRev = proj.revision + 1;
      const payloadJson = JSON.stringify(input.payload ?? {});
      const payloadSha256 = sha256(payloadJson);
      const nextRatesJson = input.restrictedRates ? JSON.stringify(input.restrictedRates) : proj.restricted_rates_json;
      await sql.query(
        `update public.ws_projects
            set revision = $1, payload_json = $2, payload_sha256 = $3, restricted_rates_json = $4,
                updated_by = $5, updated_by_name = $6, updated_at = now()
          where id = $7 and org_id = $8`,
        [nextRev, payloadJson, payloadSha256, nextRatesJson, ctx.userId, ctx.displayName, proj.id, ctx.orgId],
      );
      await sql.query(
        `insert into public.ws_project_revisions
          (id, project_id, org_id, revision, payload_json, payload_sha256, author_user_id, author_display_name, device_label)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [makeId("rev"), proj.id, ctx.orgId, nextRev, payloadJson, payloadSha256, ctx.userId, ctx.displayName, input.deviceLabel ?? "device-a"],
      );
      return { projectId: proj.id, revision: nextRev, payloadSha256, confirmedBy: ctx.displayName };
    },

    /** A-04: Engineering approval requires owner/admin/engineer (estimator & viewer explicitly refused 403). */
    async approveEngineering(rawToken: string | null | undefined, projectId: string) {
      const ctx = await requireSession(rawToken);
      if (!CAN_APPROVE_ENGINEERING.has(ctx.role)) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: ctx.orgId,
          resourceType: "project",
          resourceId: projectId,
          action: "approve_engineering",
          outcome: "deny",
          detail: `Role ${ctx.role} cannot approve engineering`,
        });
        throw new WorkspaceAuthError(403, "forbidden_approval", `Role '${ctx.role}' cannot approve engineering sign-off.`);
      }
      const rows = await sql.query<{ id: string; org_id: string }>("select id, org_id from public.ws_projects where id = $1", [projectId]);
      const proj = rows[0];
      if (!proj || proj.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Project belongs to another organization.");
      }
      const approvedAt = new Date().toISOString();
      await sql.query(
        `update public.ws_projects
            set engineering_approved_by = $1, engineering_approved_by_name = $2, engineering_approved_at = $3
          where id = $4 and org_id = $5`,
        [ctx.userId, ctx.displayName, approvedAt, proj.id, ctx.orgId],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "project",
        resourceId: proj.id,
        action: "approve_engineering",
        outcome: "allow",
        detail: `Engineering approved by ${ctx.displayName} (${ctx.role})`,
      });
      return { projectId: proj.id, approvedBy: ctx.displayName, role: ctx.role, approvedAt };
    },

    /** A-01 / A-05 / A-06 / B-06 / A-09: Read a project with strict tenant isolation, guest refusal, and field-level rate redaction. */
    async getProject(rawToken: string | null | undefined, projectId: string) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: ctx.orgId,
          resourceType: "project",
          resourceId: projectId,
          action: "read_project",
          outcome: "deny",
          detail: "External guest blocked from direct project access; only explicitly shared packages are permitted",
        });
        throw new WorkspaceAuthError(403, "guest_restricted", "Guests can access only explicitly shared packages.");
      }
      const rows = await sql.query<{
        id: string;
        org_id: string;
        name: string;
        revision: number;
        payload_json: string;
        payload_sha256: string;
        restricted_rates_json: string;
        engineering_approved_by: string | null;
        engineering_approved_by_name: string | null;
        engineering_approved_at: string | Date | null;
        created_by: string;
        created_by_name: string;
        updated_by: string;
        updated_by_name: string;
      }>("select * from public.ws_projects where id = $1", [projectId]);
      const proj = rows[0];
      if (!proj || proj.org_id !== ctx.orgId) {
        await logActivity({
          actorUserId: ctx.userId,
          actorOrgId: ctx.orgId,
          targetOrgId: proj?.org_id ?? "unknown",
          resourceType: "project",
          resourceId: projectId,
          action: "read_project",
          outcome: "deny",
          detail: "Blocked cross-organization project read",
        });
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "You cannot read another organization's project records.");
      }
      const revs = await sql.query<{
        revision: number;
        payload_sha256: string;
        author_user_id: string;
        author_display_name: string;
        device_label: string;
        created_at: string | Date;
      }>(
        `select revision, payload_sha256, author_user_id, author_display_name, device_label, created_at
           from public.ws_project_revisions
          where project_id = $1 and org_id = $2
          order by revision asc`,
        [proj.id, ctx.orgId],
      );
      const rawRates = JSON.parse(proj.restricted_rates_json || "[]") as RestrictedRateItem[];
      const redacted = redactRatesForRole(ctx.role, rawRates);
      return {
        id: proj.id,
        orgId: proj.org_id,
        name: proj.name,
        revision: proj.revision,
        payload: JSON.parse(proj.payload_json || "{}") as Record<string, unknown>,
        payloadSha256: proj.payload_sha256,
        ratesVisible: redacted.ratesVisible,
        rates: redacted.rates,
        engineeringApprovedBy: proj.engineering_approved_by_name,
        engineeringApprovedAt: proj.engineering_approved_at ? new Date(proj.engineering_approved_at).toISOString() : null,
        createdBy: proj.created_by,
        createdByName: proj.created_by_name,
        updatedBy: proj.updated_by,
        updatedByName: proj.updated_by_name,
        revisions: revs.map((r) => ({
          revision: r.revision,
          payloadSha256: r.payload_sha256,
          authorUserId: r.author_user_id,
          authorDisplayName: r.author_display_name,
          deviceLabel: r.device_label,
          createdAt: new Date(r.created_at).toISOString(),
        })),
      };
    },

    /** A-01: List only the authenticated organization's projects (guests see empty list; must use listGuestPackages). */
    async listProjects(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") return [];
      const rows = await sql.query<{
        id: string;
        org_id: string;
        name: string;
        revision: number;
        payload_sha256: string;
        created_by_name: string;
        updated_by_name: string;
        engineering_approved_by_name: string | null;
      }>(
        `select id, org_id, name, revision, payload_sha256, created_by_name, updated_by_name, engineering_approved_by_name
           from public.ws_projects
          where org_id = $1
          order by updated_at desc`,
        [ctx.orgId],
      );
      return rows.map((r) => ({
        id: r.id,
        orgId: r.org_id,
        name: r.name,
        revision: r.revision,
        payloadSha256: r.payload_sha256,
        createdByName: r.created_by_name,
        updatedByName: r.updated_by_name,
        engineeringApprovedBy: r.engineering_approved_by_name,
      }));
    },

    /** A-05: Export project BOQ/rates CSV — restricted rates stay strictly redacted in exports for viewer/guest/engineer. */
    async exportProjectCsv(rawToken: string | null | undefined, projectId: string) {
      const project = await this.getProject(rawToken, projectId);
      const header = project.ratesVisible
        ? "code,description,quantity,unit,unit_rate_cents,supplier_cost_cents,margin_pct"
        : "code,description,quantity,unit";
      const lines = [header];
      for (const r of project.rates) {
        if (project.ratesVisible) {
          lines.push(
            [r.code, r.description, r.quantity, r.unit, r.unitRateCents ?? "", r.supplierCostCents ?? "", r.marginPct ?? ""]
              .map(csvEscape)
              .join(","),
          );
        } else {
          lines.push([r.code, r.description, r.quantity, r.unit].map(csvEscape).join(","));
        }
      }
      return {
        filename: `${project.id}-rev${project.revision}.csv`,
        ratesVisible: project.ratesVisible,
        csv: lines.join("\n"),
      };
    },

    /** A-06 / V-14: Explicitly share a single bounded package with an external guest (even from another organization). */
    async sharePackageWithGuest(
      rawToken: string | null | undefined,
      input: { projectId: string; guestEmail: string; packageName: string; packageContent: string },
    ) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role)) {
        throw new WorkspaceAuthError(403, "forbidden", "Only owners/admins can grant external guest access.");
      }
      const projRows = await sql.query<{ id: string; org_id: string }>("select id, org_id from public.ws_projects where id = $1", [input.projectId]);
      const proj = projRows[0];
      if (!proj || proj.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Cannot share a project outside your organization.");
      }
      const guestRows = await sql.query<{ id: string; org_id: string; email: string }>(
        "select id, org_id, email from public.ws_users where email = $1 and offboarded_at is null",
        [sanitizeEmail(input.guestEmail)],
      );
      const guest = guestRows[0];
      if (!guest) throw new WorkspaceAuthError(404, "guest_not_found", "Guest user account not found.");
      const shareId = makeId("gsh");
      await sql.query(
        `insert into public.ws_guest_shares (id, org_id, project_id, guest_user_id, package_name, package_content, granted_by)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [shareId, ctx.orgId, proj.id, guest.id, input.packageName.trim(), input.packageContent, ctx.userId],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: guest.org_id,
        resourceType: "guest_share",
        resourceId: shareId,
        action: "share_package",
        outcome: "allow",
        detail: `Shared package '${input.packageName.trim()}' from ${ctx.orgId} with ${guest.email} (org ${guest.org_id})`,
      });
      return { shareId, projectId: proj.id, guestUserId: guest.id, guestOrgId: guest.org_id, packageName: input.packageName.trim() };
    },

    async listGuestPackages(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      const rows = await sql.query<{
        id: string;
        org_id: string;
        project_id: string;
        package_name: string;
        package_content: string;
        created_at: string | Date;
      }>(
        `select id, org_id, project_id, package_name, package_content, created_at
           from public.ws_guest_shares
          where guest_user_id = $1 and revoked_at is null
          order by created_at desc`,
        [ctx.userId],
      );
      return rows.map((r) => ({
        shareId: r.id,
        hostOrgId: r.org_id,
        projectId: r.project_id,
        packageName: r.package_name,
        packageContent: r.package_content,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    },

    async revokeGuestShare(rawToken: string | null | undefined, shareId: string) {
      const ctx = await requireSession(rawToken);
      if (!CAN_MANAGE_ORG.has(ctx.role)) throw new WorkspaceAuthError(403, "forbidden", "Only owners/admins can revoke guest shares.");
      const rows = await sql.query<{ id: string }>(
        "update public.ws_guest_shares set revoked_at = now() where id = $1 and org_id = $2 and revoked_at is null returning id",
        [shareId, ctx.orgId],
      );
      if (rows.length === 0) throw new WorkspaceAuthError(404, "not_found", "Active guest share not found.");
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "guest_share",
        resourceId: shareId,
        action: "revoke_guest_share",
        outcome: "allow",
        detail: `Revoked guest share ${shareId}`,
      });
      return { revoked: true, shareId };
    },

    /** I-11: Connector authentication — issue scoped per-user/org provider grant, verify scope enforcement, revoke token. */
    async issueConnectorGrant(
      rawToken: string | null | undefined,
      input: { provider: string; scopes: string[]; ttlMs?: number },
    ) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") throw new WorkspaceAuthError(403, "forbidden", "Guests cannot authorize connectors.");
      const scopes = [...new Set((input.scopes ?? []).map((s) => String(s).trim()).filter(Boolean))];
      if (!input.provider?.trim() || scopes.length === 0) {
        throw new WorkspaceAuthError(400, "invalid_connector", "Provider name and at least one scope are required.");
      }
      const id = makeId("con");
      const accessToken = `xcon_${randomBytes(24).toString("hex")}`;
      const tokenHash = sha256(accessToken);
      const expiresAt = new Date(Date.now() + (input.ttlMs ?? 24 * 3600_000)).toISOString();
      await sql.query(
        `insert into public.ws_connectors (id, org_id, user_id, provider, scopes_json, token_hash, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [id, ctx.orgId, ctx.userId, input.provider.trim(), JSON.stringify(scopes), tokenHash, expiresAt],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "connector",
        resourceId: id,
        action: "grant_connector",
        outcome: "allow",
        detail: `Granted ${input.provider.trim()} scopes=[${scopes.join(",")}]`,
      });
      return { connectorId: id, provider: input.provider.trim(), scopes, accessToken, expiresAt };
    },

    async executeConnectorCall(input: { accessToken: string; requiredScope: string }) {
      const tokenHash = sha256(String(input.accessToken ?? "").trim());
      const rows = await sql.query<{
        id: string;
        org_id: string;
        user_id: string;
        provider: string;
        scopes_json: string;
        expires_at: string | Date;
        revoked_at: string | Date | null;
        offboarded_at: string | Date | null;
      }>(
        `select c.id, c.org_id, c.user_id, c.provider, c.scopes_json, c.expires_at, c.revoked_at, u.offboarded_at
           from public.ws_connectors c
           join public.ws_users u on u.id = c.user_id
          where c.token_hash = $1`,
        [tokenHash],
      );
      const grant = rows[0];
      if (!grant) throw new WorkspaceAuthError(401, "invalid_connector_token", "Connector token is invalid.");
      if (grant.revoked_at !== null || grant.offboarded_at !== null) {
        throw new WorkspaceAuthError(401, "token_revoked", "Connector token has been revoked.");
      }
      if (new Date(grant.expires_at).getTime() <= Date.now()) {
        throw new WorkspaceAuthError(401, "token_expired", "Connector token has expired.");
      }
      const scopes = JSON.parse(grant.scopes_json || "[]") as string[];
      if (!scopes.includes(input.requiredScope)) {
        await logActivity({
          actorUserId: grant.user_id,
          actorOrgId: grant.org_id,
          targetOrgId: grant.org_id,
          resourceType: "connector",
          resourceId: grant.id,
          action: `connector_call:${input.requiredScope}`,
          outcome: "deny",
          detail: `Denied scope '${input.requiredScope}'; granted=[${scopes.join(",")}]`,
        });
        throw new WorkspaceAuthError(403, "insufficient_scope", `Connector lacks required scope '${input.requiredScope}'.`);
      }
      await logActivity({
        actorUserId: grant.user_id,
        actorOrgId: grant.org_id,
        targetOrgId: grant.org_id,
        resourceType: "connector",
        resourceId: grant.id,
        action: `connector_call:${input.requiredScope}`,
        outcome: "allow",
        detail: `Authorized ${grant.provider} scope '${input.requiredScope}'`,
      });
      return { authorized: true, connectorId: grant.id, provider: grant.provider, orgId: grant.org_id, scope: input.requiredScope };
    },

    async revokeConnectorGrant(rawToken: string | null | undefined, connectorId: string) {
      const ctx = await requireSession(rawToken);
      const rows = await sql.query<{ id: string }>(
        "update public.ws_connectors set revoked_at = now() where id = $1 and org_id = $2 and revoked_at is null returning id",
        [connectorId, ctx.orgId],
      );
      if (rows.length === 0) throw new WorkspaceAuthError(404, "not_found", "Active connector grant not found in your organization.");
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "connector",
        resourceId: connectorId,
        action: "revoke_connector",
        outcome: "allow",
        detail: `Revoked connector token ${connectorId}`,
      });
      return { revoked: true, connectorId };
    },

    /** V-05 / V-06 / V-07: Draft transmittal with explicit recipient distribution list, send for durable server receipt + expiring download link. */
    async createTransmittalDraft(
      rawToken: string | null | undefined,
      input: { projectId: string; subject: string; packageName: string; packageContent: string; recipients: TransmittalRecipient[] },
    ) {
      const ctx = await requireSession(rawToken);
      if (!CAN_EDIT_PROJECT.has(ctx.role)) {
        throw new WorkspaceAuthError(403, "forbidden", "Role cannot prepare transmittals.");
      }
      const projRows = await sql.query<{ id: string; org_id: string }>("select id, org_id from public.ws_projects where id = $1", [input.projectId]);
      const proj = projRows[0];
      if (!proj || proj.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Cannot create transmittal for another organization's project.");
      }
      if (!Array.isArray(input.recipients) || input.recipients.length === 0) {
        throw new WorkspaceAuthError(400, "missing_recipients", "At least one recipient with access level is required.");
      }
      for (const r of input.recipients) {
        sanitizeEmail(r.email);
        if (!r.name?.trim() || !r.organization?.trim() || !["read-only", "comment", "guest-package"].includes(r.accessLevel)) {
          throw new WorkspaceAuthError(400, "invalid_recipient", "Every recipient must include name, organization, email, and access level.");
        }
      }
      const id = makeId("txm");
      const packageSha256 = sha256(input.packageContent);
      await sql.query(
        `insert into public.ws_transmittals
          (id, org_id, project_id, subject, package_name, package_content, package_sha256, recipients_json, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'draft')`,
        [id, ctx.orgId, proj.id, input.subject.trim(), input.packageName.trim(), input.packageContent, packageSha256, JSON.stringify(input.recipients)],
      );
      return {
        transmittalId: id,
        status: "draft" as const,
        projectId: proj.id,
        subject: input.subject.trim(),
        packageName: input.packageName.trim(),
        packageSha256,
        recipients: input.recipients,
        receiptId: null,
      };
    },

    async sendTransmittal(rawToken: string | null | undefined, input: { transmittalId: string; linkTtlMs?: number }) {
      const ctx = await requireSession(rawToken);
      if (!CAN_EDIT_PROJECT.has(ctx.role)) {
        throw new WorkspaceAuthError(403, "forbidden", "Role cannot send transmittals.");
      }
      const rows = await sql.query<{
        id: string;
        org_id: string;
        project_id: string;
        package_name: string;
        package_content: string;
        package_sha256: string;
        recipients_json: string;
        status: string;
      }>("select * from public.ws_transmittals where id = $1", [input.transmittalId]);
      const txm = rows[0];
      if (!txm || txm.org_id !== ctx.orgId) {
        throw new WorkspaceAuthError(403, "cross_tenant_denied", "Transmittal not found in your organization.");
      }
      if (txm.status === "sent") {
        throw new WorkspaceAuthError(409, "already_sent", "Transmittal has already been issued with a durable receipt.");
      }
      const sentAt = new Date().toISOString();
      const receiptId = makeId("rcpt");
      const receiptSha256 = sha256(`${txm.id}|${txm.package_sha256}|${txm.recipients_json}|${sentAt}|${ctx.userId}`);
      await sql.query(
        `update public.ws_transmittals
            set status = 'sent', receipt_id = $1, receipt_sha256 = $2, sent_by = $3, sent_at = $4
          where id = $5 and org_id = $6`,
        [receiptId, receiptSha256, ctx.userId, sentAt, txm.id, ctx.orgId],
      );

      const downloadToken = `dl_${randomBytes(24).toString("hex")}`;
      const linkTokenHash = sha256(downloadToken);
      const linkExpiresAt = new Date(Date.now() + (input.linkTtlMs ?? 24 * 3600_000)).toISOString();
      await sql.query(
        `insert into public.ws_download_links
          (token_hash, org_id, transmittal_id, project_id, package_name, package_content, package_sha256, created_by, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [linkTokenHash, ctx.orgId, txm.id, txm.project_id, txm.package_name, txm.package_content, txm.package_sha256, ctx.userId, linkExpiresAt],
      );
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "transmittal",
        resourceId: txm.id,
        action: "send_transmittal",
        outcome: "allow",
        detail: `Issued transmittal ${txm.id} receipt=${receiptId} (${txm.package_name})`,
      });
      return {
        transmittalId: txm.id,
        status: "sent" as const,
        receiptId,
        receiptSha256,
        sentAt,
        downloadToken,
        linkTokenHash,
        linkExpiresAt,
      };
    },

    async listTransmittals(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") return [];
      const rows = await sql.query<{
        id: string;
        project_id: string;
        subject: string;
        package_name: string;
        package_sha256: string;
        recipients_json: string;
        status: "draft" | "sent";
        receipt_id: string | null;
        receipt_sha256: string | null;
        sent_at: string | Date | null;
      }>(
        `select id, project_id, subject, package_name, package_sha256, recipients_json, status, receipt_id, receipt_sha256, sent_at
           from public.ws_transmittals
          where org_id = $1
          order by created_at desc`,
        [ctx.orgId],
      );
      return rows.map((r) => ({
        transmittalId: r.id,
        projectId: r.project_id,
        subject: r.subject,
        packageName: r.package_name,
        packageSha256: r.package_sha256,
        recipients: JSON.parse(r.recipients_json || "[]") as TransmittalRecipient[],
        status: r.status,
        receiptId: r.receipt_id,
        receiptSha256: r.receipt_sha256,
        sentAt: r.sent_at ? new Date(r.sent_at).toISOString() : null,
      }));
    },

    /** V-07 / A-07: Fetch protected document by signed download token (200 valid, 410 expired, 403 revoked). */
    async fetchDownloadLink(rawDownloadToken: string, nowMs = Date.now()) {
      const tokenHash = sha256(String(rawDownloadToken ?? "").trim());
      const rows = await sql.query<{
        token_hash: string;
        org_id: string;
        project_id: string;
        package_name: string;
        package_content: string;
        package_sha256: string;
        expires_at: string | Date;
        revoked_at: string | Date | null;
        download_count: number;
      }>("select * from public.ws_download_links where token_hash = $1", [tokenHash]);
      const link = rows[0];
      if (!link) throw new WorkspaceAuthError(404, "link_not_found", "Download link is invalid.");
      if (link.revoked_at !== null) {
        await logActivity({
          actorUserId: "link-holder",
          actorOrgId: "external",
          targetOrgId: link.org_id,
          resourceType: "download_link",
          resourceId: tokenHash.slice(0, 12),
          action: "download",
          outcome: "deny",
          detail: "Blocked fetch on revoked download link",
        });
        throw new WorkspaceAuthError(403, "link_revoked", "This download link has been revoked.");
      }
      if (new Date(link.expires_at).getTime() <= nowMs) {
        await logActivity({
          actorUserId: "link-holder",
          actorOrgId: "external",
          targetOrgId: link.org_id,
          resourceType: "download_link",
          resourceId: tokenHash.slice(0, 12),
          action: "download",
          outcome: "deny",
          detail: "Blocked fetch on expired download link",
        });
        throw new WorkspaceAuthError(410, "link_expired", "This download link has expired.");
      }
      await sql.query("update public.ws_download_links set download_count = download_count + 1 where token_hash = $1", [tokenHash]);
      return {
        packageName: link.package_name,
        packageContent: link.package_content,
        packageSha256: link.package_sha256,
        downloadCount: link.download_count + 1,
      };
    },

    async revokeDownloadLink(rawToken: string | null | undefined, downloadToken: string) {
      const ctx = await requireSession(rawToken);
      if (!CAN_EDIT_PROJECT.has(ctx.role)) throw new WorkspaceAuthError(403, "forbidden", "Role cannot revoke download links.");
      const tokenHash = sha256(String(downloadToken ?? "").trim());
      const rows = await sql.query<{ token_hash: string }>(
        "update public.ws_download_links set revoked_at = now() where token_hash = $1 and org_id = $2 and revoked_at is null returning token_hash",
        [tokenHash, ctx.orgId],
      );
      if (rows.length === 0) throw new WorkspaceAuthError(404, "not_found", "Active download link not found in your organization.");
      await logActivity({
        actorUserId: ctx.userId,
        actorOrgId: ctx.orgId,
        targetOrgId: ctx.orgId,
        resourceType: "download_link",
        resourceId: tokenHash.slice(0, 12),
        action: "revoke_link",
        outcome: "allow",
        detail: "Revoked download link",
      });
      return { revoked: true };
    },

    /** V-14: Read immutable organization activity log (strictly scoped to caller's org as actor or target). */
    async listActivityLogs(rawToken: string | null | undefined) {
      const ctx = await requireSession(rawToken);
      if (ctx.role === "guest") throw new WorkspaceAuthError(403, "forbidden", "Guests cannot read organization activity logs.");
      const rows = await sql.query<{
        id: string;
        actor_user_id: string;
        actor_org_id: string;
        target_org_id: string;
        resource_type: string;
        resource_id: string;
        action: string;
        outcome: "allow" | "deny";
        detail: string;
        created_at: string | Date;
      }>(
        `select * from public.ws_activity_logs
          where actor_org_id = $1 or target_org_id = $1
          order by created_at desc
          limit 200`,
        [ctx.orgId],
      );
      return rows.map((r) => ({
        id: r.id,
        actorUserId: r.actor_user_id,
        actorOrgId: r.actor_org_id,
        targetOrgId: r.target_org_id,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        action: r.action,
        outcome: r.outcome,
        detail: r.detail,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    },
  };
}

function readTokenFromRequest(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === SESSION_COOKIE_NAME) {
      const v = decodeURIComponent(rest.join("="));
      if (v) return v;
    }
  }
  return null;
}

function cookieHeader(token: string | null): string {
  if (!token) return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`;
}

function jsonRes(body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...(extraHeaders ?? {}) },
  });
}

export function createWorkspaceAccountsHttpHandler(getSqlFn: () => Promise<Pick<Sql, "query">>) {
  const handleError = (err: unknown) => {
    if (err instanceof WorkspaceAuthError) {
      return jsonRes({ ok: false, code: err.code, error: err.message }, err.status);
    }
    return jsonRes({ ok: false, code: "internal_error", error: err instanceof Error ? err.message : "Unexpected workspace error." }, 500);
  };

  return {
    async get(request: Request): Promise<Response> {
      try {
        const sql = await getSqlFn();
        const svc = createWorkspaceAccountsService(sql);
        const url = new URL(request.url);
        const action = url.searchParams.get("action") ?? "whoami";
        const token = readTokenFromRequest(request);

        if (action === "download") {
          const dlToken = url.searchParams.get("token") ?? "";
          const doc = await svc.fetchDownloadLink(dlToken);
          return new Response(doc.packageContent, {
            status: 200,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Content-Disposition": `attachment; filename="${doc.packageName.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
              "X-Content-Type-Options": "nosniff",
              "X-Package-Sha256": doc.packageSha256,
              "Cache-Control": "no-store",
            },
          });
        }
        if (action === "whoami") return jsonRes({ ok: true, session: await svc.whoAmI(token) });
        if (action === "projects") return jsonRes({ ok: true, projects: await svc.listProjects(token) });
        if (action === "project") {
          const id = url.searchParams.get("id") ?? "";
          return jsonRes({ ok: true, project: await svc.getProject(token, id) });
        }
        if (action === "export-csv") {
          const id = url.searchParams.get("id") ?? "";
          return jsonRes({ ok: true, export: await svc.exportProjectCsv(token, id) });
        }
        if (action === "staff") return jsonRes({ ok: true, staff: await svc.listStaff(token) });
        if (action === "guest-packages") return jsonRes({ ok: true, packages: await svc.listGuestPackages(token) });
        if (action === "transmittals") return jsonRes({ ok: true, transmittals: await svc.listTransmittals(token) });
        if (action === "activity") return jsonRes({ ok: true, logs: await svc.listActivityLogs(token) });
        return jsonRes({ ok: false, code: "unknown_action", error: `Unknown GET action '${action}'.` }, 400);
      } catch (err) {
        return handleError(err);
      }
    },

    async post(request: Request): Promise<Response> {
      try {
        const sql = await getSqlFn();
        const svc = createWorkspaceAccountsService(sql);
        const token = readTokenFromRequest(request);
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const action = String(body.action ?? "");

        switch (action) {
          case "create-org": {
            const res = await svc.createOrganization(body as never);
            return jsonRes({ ok: true, ...res }, 201, { "Set-Cookie": cookieHeader(res.sessionToken) });
          }
          case "sign-in": {
            const res = await svc.signIn(body as never);
            return jsonRes({ ok: true, ...res }, 200, { "Set-Cookie": cookieHeader(res.sessionToken) });
          }
          case "sign-out": {
            const res = await svc.signOut(token);
            return jsonRes({ ok: true, ...res }, 200, { "Set-Cookie": cookieHeader(null) });
          }
          case "recover-account":
            return jsonRes({ ok: true, ...(await svc.recoverAccount(body as never)) });
          case "complete-mfa-reenroll": {
            const res = await svc.completeMfaReenrollment(body as never);
            return jsonRes({ ok: true, ...res }, 200, { "Set-Cookie": cookieHeader(res.sessionToken) });
          }
          case "create-invitation":
            return jsonRes({ ok: true, ...(await svc.createInvitation(token, body as never)) }, 201);
          case "accept-invitation": {
            const res = await svc.acceptInvitation(body as never);
            return jsonRes({ ok: true, ...res }, 201, { "Set-Cookie": cookieHeader(res.sessionToken) });
          }
          case "reassign-staff":
            return jsonRes({ ok: true, ...(await svc.reassignStaff(token, body as never)) });
          case "revoke-sessions":
            return jsonRes({ ok: true, ...(await svc.revokeUserSessions(token, String(body.userId ?? ""))) });
          case "offboard-staff":
            return jsonRes({ ok: true, ...(await svc.offboardStaff(token, String(body.userId ?? ""))) });
          case "create-project":
            return jsonRes({ ok: true, project: await svc.createProject(token, body as never) }, 201);
          case "save-revision":
            return jsonRes({ ok: true, revision: await svc.saveProjectRevision(token, body as never) });
          case "approve-engineering":
            return jsonRes({ ok: true, approval: await svc.approveEngineering(token, String(body.projectId ?? "")) });
          case "share-guest-package":
            return jsonRes({ ok: true, share: await svc.sharePackageWithGuest(token, body as never) }, 201);
          case "revoke-guest-share":
            return jsonRes({ ok: true, ...(await svc.revokeGuestShare(token, String(body.shareId ?? ""))) });
          case "grant-connector":
            return jsonRes({ ok: true, grant: await svc.issueConnectorGrant(token, body as never) }, 201);
          case "connector-call":
            return jsonRes({ ok: true, result: await svc.executeConnectorCall(body as never) });
          case "revoke-connector":
            return jsonRes({ ok: true, ...(await svc.revokeConnectorGrant(token, String(body.connectorId ?? ""))) });
          case "create-transmittal":
            return jsonRes({ ok: true, transmittal: await svc.createTransmittalDraft(token, body as never) }, 201);
          case "send-transmittal":
            return jsonRes({ ok: true, issued: await svc.sendTransmittal(token, body as never) });
          case "revoke-download-link":
            return jsonRes({ ok: true, ...(await svc.revokeDownloadLink(token, String(body.downloadToken ?? ""))) });
          default:
            return jsonRes({ ok: false, code: "unknown_action", error: `Unknown POST action '${action}'.` }, 400);
        }
      } catch (err) {
        return handleError(err);
      }
    },
  };
}
