// Module 14: customer & partner portals
import { table, all, at, addDays, addMinutes, addHours, ip, mail } from '../lib/ctx.mjs'
import { audit, notify } from '../lib/collectors.mjs'

export const portalAccountByContact = new Map()
export const portalAccountByPartner = new Map()

export function run() {
  const leads = all('Lead')
  const contacts = all('Contact')
  const loans = all('MortgageLoan')
  const borrowers = all('Borrower')
  const coBorrowers = all('CoBorrower')
  const buyers = all('Buyer')
  const sellers = all('Seller')
  const coClients = all('CoClient')
  const partners = all('ReferralPartner')
  const docs = all('LoanDocument')
  const offers = all('Offer')
  const consents = all('ConsentRecord')

  const accounts = []
  const grants = []
  const wl = { tenant_002: 'wl_config_004', tenant_005: 'wl_config_005' }
  const ensureAccount = (
    tenantId,
    subjectType,
    subjectId,
    email,
    invitedBy,
    invitedAt,
    status = 'ACTIVE',
  ) => {
    const map = subjectType === 'CONTACT' ? portalAccountByContact : portalAccountByPartner
    if (map.has(subjectId)) return map.get(subjectId)
    const id = `portal_account_${String(accounts.length + 1).padStart(3, '0')}`
    const n = accounts.length
    accounts.push({
      id,
      tenantId,
      subjectType,
      subjectId,
      loginEmail: email,
      status,
      mfaEnabled: status === 'ACTIVE' && n % 3 !== 2,
      invitedByUserId: invitedBy,
      invitedAt,
      activatedAt: status === 'INVITED' ? null : addHours(invitedAt, 5 + (n % 7)),
      lastLoginAt:
        status === 'ACTIVE'
          ? at(
              addDays('2026-10-20', -(n % 6) - (12 + (n % 9) >= 16 && n % 6 === 0 ? 1 : 0)),
              `${String(12 + (n % 9)).padStart(2, '0')}:${String((n * 7) % 60).padStart(2, '0')}`,
            )
          : null,
      lastLoginIp: status === 'ACTIVE' ? ip(n * 11, 2) : null,
      knownDevices: status === 'ACTIVE' ? 1 + (n % 3) : 0,
      whiteLabelConfigId: wl[tenantId] || null,
      sessionTimeoutMinutes: 20,
    })
    map.set(subjectId, id)
    return id
  }
  const grant = (
    accountId,
    tenantId,
    roleId,
    resourceType,
    resourceId,
    personType,
    personId,
    by,
    when,
    status = 'ACTIVE',
  ) =>
    grants.push({
      portalAccountId: accountId,
      tenantId,
      roleId,
      resourceType,
      resourceId,
      personType,
      personId,
      status,
      grantedByUserId: by,
      grantedAt: when,
    })
  const contactEmail = (cid) => contacts.find((c) => c.id === cid).email || `${cid}@example.test`

  // borrowers & co-borrowers
  for (const loan of loans.filter((l) => !['loan_004', 'loan_006', 'loan_007', 'loan_010'].includes(l.id))) {
    const b = borrowers.find((x) => x.id === loan.primaryBorrowerId)
    const when = addHours(loan.createdAt, 2)
    const acc = ensureAccount(
      loan.tenantId,
      'CONTACT',
      b.contactId,
      contactEmail(b.contactId),
      loan.loanOfficerId,
      when,
      loan.id === 'loan_014' ? 'INVITED' : 'ACTIVE',
    )
    grant(
      acc,
      loan.tenantId,
      'role_borrower',
      'MORTGAGE_LOAN',
      loan.id,
      'BORROWER',
      b.id,
      loan.loanOfficerId,
      when,
      loan.closedAt ? 'READ_ONLY' : 'ACTIVE',
    )
    for (const cid of loan.coBorrowerIds.slice(0, loan.id === 'loan_011' ? 1 : 3)) {
      const c = coBorrowers.find((x) => x.id === cid)
      const acc2 = ensureAccount(
        loan.tenantId,
        'CONTACT',
        c.contactId,
        contactEmail(c.contactId),
        loan.loanOfficerId,
        addHours(when, 1),
      )
      grant(
        acc2,
        loan.tenantId,
        'role_co_borrower',
        'MORTGAGE_LOAN',
        loan.id,
        'CO_BORROWER',
        cid,
        loan.loanOfficerId,
        addHours(when, 1),
        loan.closedAt ? 'READ_ONLY' : 'ACTIVE',
      )
    }
  }
  for (const b of buyers) {
    const when = addHours(b.createdAt, 3)
    const acc = ensureAccount(
      b.tenantId,
      'CONTACT',
      b.contactId,
      contactEmail(b.contactId),
      b.agentUserId,
      when,
    )
    grant(
      acc,
      b.tenantId,
      'role_buyer',
      'BUYER',
      b.id,
      'BUYER',
      b.id,
      b.agentUserId,
      when,
      b.status === 'CLOSED' ? 'READ_ONLY' : 'ACTIVE',
    )
  }
  for (const s of sellers) {
    const when = addHours(s.createdAt, 3)
    const acc = ensureAccount(
      s.tenantId,
      'CONTACT',
      s.contactId,
      contactEmail(s.contactId),
      s.agentUserId,
      when,
      s.status === 'PRE_LISTING' ? 'INVITED' : 'ACTIVE',
    )
    grant(acc, s.tenantId, 'role_seller', 'SELLER', s.id, 'SELLER', s.id, s.agentUserId, when)
  }
  for (const cc of coClients) {
    const owner = cc.buyerId
      ? buyers.find((x) => x.id === cc.buyerId)
      : sellers.find((x) => x.id === cc.sellerId)
    const when = addHours(owner.createdAt, 4)
    const acc = ensureAccount(
      cc.tenantId,
      'CONTACT',
      cc.contactId,
      contactEmail(cc.contactId),
      owner.agentUserId,
      when,
    )
    grant(
      acc,
      cc.tenantId,
      cc.clientType === 'CO_BUYER' ? 'role_co_buyer' : 'role_co_seller',
      cc.buyerId ? 'BUYER' : 'SELLER',
      cc.buyerId || cc.sellerId,
      'CO_CLIENT',
      cc.id,
      owner.agentUserId,
      when,
    )
  }
  for (const p of partners) {
    if (p.portalAccessStatus === 'NOT_ACTIVATED') continue
    const acc = ensureAccount(
      p.tenantId,
      'REFERRAL_PARTNER',
      p.id,
      p.email,
      p.createdByUserId,
      addHours(p.createdAt, 1),
      p.portalAccessStatus === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
    )
    grant(
      acc,
      p.tenantId,
      'role_referral_partner',
      'REFERRAL_PARTNER',
      p.id,
      'REFERRAL_PARTNER',
      p.id,
      p.createdByUserId,
      addHours(p.createdAt, 1),
      p.portalAccessStatus === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
    )
  }
  table(
    {
      path: '14-customer-portals/portal-accounts.json',
      module: 'Customer Portals',
      entity: 'PortalAccount',
      description:
        'External portal login identities (borrowers, co-borrowers, buyers, sellers, co-clients, referral partners). One account per person even if they hold several roles.',
      fk: { tenantId: 'Tenant^', invitedByUserId: 'User', whiteLabelConfigId: 'WhiteLabelConfiguration?' },
      poly: [
        {
          type: 'subjectType',
          id: 'subjectId',
          typeMap: { CONTACT: 'Contact', REFERRAL_PARTNER: 'ReferralPartner' },
        },
      ],
      enums: {
        subjectType: ['CONTACT', 'REFERRAL_PARTNER'],
        status: ['INVITED', 'ACTIVE', 'LOCKED', 'REVOKED'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        'Layer 6 Portals',
        '6.3 1. Access Controls (MFA, session management, device/IP tracking)',
        '1.4 Broker / Partner Portal',
      ],
    },
    accounts,
  )
  table(
    {
      path: '14-customer-portals/portal-access.json',
      module: 'Customer Portals',
      entity: 'PortalAccessGrant',
      description:
        'Role-based portal access grants: which portal account can see which loan / buyer file / seller file / partner workspace, in which capacity.',
      fk: { portalAccountId: 'PortalAccount^', tenantId: 'Tenant', roleId: 'Role^', grantedByUserId: 'User' },
      poly: [
        { type: 'resourceType', id: 'resourceId' },
        { type: 'personType', id: 'personId' },
      ],
      enums: {
        resourceType: ['MORTGAGE_LOAN', 'BUYER', 'SELLER', 'REFERRAL_PARTNER'],
        personType: ['BORROWER', 'CO_BORROWER', 'BUYER', 'SELLER', 'CO_CLIENT', 'REFERRAL_PARTNER'],
        status: ['ACTIVE', 'READ_ONLY', 'REVOKED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.3 Role-based visibility (Buyer vs Seller vs Shared access)', '6.1 Borrower Portal'],
    },
    grants.map((g, i) => ({ id: `portal_access_${String(i + 1).padStart(3, '0')}`, ...g })),
  )

  const inv = []
  for (const a of accounts) {
    inv.push({
      portalAccountId: a.id,
      tenantId: a.tenantId,
      invitedByUserId: a.invitedByUserId,
      channel: inv.length % 3 === 0 ? 'SMS' : 'EMAIL',
      status: a.status === 'INVITED' ? 'SENT' : a.status === 'REVOKED' ? 'REVOKED' : 'ACCEPTED',
      sentAt: a.invitedAt,
      expiresAt: addDays(a.invitedAt, 7),
      acceptedAt: a.activatedAt,
      inviteUrl: `https://portal.example.com/mock/invite/${a.id}`,
    })
  }
  const sel = accounts.find((a) => a.status === 'INVITED' && a.subjectType === 'CONTACT')
  inv.push({
    portalAccountId: sel.id,
    tenantId: sel.tenantId,
    invitedByUserId: sel.invitedByUserId,
    channel: 'EMAIL',
    status: 'EXPIRED',
    sentAt: addDays(sel.invitedAt, -8),
    expiresAt: addDays(sel.invitedAt, -1),
    acceptedAt: null,
    inviteUrl: `https://portal.example.com/mock/invite/${sel.id}-old`,
  })
  table(
    {
      path: '14-customer-portals/portal-invitations.json',
      module: 'Customer Portals',
      entity: 'PortalInvitation',
      description: 'Portal invitations sent by LO/Realtor/Admin (activation is via the customer or LO).',
      fk: { portalAccountId: 'PortalAccount^', tenantId: 'Tenant', invitedByUserId: 'User' },
      enums: { channel: ['EMAIL', 'SMS'], status: ['SENT', 'ACCEPTED', 'EXPIRED', 'REVOKED'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['6.2 Access is activated via the customer or LO only'],
    },
    inv
      .sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1))
      .map((x, i) => ({ id: `portal_invite_${String(i + 1).padStart(3, '0')}`, ...x })),
  )

  const docConsent = (pid) =>
    consents.find((c) => c.channel === 'DOC_SHARING' && c.grantedToPartnerId === pid)?.id || null
  table(
    {
      path: '14-customer-portals/loan-partner-access.json',
      module: 'Customer Portals',
      entity: 'LoanPartnerAccess',
      description:
        'Mortgage Referral Partner / Realtor portal controlled visibility per loan: NO_ACCESS, LIMITED_ACCESS_1 (status), LIMITED_ACCESS_2 (+requested docs/pending items), FULL_ACCESS (+upload; sees only own uploads).',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        partnerId: 'ReferralPartner^',
        grantedByUserId: 'User?',
        grantedByBorrowerId: 'Borrower?',
        docSharingConsentId: 'ConsentRecord?',
      },
      enums: {
        accessTier: ['NO_ACCESS', 'LIMITED_ACCESS_1', 'LIMITED_ACCESS_2', 'FULL_ACCESS'],
        activatedBy: ['CUSTOMER', 'LOAN_OFFICER'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '6.2 Mortgage CRM: Referral Partner / Realtor Portal (4 tiers)',
        '6.1 Docs sharing consent logic for Realtor (4-layer access control)',
      ],
    },
    [
      ['loan_003', 'partner_001', 'FULL_ACCESS', 'CUSTOMER'],
      ['loan_005', 'partner_002', 'LIMITED_ACCESS_1', 'LOAN_OFFICER'],
      ['loan_008', 'partner_007', 'LIMITED_ACCESS_2', 'CUSTOMER'],
      ['loan_011', 'partner_007', 'NO_ACCESS', 'LOAN_OFFICER'],
    ].map(([loanId, partnerId, tier, by], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `loan_partner_access_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        partnerId,
        accessTier: tier,
        activatedBy: by,
        grantedByUserId: by === 'LOAN_OFFICER' ? loan.loanOfficerId : null,
        grantedByBorrowerId: by === 'CUSTOMER' ? loan.primaryBorrowerId : null,
        docSharingConsentId:
          ['FULL_ACCESS', 'LIMITED_ACCESS_2'].includes(tier) || loanId === 'loan_005'
            ? docConsent(partnerId)
            : null,
        canViewLoanStatus: tier !== 'NO_ACCESS',
        canViewRequestedDocs: ['LIMITED_ACCESS_2', 'FULL_ACCESS'].includes(tier),
        canUploadDocs: tier === 'FULL_ACCESS',
        visibleDocumentScope: tier === 'FULL_ACCESS' ? 'OWN_UPLOADS_ONLY' : 'NONE',
        updatedAt: at(addDays(loan.createdAt.slice(0, 10), 5 + i), '16:00'),
        revokedAt: tier === 'NO_ACCESS' ? at('2026-07-15', '14:00') : null,
      }
    }),
  )

  // e-signatures
  const doc = (loanId, type) => docs.find((d) => d.loanId === loanId && d.documentType === type).id
  const B = (loanId) => loans.find((l) => l.id === loanId).primaryBorrowerId
  const esDefs = [
    [
      'tenant_001',
      'LOAN_DOCUMENT',
      doc('loan_003', 'CLOSING_DISCLOSURE'),
      'Closing Disclosure - acknowledgment',
      'SENT',
      '2026-10-19',
      [['BORROWER', B('loan_003'), null]],
    ],
    [
      'tenant_001',
      'LOAN_DOCUMENT',
      docs.filter((d) => d.loanId === 'loan_005' && d.documentType === 'CLOSING_DISCLOSURE')[0].id,
      'Closing Disclosure - acknowledgment',
      'COMPLETED',
      '2026-08-10',
      [['BORROWER', B('loan_005'), '2026-08-11']],
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_001',
      'Purchase offer v3',
      'COMPLETED',
      '2026-09-29',
      [
        ['BUYER', 'buyer_001', '2026-09-29'],
        ['CO_CLIENT', 'co_client_001', '2026-09-29'],
      ],
    ],
    [
      'tenant_002',
      'LISTING',
      'listing_002',
      'Exclusive right-to-sell listing agreement',
      'COMPLETED',
      '2026-09-22',
      [['SELLER', 'seller_002', '2026-09-23']],
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_002',
      'Seller acceptance of buyer counter (v3)',
      'COMPLETED',
      '2026-10-04',
      [
        ['SELLER', 'seller_001', '2026-10-04'],
        ['CO_CLIENT', 'co_client_002', '2026-10-04'],
      ],
    ],
    [
      'tenant_004',
      'OFFER',
      'offer_008',
      'Purchase offer v3',
      'COMPLETED',
      '2026-09-24',
      [
        ['BUYER', 'buyer_007', '2026-09-24'],
        ['CO_CLIENT', 'co_client_003', '2026-09-25'],
      ],
    ],
    [
      'tenant_005',
      'LISTING',
      'listing_014',
      'Listing agreement addendum - price adjustment',
      'PARTIALLY_SIGNED',
      '2026-10-16',
      [
        ['SELLER', 'seller_006', '2026-10-16'],
        ['CO_CLIENT', 'co_client_005', null],
      ],
    ],
    [
      'tenant_004',
      'MORTGAGE_LOAN',
      'loan_012',
      'Initial loan disclosures',
      'PARTIALLY_SIGNED',
      '2026-10-01',
      [
        ['BORROWER', B('loan_012'), '2026-10-01'],
        ['CO_BORROWER', loans.find((l) => l.id === 'loan_012').coBorrowerIds[0], null],
      ],
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_013',
      'Purchase offer',
      'COMPLETED',
      '2026-08-30',
      [['BUYER', 'buyer_002', '2026-08-30']],
    ],
    [
      'tenant_002',
      'TRANSACTION',
      'transaction_006',
      'Contract termination & earnest money release',
      'COMPLETED',
      '2026-09-18',
      [['BUYER', 'buyer_002', '2026-09-18']],
    ],
    [
      'tenant_002',
      'LISTING',
      'listing_004',
      'Listing agreement (coming soon)',
      'DECLINED',
      '2026-10-09',
      [['SELLER', 'seller_004', null]],
    ],
  ]
  const signers = []
  const esReqs = esDefs.map(([tenantId, rtype, rid, title, status, sent, sgn], i) => {
    const id = `esign_request_${String(i + 1).padStart(3, '0')}`
    sgn.forEach(([stype, sid, signed], k) =>
      signers.push({
        esignatureRequestId: id,
        tenantId,
        signerType: stype,
        signerId: sid,
        signingOrder: k + 1,
        status: signed ? 'SIGNED' : status === 'DECLINED' ? 'DECLINED' : 'PENDING',
        signedAt: signed ? at(signed, '21:00') : null,
        ipAddress: signed ? ip(i * 5 + k, 2) : null,
      }),
    )
    return {
      id,
      tenantId,
      relatedEntityType: rtype,
      relatedEntityId: rid,
      title,
      provider: 'MOCK_ESIGN',
      status,
      sentAt: at(sent, '16:00'),
      completedAt: status === 'COMPLETED' ? at(sgn[sgn.length - 1][2], '21:00') : null,
      expiresAt: at(addDays(sent, 14), '16:00'),
      sentByUserId: {
        tenant_001: 'user_014',
        tenant_002: 'user_023',
        tenant_004: 'user_043',
        tenant_005: 'user_051',
      }[tenantId],
    }
  })
  // the seller_004 listing agreement was later re-sent and signed
  esReqs[10].declineReason = 'Seller requested commission terms edit; replaced by a new envelope'
  for (const r of esReqs) if (!r.declineReason) r.declineReason = null
  table(
    {
      path: '14-customer-portals/esignature-requests.json',
      module: 'Customer Portals',
      entity: 'EsignatureRequest',
      description:
        'Electronic signature envelopes for loan documents, disclosures, offers, listing agreements and transaction documents.',
      fk: { tenantId: 'Tenant^', sentByUserId: 'User' },
      poly: [{ type: 'relatedEntityType', id: 'relatedEntityId' }],
      enums: {
        status: ['DRAFT', 'SENT', 'PARTIALLY_SIGNED', 'COMPLETED', 'DECLINED', 'EXPIRED'],
        relatedEntityType: ['LOAN_DOCUMENT', 'OFFER', 'LISTING', 'MORTGAGE_LOAN', 'TRANSACTION'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '6.1 Electronic signatures',
        '6.3 2.4 Digital signing integration',
        '6.3 4.3 eSignature integration',
        '1.2 Tier A add-on e-signature',
      ],
    },
    esReqs,
  )
  table(
    {
      path: '14-customer-portals/esignature-signers.json',
      module: 'Customer Portals',
      entity: 'EsignatureSigner',
      description: 'Signers per e-signature envelope with signing order and status.',
      fk: { esignatureRequestId: 'EsignatureRequest^', tenantId: 'Tenant' },
      poly: [{ type: 'signerType', id: 'signerId' }],
      enums: {
        signerType: ['BORROWER', 'CO_BORROWER', 'BUYER', 'SELLER', 'CO_CLIENT'],
        status: ['PENDING', 'SIGNED', 'DECLINED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.1 Electronic signatures'],
    },
    signers.map((s, i) => ({ id: `esign_signer_${String(i + 1).padStart(3, '0')}`, ...s })),
  )

  // screen share
  const scConsent = (lid) => {
    const l = leads.find((x) => x.id === lid)
    return consents.find((c) => c.contactId === l.contactId && c.channel === 'SCREEN_CONTROL')?.id || null
  }
  const accOfLead = (lid) => portalAccountByContact.get(leads.find((x) => x.id === lid).contactId)
  table(
    {
      path: '14-customer-portals/screen-share-sessions.json',
      module: 'Customer Portals',
      entity: 'ScreenShareSession',
      description:
        'Customer-requested screen sharing and screen control sessions from the portal (control requires additional permission/consent).',
      fk: {
        tenantId: 'Tenant^',
        portalAccountId: 'PortalAccount^',
        hostUserId: 'User^',
        consentRecordId: 'ConsentRecord?',
      },
      poly: [{ type: 'contextType', id: 'contextId' }],
      enums: {
        permissionLevel: ['VIEW_ONLY', 'CONTROL'],
        status: ['REQUESTED', 'ACTIVE', 'COMPLETED', 'DECLINED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.5 Customer-requested screen sharing and screen control', '6.1', '6.3 4.1'],
    },
    [
      [
        'tenant_001',
        accOfLead('lead_003'),
        'user_013',
        'MORTGAGE_LOAN',
        'loan_003',
        'CONTROL',
        'COMPLETED',
        '2026-10-14T16:00:00Z',
        18,
        scConsent('lead_003'),
      ],
      [
        'tenant_002',
        accOfLead('lead_025'),
        'user_022',
        'BUYER',
        'buyer_002',
        'VIEW_ONLY',
        'COMPLETED',
        '2026-10-13T16:00:00Z',
        12,
        scConsent('lead_025'),
      ],
      [
        'tenant_004',
        accOfLead('lead_042'),
        'user_041',
        'MORTGAGE_LOAN',
        'loan_012',
        'CONTROL',
        'DECLINED',
        '2026-10-19T15:00:00Z',
        null,
        null,
      ],
      [
        'tenant_001',
        accOfLead('lead_001'),
        'user_014',
        'MORTGAGE_LOAN',
        'loan_001',
        'VIEW_ONLY',
        'REQUESTED',
        '2026-10-20T15:40:00Z',
        null,
        null,
      ],
    ].map(([tenantId, acc, host, ctype, cid, level, status, start, mins, consent], i) => ({
      id: `screen_share_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      portalAccountId: acc,
      hostUserId: host,
      contextType: ctype,
      contextId: cid,
      permissionLevel: level,
      controlPermissionGranted: level === 'CONTROL' && status === 'COMPLETED',
      consentRecordId: consent,
      status,
      requestedAt: start,
      startedAt: status === 'COMPLETED' ? addMinutes(start, 2) : null,
      endedAt: mins ? addMinutes(start, mins) : null,
      declineReason:
        status === 'DECLINED' ? 'Screen control add-on not active for tenant (trial not started)' : null,
    })),
  )

  // portal activities
  const acts = []
  const borrowerAcc = (bid) => {
    const b = borrowers.find((x) => x.id === bid) || coBorrowers.find((x) => x.id === bid)
    return b ? portalAccountByContact.get(b.contactId) : null
  }
  for (const d of docs.filter((x) => x.uploadChannel === 'BORROWER_PORTAL')) {
    const acc = borrowerAcc(d.uploadedById)
    if (!acc) continue
    acts.push({
      portalAccountId: acc,
      tenantId: d.tenantId,
      action: 'UPLOAD_DOCUMENT',
      resourceType: 'LOAN_DOCUMENT',
      resourceId: d.id,
      occurredAt: d.uploadedAt,
    })
  }
  for (const a of accounts.filter((x) => x.lastLoginAt))
    acts.push({
      portalAccountId: a.id,
      tenantId: a.tenantId,
      action: 'LOGIN',
      resourceType: null,
      resourceId: null,
      occurredAt: a.lastLoginAt,
    })
  for (const g of grants
    .filter((x) => x.resourceType === 'MORTGAGE_LOAN' && x.status !== 'REVOKED')
    .slice(0, 8))
    acts.push({
      portalAccountId: g.portalAccountId,
      tenantId: g.tenantId,
      action: 'VIEW_LOAN_STATUS',
      resourceType: 'MORTGAGE_LOAN',
      resourceId: g.resourceId,
      occurredAt: addMinutes(accounts.find((a) => a.id === g.portalAccountId).lastLoginAt || g.grantedAt, 1),
    })
  const bAcc = (bid) => portalAccountByContact.get(buyers.find((b) => b.id === bid).contactId)
  const sAcc = (sid) => portalAccountByContact.get(sellers.find((s) => s.id === sid).contactId)
  acts.push({
    portalAccountId: bAcc('buyer_002'),
    tenantId: 'tenant_002',
    action: 'SAVE_PROPERTY',
    resourceType: 'PROPERTY',
    resourceId: 'property_008',
    occurredAt: at('2026-10-11', '02:15'),
  })
  acts.push({
    portalAccountId: bAcc('buyer_002'),
    tenantId: 'tenant_002',
    action: 'REQUEST_SHOWING',
    resourceType: 'SHOWING',
    resourceId: 'showing_005',
    occurredAt: at('2026-10-15', '20:30'),
  })
  acts.push({
    portalAccountId: bAcc('buyer_002'),
    tenantId: 'tenant_002',
    action: 'VIEW_OFFER',
    resourceType: 'OFFER',
    resourceId: 'offer_010',
    occurredAt: at('2026-10-19', '23:10'),
  })
  acts.push({
    portalAccountId: bAcc('buyer_001'),
    tenantId: 'tenant_002',
    action: 'RESPOND_OFFER',
    resourceType: 'OFFER',
    resourceId: 'offer_001',
    occurredAt: at('2026-09-29', '15:25'),
  })
  acts.push({
    portalAccountId: sAcc('seller_002'),
    tenantId: 'tenant_002',
    action: 'COMPARE_OFFERS',
    resourceType: 'OFFER',
    resourceId: 'offer_012',
    occurredAt: at('2026-10-18', '01:00'),
  })
  acts.push({
    portalAccountId: sAcc('seller_002'),
    tenantId: 'tenant_002',
    action: 'VIEW_LISTING_DASHBOARD',
    resourceType: 'LISTING',
    resourceId: 'listing_002',
    occurredAt: at('2026-10-19', '15:00'),
  })
  acts.push({
    portalAccountId: sAcc('seller_001'),
    tenantId: 'tenant_002',
    action: 'SIGN_DOCUMENT',
    resourceType: 'ESIGNATURE_REQUEST',
    resourceId: 'esign_request_005',
    occurredAt: at('2026-10-04', '21:00'),
  })
  acts.push({
    portalAccountId: portalAccountByPartner.get('partner_001'),
    tenantId: 'tenant_001',
    action: 'SUBMIT_LEAD',
    resourceType: 'LEAD',
    resourceId: 'lead_003',
    occurredAt: leads.find((l) => l.id === 'lead_003').createdAt,
  })
  acts.push({
    portalAccountId: portalAccountByPartner.get('partner_001'),
    tenantId: 'tenant_001',
    action: 'VIEW_LOAN_STATUS',
    resourceType: 'MORTGAGE_LOAN',
    resourceId: 'loan_003',
    occurredAt: at('2026-10-17', '18:00'),
  })
  acts.push({
    portalAccountId: portalAccountByPartner.get('partner_007'),
    tenantId: 'tenant_003',
    action: 'VIEW_LOAN_STATUS',
    resourceType: 'MORTGAGE_LOAN',
    resourceId: 'loan_008',
    occurredAt: at('2026-10-18', '18:00'),
  })
  acts.push({
    portalAccountId: portalAccountByPartner.get('partner_004'),
    tenantId: 'tenant_001',
    action: 'LOGIN_BLOCKED',
    resourceType: null,
    resourceId: null,
    occurredAt: at('2026-09-14', '15:00'),
  })
  acts.push({
    portalAccountId: accOfLead('lead_003'),
    tenantId: 'tenant_001',
    action: 'START_SCREEN_SHARE',
    resourceType: 'SCREEN_SHARE',
    resourceId: 'screen_share_001',
    occurredAt: at('2026-10-14', '16:00'),
  })
  table(
    {
      path: '14-customer-portals/portal-activities.json',
      module: 'Customer Portals',
      entity: 'PortalActivity',
      description:
        'Audit trail of portal interactions (logins, uploads, status views, offer responses, partner lead submissions, screen share).',
      fk: { portalAccountId: 'PortalAccount^', tenantId: 'Tenant' },
      poly: [{ type: 'resourceType', id: 'resourceId', nullable: true }],
      enums: {
        action: [
          'LOGIN',
          'LOGIN_BLOCKED',
          'UPLOAD_DOCUMENT',
          'VIEW_LOAN_STATUS',
          'SAVE_PROPERTY',
          'REQUEST_SHOWING',
          'VIEW_OFFER',
          'RESPOND_OFFER',
          'COMPARE_OFFERS',
          'VIEW_LISTING_DASHBOARD',
          'SIGN_DOCUMENT',
          'SUBMIT_LEAD',
          'START_SCREEN_SHARE',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['6.3 All portal interactions must be logged for audit and compliance'],
    },
    acts
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      .map((x, i) => ({
        id: `portal_activity_${String(i + 1).padStart(3, '0')}`,
        ...x,
        ipAddress: ip(i * 3, 2),
        device: i % 3 ? 'MOBILE' : 'WEB',
      })),
  )

  // in-portal messaging hub
  const msgs = [
    [
      'tenant_001',
      'MORTGAGE_LOAN',
      'loan_001',
      'PORTAL_ACCOUNT',
      accOfLead('lead_001'),
      'I uploaded a new pay stub - is that the one you need?',
      '2026-10-19T22:20:00Z',
    ],
    [
      'tenant_001',
      'MORTGAGE_LOAN',
      'loan_001',
      'USER',
      'user_014',
      'Yes, received - reviewing it now. Thank you!',
      '2026-10-20T13:05:00Z',
    ],
    [
      'tenant_001',
      'LOAN_DOCUMENT',
      docs.find(
        (d) => d.loanId === 'loan_003' && d.documentType === 'CLOSING_DISCLOSURE' && d.status === 'UPLOADED',
      ).id,
      'USER',
      'user_013',
      'Your Closing Disclosure is ready to review and acknowledge.',
      '2026-10-19T16:05:00Z',
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_010',
      'USER',
      'user_022',
      'Draft offer for 3301 Blue Spruce is ready for your review.',
      '2026-10-19T18:10:00Z',
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_010',
      'PORTAL_ACCOUNT',
      bAcc('buyer_002'),
      'Can we add a seller credit for closing costs?',
      '2026-10-19T23:15:00Z',
    ],
    [
      'tenant_002',
      'PROPERTY',
      'property_008',
      'PORTAL_ACCOUNT',
      bAcc('buyer_002'),
      'Loved the second visit. Is the basement waterproofed?',
      '2026-10-17T23:40:00Z',
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_012',
      'USER',
      'user_021',
      'A second offer arrived - see the side-by-side comparison in your portal.',
      '2026-10-17T18:20:00Z',
    ],
    [
      'tenant_002',
      'OFFER',
      'offer_012',
      'PORTAL_ACCOUNT',
      sAcc('seller_002'),
      'Thanks - can we talk tomorrow morning?',
      '2026-10-18T01:05:00Z',
    ],
    [
      'tenant_002',
      'TRANSACTION',
      'transaction_001',
      'USER',
      'user_023',
      'Inspection report is uploaded to the deal room.',
      '2026-10-07T20:00:00Z',
    ],
    [
      'tenant_004',
      'TRANSACTION',
      'transaction_005',
      'USER',
      'user_042',
      'Appraisal is late - we are following up with the lender today.',
      '2026-10-17T14:00:00Z',
    ],
    [
      'tenant_004',
      'MORTGAGE_LOAN',
      'loan_012',
      'PORTAL_ACCOUNT',
      accOfLead('lead_042'),
      'Jenna will sign the disclosures tonight.',
      '2026-10-02T01:00:00Z',
    ],
    [
      'tenant_003',
      'MORTGAGE_LOAN',
      'loan_008',
      'USER',
      'user_032',
      'Underwriting needs a statement for your reserves account.',
      '2026-10-15T15:00:00Z',
    ],
  ]
  table(
    {
      path: '14-customer-portals/portal-messages.json',
      module: 'Customer Portals',
      entity: 'PortalMessage',
      description:
        'Context-based in-app messaging between clients and their agent/LO team (per loan, property, offer, document or transaction).',
      fk: { tenantId: 'Tenant^' },
      poly: [
        { type: 'contextType', id: 'contextId' },
        { type: 'senderType', id: 'senderId' },
      ],
      enums: {
        contextType: ['MORTGAGE_LOAN', 'LOAN_DOCUMENT', 'OFFER', 'PROPERTY', 'TRANSACTION'],
        senderType: ['USER', 'PORTAL_ACCOUNT'],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.3 4.4 Communication & Collaboration Hub (context-based, commenting)'],
    },
    msgs.map(([tenantId, ctype, cid, stype, sid, body, sentAt], i) => ({
      id: `portal_message_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      threadKey: `${ctype}:${cid}`,
      contextType: ctype,
      contextId: cid,
      senderType: stype,
      senderId: sid,
      body,
      sentAt,
      readAt: i % 4 === 3 ? null : addMinutes(sentAt, 40),
    })),
  )

  for (const a of accounts.filter((x) => x.status === 'REVOKED'))
    audit({
      tenantId: a.tenantId,
      actorUserId: 'user_010',
      action: 'PORTAL_ACCESS_REVOKED',
      entityType: 'PORTAL_ACCOUNT',
      entityId: a.id,
      changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'REVOKED' }],
      occurredAt: at('2026-09-12', '16:01'),
    })
  notify({
    tenantId: 'tenant_001',
    recipientType: 'PORTAL_ACCOUNT',
    recipientId: accOfLead('lead_003'),
    channel: 'EMAIL',
    type: 'ESIGNATURE_REQUESTED',
    title: 'Please review your Closing Disclosure',
    body: 'Your Closing Disclosure is ready in your portal.',
    sourceEntityType: 'ESIGNATURE_REQUEST',
    sourceEntityId: 'esign_request_001',
    createdAt: at('2026-10-19', '16:01'),
    status: 'SENT',
  })
  notify({
    tenantId: 'tenant_002',
    recipientType: 'PORTAL_ACCOUNT',
    recipientId: sAcc('seller_002'),
    channel: 'SMS',
    priority: 'HIGH',
    type: 'NEW_OFFER',
    title: 'New offer received',
    body: 'A new offer was submitted on your listing.',
    sourceEntityType: 'OFFER',
    sourceEntityId: 'offer_012',
    createdAt: at('2026-10-17', '18:02'),
    status: 'SENT',
  })
  notify({
    tenantId: 'tenant_002',
    recipientType: 'PORTAL_ACCOUNT',
    recipientId: bAcc('buyer_002'),
    channel: 'IN_APP',
    type: 'NEW_LISTING_MATCH',
    title: '3 new listings match your saved search',
    body: 'New homes in Lakewood / Thornton / Aurora.',
    sourceEntityType: 'BUYER',
    sourceEntityId: 'buyer_002',
    createdAt: at('2026-10-20', '12:00'),
  })
  notify({
    tenantId: 'tenant_001',
    recipientType: 'PORTAL_ACCOUNT',
    recipientId: portalAccountByPartner.get('partner_001'),
    channel: 'EMAIL',
    type: 'PARTNER_STAGE_CHANGE',
    title: 'Your referral moved to Clear to Close',
    body: 'Tasha Reed is now Clear to Close.',
    sourceEntityType: 'LEAD',
    sourceEntityId: 'lead_003',
    createdAt: at('2026-10-16', '19:42'),
    status: 'SENT',
  })
  void mail
  void offers
}
