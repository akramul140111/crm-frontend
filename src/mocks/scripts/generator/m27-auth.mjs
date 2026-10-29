// Module 27: authentication - credentials, password policy, MFA, login attempts, sessions, refresh tokens,
// trusted devices, password reset, email verification, SSO (inferred) and decoded access-token claims.
// All secrets are fake: one documented demo password, salted SHA-256 "mock" hashes, vault:// references.
import {
  table,
  all,
  allTables,
  at,
  addDays,
  addMinutes,
  addHours,
  sha256,
  ip,
  SNAPSHOT,
} from '../lib/ctx.mjs'
import { audit, notify } from '../lib/collectors.mjs'

/** Shared demo password for every mock account that has a password set. MOCK ONLY - never reuse. */
export const DEMO_PASSWORD = 'Demo@CRM2026!'
export const mockHash = (credentialId, password = DEMO_PASSWORD) => {
  const salt = sha256(`salt:${credentialId}`).slice(0, 16)
  return `mock-sha256$${salt}$${sha256(`${salt}:${password}`)}`
}
const addSeconds = (s, n) => new Date(Date.parse(s) + n * 1000).toISOString().replace('.000Z', 'Z')
const maskEmail = (e) => (e ? `${e[0]}***@${e.split('@')[1]}` : null)
const maskPhone = (p) => (p ? `***-***-${p.slice(-4)}` : null)
const b64url = (o) =>
  Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const DEVICE_NAME = {
  WEB: ['Chrome on Windows (mock)', 'Safari on macOS (mock)', 'Edge on Windows (mock)'],
  MOBILE_IOS: ['iPhone - CRM app (mock)'],
  MOBILE_ANDROID: ['Android - CRM app (mock)'],
}
const UA = {
  WEB: 'Mozilla/5.0 (mock desktop browser)',
  MOBILE_IOS: 'CRM Mobile App 1.4.2 iOS (mock)',
  MOBILE_ANDROID: 'CRM Mobile App 1.4.2 Android (mock)',
}

const LANDING = {
  role_super_admin: '/platform/overview',
  role_platform_support: '/platform/support',
  role_platform_accounting: '/platform/billing',
  role_white_label_admin: '/reseller/overview',
  role_team_admin: '/admin/dashboard',
  role_branch_manager: '/mortgage/team-dashboard',
  role_loan_officer: '/mortgage/dashboard',
  role_assistant: '/tasks/my',
  role_assistant_lo: '/tasks/my',
  role_loan_processor: '/processing/queue',
  role_underwriter: '/underwriting/queue',
  role_realtor: '/realtor/dashboard',
  role_borrower: '/portal/loan',
  role_co_borrower: '/portal/loan',
  role_buyer: '/portal/buyer',
  role_co_buyer: '/portal/buyer',
  role_seller: '/portal/seller',
  role_co_seller: '/portal/seller',
  role_referral_partner: '/partner/pipeline',
}

export function run() {
  const users = all('User')
  const portals = all('PortalAccount')
  const tenants = all('Tenant')
  const tSettings = all('TenantSetting')
  const sessions = all('UserSession')
  const accessLogs = all('AccessLog')
  const roles = all('Role')
  const rolePerms = all('RolePermission')
  const perms = all('Permission')
  const memberships = all('TeamMembership')
  const grants = all('PortalAccessGrant')
  const contacts = all('Contact')
  const partners = all('ReferralPartner')
  const impersonations = all('ImpersonationSession')
  const sessionTable = allTables().find((t) => t.entity === 'UserSession')
  sessionTable.fk = { ...sessionTable.fk, trustedDeviceId: 'TrustedDevice?' }
  sessionTable.enums = { ...sessionTable.enums, authMethod: ['PASSWORD', 'SSO_OIDC', 'SSO_SAML'] }
  sessionTable.description += ' authMethod / trustedDeviceId link each session to 27-authentication.'

  // ---------------- policies ----------------
  const policies = []
  const mkPolicy = (tenantId, audience, s) => {
    const internal = audience === 'INTERNAL_USERS'
    const p = {
      id: `auth_policy_${String(policies.length + 1).padStart(3, '0')}`,
      scope: tenantId ? 'TENANT' : 'PLATFORM',
      tenantId,
      tenantSettingId: s ? s.id : null,
      audience,
      passwordPolicy: {
        minLength: internal ? (tenantId === 'tenant_003' ? 14 : 12) : 10,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: internal,
        historyCount: internal ? 5 : 0,
        maxAgeDays: tenantId === 'tenant_003' && internal ? 90 : null,
        blockCommonPasswords: true,
      },
      lockout: {
        maxFailedAttempts: 5,
        windowMinutes: 15,
        lockoutMinutes: tenantId === 'tenant_003' ? 60 : 30,
      },
      mfa: internal
        ? {
            required: s ? s.security.mfaRequired : true,
            requiredForRoleIds: ['role_super_admin', 'role_white_label_admin', 'role_team_admin'],
            allowedMethods: ['TOTP', 'SMS_OTP', 'EMAIL_OTP', 'RECOVERY_CODES'],
            rememberDeviceDays: 30,
            stepUpRequiredFor: ['IMPERSONATION', 'BILLING_CHANGE', 'BULK_EXPORT'],
          }
        : {
            required: false,
            requiredForRoleIds: [],
            allowedMethods: ['SMS_OTP', 'EMAIL_OTP', 'TOTP'],
            rememberDeviceDays: 30,
            stepUpRequiredFor: ['ESIGNATURE'],
          },
      session: {
        idleTimeoutMinutes: internal ? (s ? s.security.sessionTimeoutMinutes : 30) : 20,
        absoluteTimeoutHours: internal ? 12 : 8,
        maxConcurrentSessions: internal ? 3 : 2,
      },
      tokens: {
        accessTokenTtlMinutes: 15,
        refreshTokenTtlDays: internal ? 30 : 7,
        rotateRefreshTokens: true,
      },
      ipRestrictionEnabled: internal && (s ? s.security.ipRestrictionEnabled : true),
      ssoAllowed: internal && ['tenant_001', 'tenant_002', 'tenant_003'].includes(tenantId),
      ssoEnforced: false,
      basis: 'PDF_AND_ASSUMPTION',
      updatedAt: s ? s.updatedAt : at('2026-02-01', '16:30'),
    }
    policies.push(p)
    return p
  }
  const platformPolicy = mkPolicy(null, 'INTERNAL_USERS', null)
  for (const t of tenants) {
    const s = tSettings.find((x) => x.tenantId === t.id)
    mkPolicy(t.id, 'INTERNAL_USERS', s)
    mkPolicy(t.id, 'PORTAL_ACCOUNTS', s)
  }
  const policyFor = (tenantId, audience) =>
    tenantId ? policies.find((p) => p.tenantId === tenantId && p.audience === audience) : platformPolicy

  // ---------------- SSO (inferred) ----------------
  const sso = table(
    {
      path: '27-authentication/sso-configurations.json',
      module: 'Authentication',
      entity: 'SsoConfiguration',
      description:
        'Tenant single sign-on configurations (OIDC / SAML). INFERRED - SSO is not specified in the PDF; included because enterprise tenants commonly need it. SSO is optional (not enforced) everywhere.',
      fk: { tenantId: 'Tenant^', configuredByUserId: 'User' },
      enums: {
        protocol: ['OIDC', 'SAML'],
        status: ['ACTIVE', 'DRAFT', 'DISABLED'],
        enforcement: ['OPTIONAL', 'ENFORCED'],
      },
      sourceType: 'INFERRED',
      pdfRefs: ['1.1 Enterprise Security (MFA, session logging) - SSO is an inferred extension'],
    },
    [
      [
        'tenant_001',
        'OIDC',
        'Google Workspace (mock IdP)',
        'ACTIVE',
        ['bluepeak.example.com'],
        'user_010',
        '2026-03-10',
      ],
      [
        'tenant_003',
        'SAML',
        'Microsoft Entra ID (mock IdP)',
        'ACTIVE',
        ['riverbend.example.com'],
        'user_030',
        '2026-02-20',
      ],
      [
        'tenant_002',
        'OIDC',
        'Google Workspace (mock IdP)',
        'DRAFT',
        ['keystonerealty.example.com'],
        'user_020',
        '2026-10-12',
      ],
    ].map(([tenantId, protocol, providerName, status, domains, by, date], i) => ({
      id: `sso_config_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      protocol,
      providerName,
      status,
      enforcement: 'OPTIONAL',
      allowedEmailDomains: domains,
      issuerUrl: `https://idp.example.com/mock/${tenantId}`,
      metadataUrl: protocol === 'SAML' ? `https://idp.example.com/mock/${tenantId}/saml/metadata.xml` : null,
      clientId: protocol === 'OIDC' ? `mock-client-${tenantId}` : null,
      clientSecretRef: protocol === 'OIDC' ? `vault://mock/sso/${tenantId}/client-secret` : null,
      spEntityId: protocol === 'SAML' ? `urn:mock-crm:sp:${tenantId}` : null,
      jitProvisioning: false,
      defaultRoleId: null,
      configuredByUserId: by,
      createdAt: at(date, '15:00'),
      updatedAt: at(date, '15:30'),
    })),
  )
  for (const p of policies)
    if (
      p.tenantId &&
      sso.find((s) => s.tenantId === p.tenantId && s.status === 'ACTIVE') &&
      p.audience === 'INTERNAL_USERS'
    )
      p.ssoConfigurationId = sso.find((s) => s.tenantId === p.tenantId).id
    else p.ssoConfigurationId = null
  const SSO_USERS = {
    user_030: 'sso_config_002',
    user_033: 'sso_config_002',
    user_035: 'sso_config_002',
    user_010: 'sso_config_001',
    user_011: 'sso_config_001',
  }

  // ---------------- credentials (shell) ----------------
  const creds = []
  const credBySubject = new Map()
  const userStatus = {
    ACTIVE: 'ACTIVE',
    INVITED: 'PENDING_ACTIVATION',
    DEACTIVATED: 'DISABLED',
    SUSPENDED: 'DISABLED',
  }
  const portalStatus = {
    ACTIVE: 'ACTIVE',
    INVITED: 'PENDING_ACTIVATION',
    REVOKED: 'DISABLED',
    LOCKED: 'ACTIVE',
  }
  for (const u of users) {
    const id = `auth_credential_${String(creds.length + 1).padStart(3, '0')}`
    const status = userStatus[u.status]
    const c = {
      id,
      subjectType: 'USER',
      subjectId: u.id,
      tenantId: u.tenantId,
      loginEmail: u.email,
      authMethods: SSO_USERS[u.id]
        ? [
            'PASSWORD',
            sso.find((s) => s.id === SSO_USERS[u.id]).protocol === 'SAML' ? 'SSO_SAML' : 'SSO_OIDC',
          ]
        : ['PASSWORD'],
      passwordHash: status === 'PENDING_ACTIVATION' ? null : mockHash(id),
      passwordAlgorithm:
        status === 'PENDING_ACTIVATION'
          ? null
          : 'MOCK_SALTED_SHA256 (demo only - use argon2id/bcrypt in production)',
      passwordUpdatedAt: status === 'PENDING_ACTIVATION' ? null : addHours(u.createdAt, 3),
      passwordExpiresAt: null,
      mustChangePassword: false,
      status,
      failedLoginAttempts: 0,
      lastFailedLoginAt: null,
      lockedUntil: null,
      lockReason: null,
      disabledAt:
        u.status === 'DEACTIVATED'
          ? u.deactivatedAt
          : u.status === 'SUSPENDED'
            ? at('2026-09-02', '12:00')
            : null,
      disabledReason:
        u.status === 'DEACTIVATED'
          ? 'USER_DEACTIVATED'
          : u.status === 'SUSPENDED'
            ? 'RESELLER_SUSPENDED'
            : null,
      emailVerified: status !== 'PENDING_ACTIVATION',
      emailVerifiedAt: status !== 'PENDING_ACTIVATION' ? addHours(u.createdAt, 2) : null,
      mfaEnabled: u.mfaEnabled,
      lastLoginAt: null,
      authPolicyId: policyFor(u.tenantId, 'INTERNAL_USERS').id,
      createdAt: u.createdAt,
      updatedAt: u.createdAt,
    }
    creds.push(c)
    credBySubject.set(u.id, c)
  }
  for (const p of portals) {
    const id = `auth_credential_${String(creds.length + 1).padStart(3, '0')}`
    const status = portalStatus[p.status]
    const c = {
      id,
      subjectType: 'PORTAL_ACCOUNT',
      subjectId: p.id,
      tenantId: p.tenantId,
      loginEmail: p.loginEmail,
      authMethods: ['PASSWORD'],
      passwordHash: status === 'PENDING_ACTIVATION' ? null : mockHash(id),
      passwordAlgorithm:
        status === 'PENDING_ACTIVATION'
          ? null
          : 'MOCK_SALTED_SHA256 (demo only - use argon2id/bcrypt in production)',
      passwordUpdatedAt: p.activatedAt,
      passwordExpiresAt: null,
      mustChangePassword: false,
      status,
      failedLoginAttempts: 0,
      lastFailedLoginAt: null,
      lockedUntil: null,
      lockReason: null,
      disabledAt: p.status === 'REVOKED' ? at('2026-09-12', '16:01') : null,
      disabledReason: p.status === 'REVOKED' ? 'PORTAL_ACCESS_REVOKED' : null,
      emailVerified: !!p.activatedAt,
      emailVerifiedAt: p.activatedAt,
      mfaEnabled: p.mfaEnabled,
      lastLoginAt: null,
      authPolicyId: policyFor(p.tenantId, 'PORTAL_ACCOUNTS').id,
      createdAt: p.invitedAt,
      updatedAt: p.invitedAt,
    }
    creds.push(c)
    credBySubject.set(p.id, c)
  }
  const C = (subjectId) => credBySubject.get(subjectId)

  // ---------------- MFA factors ----------------
  const factors = []
  const addFactor = (c, method, primary, status, enrolledAt, extra = {}) => {
    const u = c.subjectType === 'USER' ? users.find((x) => x.id === c.subjectId) : null
    const pa = c.subjectType === 'PORTAL_ACCOUNT' ? portals.find((x) => x.id === c.subjectId) : null
    const ph = u
      ? u.phone
      : pa.subjectType === 'CONTACT'
        ? contacts.find((x) => x.id === pa.subjectId).phone
        : partners.find((x) => x.id === pa.subjectId).phone
    const f = {
      id: `mfa_factor_${String(factors.length + 1).padStart(3, '0')}`,
      credentialId: c.id,
      subjectType: c.subjectType,
      subjectId: c.subjectId,
      tenantId: c.tenantId,
      method,
      isPrimary: primary,
      status,
      label: {
        TOTP: 'Authenticator app',
        SMS_OTP: 'Text message',
        EMAIL_OTP: 'Email code',
        RECOVERY_CODES: 'Recovery codes',
      }[method],
      destinationMasked:
        method === 'SMS_OTP' ? maskPhone(ph) : method === 'EMAIL_OTP' ? maskEmail(c.loginEmail) : null,
      secretRef: method === 'TOTP' ? `vault://mock/mfa/${c.id}/totp` : null,
      remainingRecoveryCodes: method === 'RECOVERY_CODES' ? 8 : null,
      enrolledAt,
      verifiedAt: status === 'PENDING_VERIFICATION' ? null : addMinutes(enrolledAt, 2),
      lastUsedAt: null,
      revokedAt: extra.revokedAt || null,
      revokedReason: extra.revokedReason || null,
    }
    factors.push(f)
    return f
  }
  for (const c of creds.filter((x) => x.mfaEnabled)) {
    const sess = sessions.find((s) => s.userId === c.subjectId)
    const method = sess ? sess.mfaMethod : c.subjectType === 'USER' ? 'TOTP' : 'SMS_OTP'
    const enrolled = addHours(c.emailVerifiedAt || c.createdAt, 1)
    if (c.subjectId === 'user_012')
      addFactor(c, 'TOTP', false, 'REVOKED', enrolled, {
        revokedAt: at('2026-05-04', '15:00'),
        revokedReason: 'DEVICE_REPLACED',
      })
    addFactor(c, method, true, 'ACTIVE', enrolled)
    const u = users.find((x) => x.id === c.subjectId)
    if (u && ['role_super_admin', 'role_white_label_admin', 'role_team_admin'].includes(u.roleId))
      addFactor(c, 'RECOVERY_CODES', false, 'ACTIVE', enrolled)
    if (u && ['role_super_admin', 'role_platform_accounting'].includes(u.roleId))
      addFactor(c, 'EMAIL_OTP', false, 'ACTIVE', enrolled)
  }
  addFactor(C('user_010'), 'TOTP', false, 'PENDING_VERIFICATION', at('2026-10-20', '15:40'))
  const primaryFactor = (c) =>
    factors.find((f) => f.credentialId === c.id && f.isPrimary && f.status === 'ACTIVE')

  // ---------------- login events ----------------
  // event: { c, time, outcome, reason, method, device, ip, session, accessLogId, mfa, email }
  const events = []
  const portalSessions = []
  const newUserSessions = []
  const userCredFirst = (uid) => C(uid)
  const mfaFor = (c, method) =>
    method === 'PASSWORD' && c.mfaEnabled && primaryFactor(c) ? primaryFactor(c).method : 'NONE'
  // (a) existing user sessions
  for (const s of sessions) {
    if (s.endedAt && s.endedAt > SNAPSHOT) {
      s.status = 'ACTIVE'
      s.endedAt = null
      s.endReason = null
    }
    const c = userCredFirst(s.userId)
    s.authMethod = 'PASSWORD'
    s.mfaMethod = mfaFor(c, 'PASSWORD')
    events.push({
      c,
      time: s.mfaMethod !== 'NONE' ? addSeconds(s.startedAt, -30) : s.startedAt,
      outcome: 'SUCCESS',
      method: 'PASSWORD',
      device: s.device,
      ip: s.ipAddress,
      session: s,
      sessionType: 'USER_SESSION',
      mfa: s.mfaMethod !== 'NONE' ? 'PASS' : null,
    })
  }
  // (b) access-log events
  let ns = sessions.length
  const newSession = (c, start, device, ipAddr, authMethod, k) => {
    ns++
    const u = users.find((x) => x.id === c.subjectId)
    const idle = policyFor(u.tenantId, 'INTERNAL_USERS').session.idleTimeoutMinutes
    const today = start.startsWith('2026-10-20')
    let status = today && k % 2 === 0 ? 'ACTIVE' : k % 3 === 0 ? 'EXPIRED' : 'ENDED'
    let endedAt =
      status === 'ACTIVE' ? null : addMinutes(start, status === 'EXPIRED' ? 40 + idle : 25 + k * 3)
    if (endedAt && endedAt > SNAPSHOT) {
      status = 'ACTIVE'
      endedAt = null
    }
    const s = {
      id: `session_${String(ns).padStart(3, '0')}`,
      userId: u.id,
      tenantId: u.tenantId,
      device,
      ipAddress: ipAddr,
      userAgent: UA[device],
      mfaMethod: mfaFor(c, authMethod),
      status,
      startedAt: start,
      endedAt,
      endReason: status === 'EXPIRED' ? 'IDLE_TIMEOUT' : status === 'ENDED' ? 'USER_LOGOUT' : null,
      authMethod,
    }
    newUserSessions.push(s)
    return s
  }
  let k = 0
  const FAIL_REASON = {
    user_031: 'INVALID_PASSWORD',
    user_024: 'ACCOUNT_DISABLED',
    user_006: 'ACCOUNT_DISABLED',
  }
  for (const a of accessLogs) {
    if (a.actorType === 'USER') {
      const c = C(a.userId)
      if (a.eventType === 'LOGIN_SUCCESS') {
        const method = 'PASSWORD'
        const mfa = mfaFor(c, method) !== 'NONE'
        const s = newSession(
          c,
          mfa ? addSeconds(a.occurredAt, 30) : a.occurredAt,
          'WEB',
          a.ipAddress,
          method,
          k++,
        )
        events.push({
          c,
          time: a.occurredAt,
          outcome: 'SUCCESS',
          method,
          device: 'WEB',
          ip: a.ipAddress,
          session: s,
          sessionType: 'USER_SESSION',
          accessLogId: a.id,
          mfa: mfa ? 'PASS' : null,
        })
      } else if (a.eventType === 'LOGIN_FAILED')
        events.push({
          c,
          time: a.occurredAt,
          outcome: 'FAILED',
          reason: FAIL_REASON[a.userId],
          method: 'PASSWORD',
          device: 'WEB',
          ip: a.ipAddress,
          accessLogId: a.id,
        })
      else if (a.eventType === 'IP_BLOCKED')
        events.push({
          c,
          time: a.occurredAt,
          outcome: 'FAILED',
          reason: 'IP_NOT_ALLOWED',
          method: 'PASSWORD',
          device: 'WEB',
          ip: a.ipAddress,
          accessLogId: a.id,
        })
    } else if (a.eventType === 'LOGIN_BLOCKED_REVOKED')
      events.push({
        c: C(a.portalAccountId),
        time: a.occurredAt,
        outcome: 'FAILED',
        reason: 'ACCOUNT_DISABLED',
        method: 'PASSWORD',
        device: 'WEB',
        ip: a.ipAddress,
        accessLogId: a.id,
      })
  }
  // (c) active users without any successful login yet -> session at their lastLoginAt (SSO where linked)
  for (const u of users.filter((x) => x.lastLoginAt)) {
    if (events.some((e) => e.c.subjectId === u.id && e.outcome === 'SUCCESS')) continue
    const c = C(u.id)
    const method = SSO_USERS[u.id]
      ? sso.find((s) => s.id === SSO_USERS[u.id]).protocol === 'SAML'
        ? 'SSO_SAML'
        : 'SSO_OIDC'
      : 'PASSWORD'
    const mfa = mfaFor(c, method) !== 'NONE'
    const device = k % 3 === 1 ? 'MOBILE_IOS' : 'WEB'
    const s = newSession(
      c,
      mfa ? addSeconds(u.lastLoginAt, 30) : u.lastLoginAt,
      device,
      ip(40 + k, 3),
      method,
      k++,
    )
    events.push({
      c,
      time: u.lastLoginAt,
      outcome: 'SUCCESS',
      method,
      device,
      ip: s.ipAddress,
      session: s,
      sessionType: 'USER_SESSION',
      mfa: mfa ? 'PASS' : null,
    })
  }
  // (d) portal logins
  let pn = 0
  const portalSession = (c, start, device, ipAddr, k2) => {
    pn++
    const sameDay = start.startsWith('2026-10-20')
    let status = sameDay && start >= '2026-10-20T15:00:00Z' ? 'ACTIVE' : k2 % 2 ? 'EXPIRED' : 'ENDED'
    let endedAt =
      status === 'ACTIVE' ? null : addMinutes(start, status === 'EXPIRED' ? 20 + 12 : 9 + (k2 % 7))
    if (endedAt && endedAt > SNAPSHOT) {
      status = 'ACTIVE'
      endedAt = null
    }
    const s = {
      id: `portal_session_${String(pn).padStart(3, '0')}`,
      portalAccountId: c.subjectId,
      tenantId: c.tenantId,
      device,
      ipAddress: ipAddr,
      userAgent: UA[device],
      authMethod: 'PASSWORD',
      mfaMethod: mfaFor(c, 'PASSWORD'),
      status,
      startedAt: start,
      endedAt,
      endReason: status === 'EXPIRED' ? 'IDLE_TIMEOUT' : status === 'ENDED' ? 'USER_LOGOUT' : null,
      trustedDeviceId: null,
    }
    portalSessions.push(s)
    return s
  }
  const portalLogins = []
  for (const p of portals.filter((x) => x.lastLoginAt))
    portalLogins.push({ p, time: p.lastLoginAt, ip: p.lastLoginIp, accessLogId: null })
  for (const a of accessLogs.filter(
    (x) => x.actorType === 'PORTAL_ACCOUNT' && x.eventType === 'LOGIN_SUCCESS',
  ))
    portalLogins.push({
      p: portals.find((x) => x.id === a.portalAccountId),
      time: a.occurredAt,
      ip: a.ipAddress,
      accessLogId: a.id,
    })
  portalLogins
    .sort((a, b) => (a.time < b.time ? -1 : 1))
    .forEach(({ p, time, ip: ipAddr, accessLogId }, i) => {
      const c = C(p.id)
      const mfa = mfaFor(c, 'PASSWORD') !== 'NONE'
      const device = p.knownDevices >= 2 && i % 2 ? 'MOBILE_IOS' : 'WEB'
      const s = portalSession(c, mfa ? addSeconds(time, 30) : time, device, ipAddr, i)
      events.push({
        c,
        time,
        outcome: 'SUCCESS',
        method: 'PASSWORD',
        device,
        ip: ipAddr,
        session: s,
        sessionType: 'PORTAL_SESSION',
        accessLogId,
        mfa: mfa ? 'PASS' : null,
      })
    })
  // (e) scenario failures and in-progress logins
  const locked = C('portal_account_024')
  for (let n = 0; n < 5; n++)
    events.push({
      c: locked,
      time: at('2026-10-20', `15:${40 + n * 2}`),
      outcome: 'FAILED',
      reason: 'INVALID_PASSWORD',
      method: 'PASSWORD',
      device: 'WEB',
      ip: ip(201, 3),
    })
  events.push({
    c: locked,
    time: at('2026-10-20', '15:49'),
    outcome: 'LOCKED_OUT',
    reason: 'ACCOUNT_LOCKED',
    method: 'PASSWORD',
    device: 'WEB',
    ip: ip(201, 3),
  })
  const s15 = sessions.find((s) => s.id === 'session_015')
  events.push({
    c: C('user_013'),
    time: addMinutes(s15.startedAt, -6),
    outcome: 'FAILED',
    reason: 'MFA_FAILED',
    method: 'PASSWORD',
    device: 'WEB',
    ip: s15.ipAddress,
    mfa: 'FAIL',
  })
  const s7 = sessions.find((s) => s.id === 'session_007')
  events.push({
    c: C('user_022'),
    time: addMinutes(s7.startedAt, -3),
    outcome: 'FAILED',
    reason: 'INVALID_PASSWORD',
    method: 'PASSWORD',
    device: 'WEB',
    ip: s7.ipAddress,
  })
  events.push({
    c: C('portal_account_013'),
    time: at('2026-10-20', '15:58:30'),
    outcome: 'MFA_PENDING',
    method: 'PASSWORD',
    device: 'MOBILE_IOS',
    ip: ip(130, 2),
    mfa: 'PENDING',
  })
  events.push({
    c: null,
    email: 'no.such.user@example.test',
    tenantId: 'tenant_001',
    time: at('2026-10-20', '14:05'),
    outcome: 'FAILED',
    reason: 'UNKNOWN_ACCOUNT',
    method: 'PASSWORD',
    device: 'WEB',
    ip: ip(222, 3),
  })
  events.push({
    c: C('user_016'),
    time: at('2026-10-13', '16:00'),
    outcome: 'FAILED',
    reason: 'ACCOUNT_NOT_ACTIVATED',
    method: 'PASSWORD',
    device: 'WEB',
    ip: ip(77, 3),
  })
  events.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))

  // ---------------- trusted devices ----------------
  const devices = []
  const deviceFor = (c, type, when, ipAddr) => {
    let d = devices.find((x) => x.credentialId === c.id && x.deviceType === type)
    if (!d) {
      const n = devices.filter((x) => x.credentialId === c.id).length
      d = {
        id: `trusted_device_${String(devices.length + 1).padStart(3, '0')}`,
        credentialId: c.id,
        subjectType: c.subjectType,
        subjectId: c.subjectId,
        tenantId: c.tenantId,
        deviceType: type,
        deviceName: DEVICE_NAME[type][n % DEVICE_NAME[type].length],
        fingerprintHash: `sha256:${sha256(`device:${c.id}:${type}`)}`,
        isTrusted: type !== 'WEB',
        trustedUntil: null,
        status: 'ACTIVE',
        firstSeenAt: when,
        lastSeenAt: when,
        lastIpAddress: ipAddr,
        revokedAt: null,
        revokedReason: null,
      }
      devices.push(d)
    }
    if (when > d.lastSeenAt) {
      d.lastSeenAt = when
      d.lastIpAddress = ipAddr
    }
    if (when < d.firstSeenAt) d.firstSeenAt = when
    return d
  }
  // ---------------- MFA challenges, attempts, sessions, tokens ----------------
  const challenges = []
  const attempts = []
  const tokens = []
  const addChallenge = (c, purpose, issuedAt, status, rel = null) => {
    const pending = factors.find((x) => x.credentialId === c.id && x.status === 'PENDING_VERIFICATION')
    const f = purpose === 'FACTOR_ENROLLMENT' ? pending : primaryFactor(c)
    const ch = {
      id: `mfa_challenge_${String(challenges.length + 1).padStart(3, '0')}`,
      credentialId: c.id,
      factorId: f.id,
      tenantId: c.tenantId,
      purpose,
      method: f.method,
      destinationMasked: f.destinationMasked,
      status,
      attemptCount: status === 'FAILED' ? 3 : 1,
      issuedAt,
      expiresAt: addMinutes(issuedAt, 5),
      verifiedAt: status === 'PASSED' ? addSeconds(issuedAt, 30) : null,
      relatedEntityType: rel ? rel[0] : null,
      relatedEntityId: rel ? rel[1] : null,
    }
    challenges.push(ch)
    if (status === 'PASSED' && (!f.lastUsedAt || ch.verifiedAt > f.lastUsedAt)) f.lastUsedAt = ch.verifiedAt
    return ch
  }
  for (const e of events) {
    const d = e.c ? deviceFor(e.c, e.device, e.time, e.ip) : null
    const ch = e.mfa
      ? addChallenge(e.c, 'LOGIN', e.time, { PASS: 'PASSED', FAIL: 'FAILED', PENDING: 'PENDING' }[e.mfa])
      : null
    if (e.session) e.session.trustedDeviceId = d.id
    attempts.push({
      id: `login_attempt_${String(attempts.length + 1).padStart(3, '0')}`,
      credentialId: e.c ? e.c.id : null,
      subjectType: e.c ? e.c.subjectType : null,
      subjectId: e.c ? e.c.subjectId : null,
      tenantId: e.c ? e.c.tenantId : e.tenantId,
      attemptedEmail: e.c ? e.c.loginEmail : e.email,
      authMethod: e.method,
      outcome: e.outcome,
      failureReason: e.reason || null,
      mfaChallengeId: ch ? ch.id : null,
      sessionType: e.session ? e.sessionType : null,
      sessionId: e.session ? e.session.id : null,
      trustedDeviceId: d ? d.id : null,
      ipAddress: e.ip,
      userAgent: UA[e.device],
      accessLogId: e.accessLogId || null,
      riskScore:
        e.reason === 'UNKNOWN_ACCOUNT' || e.reason === 'IP_NOT_ALLOWED'
          ? 85
          : e.outcome === 'SUCCESS'
            ? d.isTrusted
              ? 5
              : 15
            : 55,
      attemptedAt: e.time,
    })
    if (!e.c) continue
    if (e.outcome === 'SUCCESS') {
      e.c.failedLoginAttempts = 0
      if (!e.c.lastLoginAt || e.time > e.c.lastLoginAt) e.c.lastLoginAt = e.time
    }
    if (e.outcome === 'FAILED' && ['INVALID_PASSWORD', 'MFA_FAILED'].includes(e.reason)) {
      e.c.failedLoginAttempts++
      e.c.lastFailedLoginAt = e.time
    }
  }
  // lockout
  const pol = policies.find((p) => p.id === locked.authPolicyId)
  Object.assign(locked, {
    status: 'LOCKED',
    lockedUntil: addMinutes(locked.lastFailedLoginAt, pol.lockout.lockoutMinutes),
    lockReason: 'TOO_MANY_FAILED_ATTEMPTS',
    updatedAt: locked.lastFailedLoginAt,
  })
  portals.find((p) => p.id === 'portal_account_024').status = 'LOCKED'
  // step-up challenges for impersonation (super admin)
  for (const imp of impersonations)
    addChallenge(C(imp.adminUserId), 'STEP_UP', addMinutes(imp.startedAt, -1), 'PASSED', [
      'IMPERSONATION_SESSION',
      imp.id,
    ])
  addChallenge(C('user_010'), 'FACTOR_ENROLLMENT', at('2026-10-20', '15:40'), 'EXPIRED')
  addChallenge(C('user_010'), 'STEP_UP', at('2026-10-01', '16:58'), 'PASSED', ['TENANT', 'tenant_001'])

  // sessions -> refresh tokens
  sessions.push(...newUserSessions)
  const allSessions = [
    ...sessions.map((s) => ['USER_SESSION', s, C(s.userId)]),
    ...portalSessions.map((s) => ['PORTAL_SESSION', s, C(s.portalAccountId)]),
  ]
  for (const [stype, s, c] of allSessions) {
    const ttl = policies.find((p) => p.id === c.authPolicyId).tokens.refreshTokenTtlDays
    const fam = `rtf_${sha256(`family:${s.id}`).slice(0, 12)}`
    const mk = (issuedAt, status, extra = {}) => {
      const id = `refresh_token_${String(tokens.length + 1).padStart(3, '0')}`
      const t = {
        id,
        credentialId: c.id,
        tenantId: c.tenantId,
        sessionType: stype,
        sessionId: s.id,
        familyId: fam,
        tokenHash: `sha256:${sha256(`refresh:${id}`)}`,
        status,
        issuedAt,
        expiresAt: addDays(issuedAt, ttl),
        lastUsedAt: extra.lastUsedAt || null,
        rotatedFromTokenId: extra.from || null,
        revokedAt: extra.revokedAt || null,
        revokedReason: extra.revokedReason || null,
      }
      tokens.push(t)
      return t
    }
    if (s.status === 'ACTIVE') {
      const ageMin = (Date.parse(SNAPSHOT) - Date.parse(s.startedAt)) / 60000
      if (ageMin > 60) {
        const t1 = mk(s.startedAt, 'ROTATED', {
          lastUsedAt: addMinutes(s.startedAt, 55),
          revokedAt: addMinutes(s.startedAt, 55),
          revokedReason: 'ROTATED',
        })
        mk(addMinutes(s.startedAt, 55), 'ACTIVE', { from: t1.id, lastUsedAt: addMinutes(SNAPSHOT, -4) })
      } else mk(s.startedAt, 'ACTIVE', { lastUsedAt: addMinutes(SNAPSHOT, -2) })
    } else
      mk(s.startedAt, s.status === 'EXPIRED' ? 'EXPIRED' : 'REVOKED', {
        lastUsedAt: addMinutes(s.endedAt, -5) < s.startedAt ? s.startedAt : addMinutes(s.endedAt, -5),
        revokedAt: s.status === 'EXPIRED' ? null : s.endedAt,
        revokedReason:
          s.status === 'FORCED_LOGOUT' ? 'ADMIN_FORCED_LOGOUT' : s.status === 'ENDED' ? 'USER_LOGOUT' : null,
      })
  }
  // revoked device for user_012 forced logout (lost phone)
  const s4 = sessions.find((s) => s.id === 'session_004')
  const dv = devices.find((d) => d.id === s4.trustedDeviceId)
  Object.assign(dv, {
    status: 'REVOKED',
    isTrusted: false,
    revokedAt: s4.endedAt,
    revokedReason: 'REPORTED_LOST',
  })
  for (const d of devices) if (d.isTrusted) d.trustedUntil = addDays(d.lastSeenAt, 30)
  // sync subject rows
  for (const c of creds) {
    if (c.subjectType === 'USER') users.find((u) => u.id === c.subjectId).lastLoginAt = c.lastLoginAt
    else {
      const p = portals.find((x) => x.id === c.subjectId)
      p.lastLoginAt = c.lastLoginAt
      const last = portalSessions.filter((s) => s.portalAccountId === p.id).slice(-1)[0]
      p.lastLoginIp = last ? last.ipAddress : null
      p.knownDevices = devices.filter((d) => d.credentialId === c.id && d.status === 'ACTIVE').length
    }
  }

  // ---------------- password resets ----------------
  const resets = [
    ['user_013', 'SELF_SERVICE', null, at('2026-10-18', '16:55'), 'USED', at('2026-10-18', '17:05')],
    [
      'portal_account_011',
      'SELF_SERVICE',
      null,
      at('2026-09-30', '01:10'),
      'USED',
      at('2026-09-30', '01:16'),
    ],
    ['user_021', 'SELF_SERVICE', null, at('2026-10-10', '14:00'), 'EXPIRED', null],
    ['portal_account_024', 'SELF_SERVICE', null, at('2026-10-20', '15:50'), 'PENDING', null],
    ['user_043', 'ADMIN_INITIATED', 'user_040', at('2026-10-19', '15:00'), 'PENDING', null],
    ['user_061', 'SELF_SERVICE', null, at('2026-10-02', '18:30'), 'SUPERSEDED', null],
    ['user_061', 'SELF_SERVICE', null, at('2026-10-02', '18:34'), 'USED', at('2026-10-02', '18:40')],
  ].map(([sid, type, by, req, status, used], i) => {
    const c = C(sid)
    if (used) {
      c.passwordUpdatedAt = used
      c.updatedAt = used > c.updatedAt ? used : c.updatedAt
    }
    if (type === 'ADMIN_INITIATED') {
      c.mustChangePassword = true
      c.updatedAt = req
    }
    return {
      id: `password_reset_${String(i + 1).padStart(3, '0')}`,
      credentialId: c.id,
      subjectType: c.subjectType,
      subjectId: c.subjectId,
      tenantId: c.tenantId,
      requestType: type,
      requestedByUserId: by,
      deliveryChannel: 'EMAIL',
      destinationMasked: maskEmail(c.loginEmail),
      tokenHash: `sha256:${sha256(`reset:${i}`)}`,
      status,
      requestedAt: req,
      expiresAt: addMinutes(req, type === 'ADMIN_INITIATED' ? 72 * 60 : 60),
      usedAt: used,
      requestIp: ip(90 + i, 3),
    }
  })
  for (const c of creds.filter((x) => x.passwordUpdatedAt)) {
    const p = policies.find((x) => x.id === c.authPolicyId)
    c.passwordExpiresAt = p.passwordPolicy.maxAgeDays
      ? addDays(c.passwordUpdatedAt, p.passwordPolicy.maxAgeDays)
      : null
  }
  for (const c of creds) {
    if (c.lastLoginAt && c.lastLoginAt > c.updatedAt && c.status !== 'LOCKED') c.updatedAt = c.lastLoginAt
    if (c.lastFailedLoginAt && c.lastFailedLoginAt > c.updatedAt) c.updatedAt = c.lastFailedLoginAt
    if (c.disabledAt && c.disabledAt > c.updatedAt) c.updatedAt = c.disabledAt
  }

  // ---------------- email verifications ----------------
  const verifs = []
  for (const c of creds) {
    const mk = (sentAt, status, verifiedAt, ttlDays) =>
      verifs.push({
        id: `email_verification_${String(verifs.length + 1).padStart(3, '0')}`,
        credentialId: c.id,
        subjectType: c.subjectType,
        subjectId: c.subjectId,
        tenantId: c.tenantId,
        email: c.loginEmail,
        purpose: c.subjectType === 'USER' ? 'ACCOUNT_INVITE' : 'PORTAL_INVITE',
        tokenHash: `sha256:${sha256(`verify:${c.id}:${sentAt}`)}`,
        status,
        sentAt,
        expiresAt: addDays(sentAt, ttlDays),
        verifiedAt,
      })
    if (c.emailVerified) mk(c.createdAt, 'VERIFIED', c.emailVerifiedAt, 7)
    else if (c.subjectType === 'USER') {
      mk(c.createdAt, 'EXPIRED', null, 7)
      mk(at('2026-10-12', '15:05'), 'PENDING', null, 14)
    } else {
      const inv = all('PortalInvitation').filter((x) => x.portalAccountId === c.subjectId)
      for (const v of inv)
        mk(v.sentAt, Date.parse(v.expiresAt) > Date.parse(SNAPSHOT) ? 'PENDING' : 'EXPIRED', null, 7)
    }
  }

  // external identities (SSO links)
  const ext = Object.entries(SSO_USERS).map(([uid, cfg], i) => {
    const u = users.find((x) => x.id === uid)
    const lastSso = attempts
      .filter((a) => a.subjectId === uid && a.outcome === 'SUCCESS' && a.authMethod.startsWith('SSO'))
      .slice(-1)[0]
    return {
      id: `external_identity_${String(i + 1).padStart(3, '0')}`,
      credentialId: C(uid).id,
      userId: uid,
      tenantId: u.tenantId,
      ssoConfigurationId: cfg,
      providerSubject: `mock-idp-sub-${sha256(uid).slice(0, 10)}`,
      emailAtProvider: u.email,
      linkedAt: at(addDays(sso.find((s) => s.id === cfg).createdAt.slice(0, 10), 2 + i), '15:00'),
      lastUsedAt: lastSso ? lastSso.attemptedAt : null,
    }
  })

  // ---------------- access token claims ----------------
  const permKey = new Map(perms.map((p) => [p.id, p.key]))
  const effective = (roleIds) => {
    const allow = new Set()
    const deny = new Set()
    for (const rp of rolePerms.filter((x) => roleIds.includes(x.roleId)))
      (rp.effect === 'ALLOW' ? allow : deny).add(permKey.get(rp.permissionId))
    return { permissions: [...allow].filter((x) => !deny.has(x)).sort(), deniedPermissions: [...deny].sort() }
  }
  const claims = []
  for (const c of creds.filter((x) => x.status === 'ACTIVE')) {
    const mySessions = (
      c.subjectType === 'USER'
        ? sessions.filter((s) => s.userId === c.subjectId)
        : portalSessions.filter((s) => s.portalAccountId === c.subjectId)
    ).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    const active = mySessions.filter((s) => s.status === 'ACTIVE').slice(-1)[0]
    const sess = active || mySessions.slice(-1)[0] || null
    const tenant = c.tenantId ? tenants.find((t) => t.id === c.tenantId) : null
    let base
    if (c.subjectType === 'USER') {
      const u = users.find((x) => x.id === c.subjectId)
      const role = roles.find((r) => r.id === u.roleId)
      base = {
        name: u.fullName,
        roleIds: [u.roleId],
        scope: role.scope,
        resellerId: u.resellerId,
        licenseType: u.licenseType,
        teamIds: memberships.filter((m) => m.userId === u.id).map((m) => m.teamId),
        portalGrants: [],
        landingRoute:
          tenant && tenant.status === 'SUSPENDED' ? '/billing/payment-required' : LANDING[u.roleId],
      }
    } else {
      const p = portals.find((x) => x.id === c.subjectId)
      const g = grants.filter((x) => x.portalAccountId === p.id && x.status !== 'REVOKED')
      const roleIds = [...new Set(g.map((x) => x.roleId))].sort()
      base = {
        name:
          p.subjectType === 'CONTACT'
            ? contacts.find((x) => x.id === p.subjectId).fullName
            : partners.find((x) => x.id === p.subjectId).fullName,
        roleIds,
        scope: 'PORTAL',
        resellerId: tenant.resellerId,
        licenseType: null,
        teamIds: [],
        portalGrants: g.map((x) => ({
          grantId: x.id,
          resourceType: x.resourceType,
          resourceId: x.resourceId,
          personType: x.personType,
          personId: x.personId,
          roleId: x.roleId,
          access: x.status,
        })),
        landingRoute: LANDING[roleIds[0]],
      }
    }
    const iat = active ? addMinutes(SNAPSHOT, -5) : sess ? sess.startedAt : c.createdAt
    const exp = addMinutes(iat, 15)
    const amr = !sess
      ? ['pwd']
      : sess.authMethod !== 'PASSWORD'
        ? ['sso']
        : sess.mfaMethod === 'NONE'
          ? ['pwd']
          : ['pwd', 'otp']
    const eff = effective(base.roleIds)
    const cl = {
      id: `token_claims_${String(claims.length + 1).padStart(3, '0')}`,
      credentialId: c.id,
      subjectType: c.subjectType,
      subjectId: c.subjectId,
      tenantId: c.tenantId,
      sessionType: sess ? (c.subjectType === 'USER' ? 'USER_SESSION' : 'PORTAL_SESSION') : null,
      sessionId: sess ? sess.id : null,
      tokenState: active ? 'VALID' : 'EXPIRED_TEMPLATE',
      claims: {
        iss: 'https://auth.crm-platform.example.com',
        aud: c.subjectType === 'USER' ? 'crm-app' : 'crm-portal',
        sub: c.subjectId,
        typ: c.subjectType,
        email: c.loginEmail,
        name: base.name,
        tid: c.tenantId,
        tenantStatus: tenant ? tenant.status : null,
        rid: base.resellerId,
        roles: base.roleIds,
        scope: base.scope,
        license: base.licenseType,
        teams: base.teamIds,
        amr,
        sid: sess ? sess.id : null,
        iat: Math.floor(Date.parse(iat) / 1000),
        exp: Math.floor(Date.parse(exp) / 1000),
        restrictedMode: tenant && tenant.status === 'SUSPENDED' ? 'BILLING_ONLY' : null,
        mustChangePassword: c.mustChangePassword,
      },
      permissions: eff.permissions,
      deniedPermissions: eff.deniedPermissions,
      portalGrants: base.portalGrants,
      landingRoute: base.landingRoute,
      issuedAt: iat,
      expiresAt: exp,
    }
    cl.exampleBearerToken = `mock.${b64url({ sub: cl.claims.sub, tid: cl.claims.tid, roles: cl.claims.roles, sid: cl.claims.sid, exp: cl.claims.exp })}.unsigned`
    claims.push(cl)
  }

  // ---------------- emit ----------------
  table(
    {
      path: '27-authentication/auth-policies.json',
      module: 'Authentication',
      entity: 'AuthPolicy',
      description:
        'Password, lockout, MFA, session and token policies: one platform default (super admin / reseller staff) plus internal-user and portal policies per tenant, derived from tenant-settings security values.',
      fk: {
        tenantId: 'Tenant?^',
        tenantSettingId: 'TenantSetting?',
        ssoConfigurationId: 'SsoConfiguration?',
      },
      enums: { scope: ['PLATFORM', 'TENANT'], audience: ['INTERNAL_USERS', 'PORTAL_ACCOUNTS'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '1.1 Enterprise Security (MFA, session logging, IP restrictions)',
        '6.3 1. Access Controls (MFA, session management)',
        '1.2 Tier A MFA for admins',
      ],
      notes: 'Numeric values (lengths, attempts, timeouts, TTLs) are assumptions.',
    },
    policies,
  )
  table(
    {
      path: '27-authentication/auth-credentials.json',
      module: 'Authentication',
      entity: 'AuthCredential',
      description: `Login credential per internal user and per portal account. passwordHash = mock salted SHA-256 of the shared demo password "${DEMO_PASSWORD}" (see README). PENDING_ACTIVATION accounts have no password yet; LOCKED is a temporary lockout after failed attempts.`,
      fk: { tenantId: 'Tenant?^', authPolicyId: 'AuthPolicy^' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
      ],
      enums: {
        subjectType: ['USER', 'PORTAL_ACCOUNT'],
        status: ['ACTIVE', 'PENDING_ACTIVATION', 'LOCKED', 'DISABLED'],
        authMethods: ['PASSWORD', 'SSO_OIDC', 'SSO_SAML'],
        lockReason: ['TOO_MANY_FAILED_ATTEMPTS', null],
        disabledReason: ['USER_DEACTIVATED', 'RESELLER_SUSPENDED', 'PORTAL_ACCESS_REVOKED', null],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['1.1 Enterprise Security', '6.3 1. Access Controls', '1.4 Partner portal access revoke'],
    },
    creds,
  )
  table(
    {
      path: '27-authentication/mfa-factors.json',
      module: 'Authentication',
      entity: 'MfaFactor',
      description:
        'Enrolled MFA factors (TOTP, SMS OTP, email OTP, recovery codes). Every credential with mfaEnabled has exactly one ACTIVE primary factor. Secrets are vault references only.',
      fk: { credentialId: 'AuthCredential^', tenantId: 'Tenant?' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
      ],
      enums: {
        method: ['TOTP', 'SMS_OTP', 'EMAIL_OTP', 'RECOVERY_CODES'],
        status: ['ACTIVE', 'PENDING_VERIFICATION', 'REVOKED'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['1.1 MFA', '6.3 1. Multi-factor authentication'],
    },
    factors,
  )
  table(
    {
      path: '27-authentication/mfa-challenges.json',
      module: 'Authentication',
      entity: 'MfaChallenge',
      description:
        'MFA challenges for login, step-up (e.g. before admin impersonation) and factor enrollment.',
      fk: { credentialId: 'AuthCredential^', factorId: 'MfaFactor^', tenantId: 'Tenant?' },
      poly: [{ type: 'relatedEntityType', id: 'relatedEntityId', nullable: true }],
      enums: {
        purpose: ['LOGIN', 'STEP_UP', 'FACTOR_ENROLLMENT'],
        method: ['TOTP', 'SMS_OTP', 'EMAIL_OTP', 'RECOVERY_CODES'],
        status: ['PENDING', 'PASSED', 'FAILED', 'EXPIRED'],
      },
      appendOnly: true,
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['1.1 MFA', '1.1 Admin Impersonation'],
    },
    challenges,
  )
  table(
    {
      path: '27-authentication/trusted-devices.json',
      module: 'Authentication',
      entity: 'TrustedDevice',
      description:
        'Devices seen per credential (device/IP tracking). Mobile app devices are remembered for 30 days (MFA remember-device); one device was revoked after being reported lost.',
      fk: { credentialId: 'AuthCredential^', tenantId: 'Tenant?' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
      ],
      enums: { deviceType: ['WEB', 'MOBILE_IOS', 'MOBILE_ANDROID'], status: ['ACTIVE', 'REVOKED'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['6.3 1. Device/IP tracking', '1.1 session logging'],
    },
    devices,
  )
  table(
    {
      path: '27-authentication/portal-sessions.json',
      module: 'Authentication',
      entity: 'PortalSession',
      description:
        'Portal (borrower / buyer / seller / partner) login sessions with 20-minute idle timeout. Internal-user sessions live in 04-users-roles-permissions/user-sessions.json.',
      fk: { portalAccountId: 'PortalAccount^', tenantId: 'Tenant^', trustedDeviceId: 'TrustedDevice' },
      enums: {
        device: ['WEB', 'MOBILE_IOS', 'MOBILE_ANDROID'],
        authMethod: ['PASSWORD'],
        mfaMethod: ['TOTP', 'SMS_OTP', 'NONE'],
        status: ['ACTIVE', 'ENDED', 'EXPIRED', 'FORCED_LOGOUT'],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.3 1. Session management'],
    },
    portalSessions,
  )
  table(
    {
      path: '27-authentication/login-attempts.json',
      module: 'Authentication',
      entity: 'LoginAttempt',
      description:
        'Every sign-in attempt (success, failure, lockout, MFA pending) with reason, device, IP, MFA challenge and resulting session. Matches access-logs.json where an access-log row exists.',
      fk: {
        credentialId: 'AuthCredential?',
        tenantId: 'Tenant?',
        mfaChallengeId: 'MfaChallenge?^',
        trustedDeviceId: 'TrustedDevice?',
        accessLogId: 'AccessLog?',
      },
      poly: [
        {
          type: 'subjectType',
          id: 'subjectId',
          nullable: true,
          typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' },
        },
        { type: 'sessionType', id: 'sessionId', nullable: true },
      ],
      enums: {
        authMethod: ['PASSWORD', 'SSO_OIDC', 'SSO_SAML'],
        outcome: ['SUCCESS', 'FAILED', 'LOCKED_OUT', 'MFA_PENDING'],
        failureReason: [
          'INVALID_PASSWORD',
          'MFA_FAILED',
          'ACCOUNT_LOCKED',
          'ACCOUNT_DISABLED',
          'ACCOUNT_NOT_ACTIVATED',
          'IP_NOT_ALLOWED',
          'UNKNOWN_ACCOUNT',
          null,
        ],
      },
      appendOnly: true,
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '1.1 Enterprise Security - session logging, IP-based access restrictions',
        '6.3 1. Access Controls',
      ],
    },
    attempts,
  )
  table(
    {
      path: '27-authentication/refresh-tokens.json',
      module: 'Authentication',
      entity: 'RefreshToken',
      description:
        'Refresh tokens per session (hash only), with rotation chains, logout / admin revocation and expiry. Each ACTIVE session has exactly one ACTIVE token.',
      fk: { credentialId: 'AuthCredential^', tenantId: 'Tenant?', rotatedFromTokenId: 'RefreshToken?' },
      poly: [{ type: 'sessionType', id: 'sessionId' }],
      enums: {
        status: ['ACTIVE', 'ROTATED', 'REVOKED', 'EXPIRED'],
        revokedReason: ['ROTATED', 'USER_LOGOUT', 'ADMIN_FORCED_LOGOUT', null],
      },
      sourceType: 'INFERRED',
      pdfRefs: ['1.1 session logging', '6.3 1. Session management'],
    },
    tokens,
  )
  table(
    {
      path: '27-authentication/password-reset-requests.json',
      module: 'Authentication',
      entity: 'PasswordResetRequest',
      description:
        'Self-service and admin-initiated password resets (token hash only) with used / pending / expired / superseded states.',
      fk: { credentialId: 'AuthCredential^', tenantId: 'Tenant?', requestedByUserId: 'User?' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
      ],
      enums: {
        requestType: ['SELF_SERVICE', 'ADMIN_INITIATED'],
        status: ['PENDING', 'USED', 'EXPIRED', 'SUPERSEDED'],
      },
      appendOnly: true,
      sourceType: 'INFERRED',
      pdfRefs: ['1.2 Tier C user management'],
    },
    resets,
  )
  table(
    {
      path: '27-authentication/email-verifications.json',
      module: 'Authentication',
      entity: 'EmailVerification',
      description:
        'Invite / email-verification tokens per credential (verified, pending, expired). Portal ones mirror portal-invitations.json.',
      fk: { credentialId: 'AuthCredential^', tenantId: 'Tenant?' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
      ],
      enums: { purpose: ['ACCOUNT_INVITE', 'PORTAL_INVITE'], status: ['PENDING', 'VERIFIED', 'EXPIRED'] },
      appendOnly: true,
      sourceType: 'INFERRED',
      pdfRefs: ['6.2 Access is activated via the customer or LO'],
    },
    verifs,
  )
  table(
    {
      path: '27-authentication/external-identities.json',
      module: 'Authentication',
      entity: 'ExternalIdentity',
      description: 'Links between internal users and SSO identity-provider subjects (INFERRED).',
      fk: {
        credentialId: 'AuthCredential1^',
        userId: 'User^',
        tenantId: 'Tenant^',
        ssoConfigurationId: 'SsoConfiguration^',
      },
      sourceType: 'INFERRED',
      pdfRefs: ['1.1 Enterprise Security (inferred SSO extension)'],
    },
    ext,
  )
  table(
    {
      path: '27-authentication/access-token-claims.json',
      module: 'Authentication',
      entity: 'AccessTokenClaims',
      description:
        'Decoded access-token payload per ACTIVE credential: tenant, roles, teams, effective permission keys (ALLOW minus DENY), portal grants, MFA amr, session and landing route - ready for frontend auth context and route guards. exampleBearerToken is an unsigned mock string, not a real JWT.',
      fk: { credentialId: 'AuthCredential1^', tenantId: 'Tenant?^' },
      poly: [
        { type: 'subjectType', id: 'subjectId', typeMap: { USER: 'User', PORTAL_ACCOUNT: 'PortalAccount' } },
        { type: 'sessionType', id: 'sessionId', nullable: true },
      ],
      enums: { tokenState: ['VALID', 'EXPIRED_TEMPLATE'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '1.1 RBAC enforced at API middleware and UI conditional rendering',
        '1.1 Data Scoping (tenant_id, team_id)',
      ],
    },
    claims,
  )

  // audit + notifications
  audit({
    tenantId: 'tenant_002',
    actorType: 'SYSTEM',
    action: 'ACCOUNT_LOCKED',
    entityType: 'AUTH_CREDENTIAL',
    entityId: locked.id,
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'LOCKED' }],
    occurredAt: locked.lastFailedLoginAt,
    category: 'SECURITY',
  })
  for (const r of resets.filter((x) => x.status === 'USED'))
    audit({
      tenantId: r.tenantId,
      actorType: r.subjectType === 'USER' ? 'USER' : 'PORTAL_ACCOUNT',
      actorUserId: r.subjectType === 'USER' ? r.subjectId : null,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'AUTH_CREDENTIAL',
      entityId: r.credentialId,
      changes: [{ field: 'passwordUpdatedAt', oldValue: null, newValue: r.usedAt }],
      occurredAt: r.usedAt,
      category: 'SECURITY',
    })
  const adminReset = resets.find((r) => r.requestType === 'ADMIN_INITIATED')
  audit({
    tenantId: adminReset.tenantId,
    actorUserId: adminReset.requestedByUserId,
    action: 'PASSWORD_RESET_INITIATED',
    entityType: 'AUTH_CREDENTIAL',
    entityId: adminReset.credentialId,
    changes: [{ field: 'mustChangePassword', oldValue: false, newValue: true }],
    occurredAt: adminReset.requestedAt,
    category: 'SECURITY',
  })
  const rev = factors.find((f) => f.status === 'REVOKED')
  audit({
    tenantId: rev.tenantId,
    actorUserId: rev.subjectId,
    action: 'MFA_FACTOR_REVOKED',
    entityType: 'MFA_FACTOR',
    entityId: rev.id,
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'REVOKED' }],
    occurredAt: rev.revokedAt,
    category: 'SECURITY',
  })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_010',
    action: 'TRUSTED_DEVICE_REVOKED',
    entityType: 'TRUSTED_DEVICE',
    entityId: dv.id,
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'REVOKED' }],
    occurredAt: dv.revokedAt,
    category: 'SECURITY',
  })
  for (const s of sso)
    audit({
      tenantId: s.tenantId,
      actorUserId: s.configuredByUserId,
      action: 'SSO_CONFIGURATION_UPDATED',
      entityType: 'SSO_CONFIGURATION',
      entityId: s.id,
      changes: [{ field: 'status', oldValue: null, newValue: s.status }],
      occurredAt: s.updatedAt,
      category: 'CONFIGURATION',
    })
  notify({
    tenantId: 'tenant_002',
    recipientType: 'PORTAL_ACCOUNT',
    recipientId: 'portal_account_024',
    channel: 'EMAIL',
    priority: 'HIGH',
    type: 'ACCOUNT_LOCKED',
    title: 'Your portal account is temporarily locked',
    body: 'Too many failed sign-in attempts. Try again in 30 minutes or reset your password.',
    sourceEntityType: 'AUTH_CREDENTIAL',
    sourceEntityId: locked.id,
    createdAt: addMinutes(locked.lastFailedLoginAt, 1),
    status: 'SENT',
  })
  notify({
    tenantId: 'tenant_001',
    recipientId: 'user_012',
    channel: 'EMAIL',
    priority: 'HIGH',
    type: 'NEW_DEVICE_SIGN_IN',
    title: 'New sign-in to your account',
    body: 'We noticed a sign-in from a new browser. If this was not you, reset your password.',
    sourceEntityType: 'AUTH_CREDENTIAL',
    sourceEntityId: C('user_012').id,
    createdAt: at('2026-10-20', '13:03'),
    readAt: at('2026-10-20', '13:20'),
  })
  notify({
    tenantId: 'tenant_004',
    recipientId: 'user_043',
    channel: 'EMAIL',
    priority: 'NORMAL',
    type: 'PASSWORD_RESET_REQUESTED',
    title: 'Your admin reset your password',
    body: 'Use the link in this email to set a new password within 72 hours.',
    sourceEntityType: 'PASSWORD_RESET',
    sourceEntityId: adminReset.id,
    createdAt: addMinutes(adminReset.requestedAt, 1),
    status: 'SENT',
  })
}
