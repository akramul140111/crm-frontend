// Modules 11 (realtor CRM), 12 (property management), 13 (offers & transactions), 10 (partner referrals/fees/activity)
import {
  table,
  all,
  at,
  addDays,
  addMinutes,
  addHours,
  r2,
  pct,
  pmt,
  rng,
  phone,
  mail,
  fileUrl,
  daysBetween,
  SNAPSHOT,
  dateOf,
} from '../lib/ctx.mjs'
import { task, audit, notify } from '../lib/collectors.mjs'
import { PROPERTIES, BUYERS, SELLERS, OFFERS, TRANSACTIONS, AGENT_SPLIT_PERCENT } from './scenario.mjs'
import { PARTNERS } from './m05-leads.mjs'

export function run() {
  const leads = all('Lead')
  const L = (id) => leads.find((l) => l.id === id)
  const users = all('User')
  const contacts = all('Contact')
  const cByName = (f, l) => contacts.find((c) => c.firstName === f && c.lastName === l).id
  const scores = all('LeadScore')

  // ---------------- agent profiles ----------------
  table(
    {
      path: '11-realtor-crm/agent-profiles.json',
      module: 'Realtor CRM',
      entity: 'AgentProfile',
      description: 'Real estate agent profile data (license, MLS id, service areas, commission split).',
      fk: { userId: 'User1^', tenantId: 'Tenant' },
      sourceType: 'INFERRED',
      pdfRefs: ['5.3 Realtor CRM', '7.3 Commission & production analytics'],
    },
    ['user_020', 'user_021', 'user_022', 'user_024', 'user_042', 'user_051'].map((uid, i) => {
      const u = users.find((x) => x.id === uid)
      return {
        id: `agent_profile_${String(i + 1).padStart(3, '0')}`,
        userId: uid,
        tenantId: u.tenantId,
        licenseNumber: `MOCK-RE-${30200 + i}`,
        licenseState: { tenant_002: 'CO', tenant_004: 'IL', tenant_005: 'TX' }[u.tenantId],
        mlsMemberId: `MOCK-MLS-AGT-${900 + i}`,
        serviceAreas: {
          tenant_002: ['Aurora', 'Centennial', 'Lakewood', 'Englewood'],
          tenant_004: ['Evanston', 'Skokie', 'Wilmette'],
          tenant_005: ['Austin'],
        }[u.tenantId],
        specialties: [
          ['Brokerage management'],
          ['Listings', 'Relocation'],
          ['First-time buyers', 'Condos'],
          ['Luxury'],
          ['Buyer + finance bundles'],
          ['Open houses'],
        ][i],
        commissionSplitPercent: uid === 'user_020' ? 100 : AGENT_SPLIT_PERCENT,
        isAcceptingLeads: u.status === 'ACTIVE',
      }
    }),
  )

  // ---------------- properties & listings ----------------
  const props = PROPERTIES.map(
    (
      [
        id,
        tenantId,
        street,
        city,
        state,
        zip,
        type,
        beds,
        baths,
        sqft,
        year,
        hoa,
        tax,
        price,
        side,
        sellerId,
      ],
      i,
    ) => ({
      id,
      tenantId,
      address: { street, city, state, zip, country: 'US' },
      propertyType: type,
      bedrooms: beds,
      bathrooms: baths,
      livingAreaSqft: sqft,
      lotSizeSqft: type === 'CONDO' ? null : 5200 + i * 430,
      yearBuilt: year,
      hoaMonthly: hoa,
      taxesAnnual: tax,
      estimatedValue: price,
      mlsNumber: `MOCK-MLS-${24000 + i * 7}`,
      ownerSellerId: sellerId,
      source: side === 'OUR_LISTING' ? 'AGENT_ENTERED' : 'IDX_FEED',
      photos: [1, 2, 3].map((n) => `https://cdn.example.com/mock/properties/${id}/${n}.jpg`),
      description: `${beds}-bed, ${baths}-bath ${type.replace('_', ' ').toLowerCase()} in ${city} (fictional listing for mock data).`,
      createdAt: at(addDays(PROPERTIES[i][18], -7), '15:00'),
    }),
  )
  table(
    {
      path: '12-property-management/properties.json',
      module: 'Property Management',
      entity: 'Property',
      description: 'Property records (own listings and IDX/MLS properties of interest) scoped per tenant.',
      fk: { tenantId: 'Tenant^', ownerSellerId: 'Seller?' },
      enums: {
        propertyType: ['SINGLE_FAMILY', 'CONDO', 'TOWNHOUSE', 'MULTI_FAMILY', 'MIXED_USE'],
        source: ['AGENT_ENTERED', 'IDX_FEED'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['5.3 Listing record + transaction linking', '3.3 IDX/MLS property search'],
    },
    props,
  )

  const listings = PROPERTIES.map(
    ([pid, tenantId, , , , , , , , , , , , price, side, sellerId, agent, status, listed], i) => {
      const tx = TRANSACTIONS.find((t) => t[6] === pid && t[11] !== 'CANCELLED')
      const ext =
        side === 'MLS_IDX'
          ? [
              'Dana Holt',
              'Rob Kline',
              'Iris Cole',
              'Sean Patel',
              'Tara Webb',
              'Paula Ngata',
              'Greg Novotny',
              'Kim Lark',
              'Ana Price',
            ][i % 9] + ' (external listing agent, mock)'
          : null
      const sold = status === 'SOLD'
      const end = sold ? at(tx[10], '20:00') : SNAPSHOT
      return {
        id: `listing_${String(i + 1).padStart(3, '0')}`,
        propertyId: pid,
        tenantId,
        listingSide: side,
        sellerId,
        listingAgentUserId: agent,
        externalListingAgent: ext,
        listingType: 'SALE',
        status,
        listPrice: pid === 'property_007' ? 459000 : price,
        originalListPrice: pid === 'property_007' ? 469000 : price,
        priceChanges:
          pid === 'property_007'
            ? [
                {
                  from: 469000,
                  to: 459000,
                  changedAt: at('2026-09-22', '15:00'),
                  reason: 'Back on market after buyer contract cancelled',
                },
              ]
            : [],
        listedAt: at(listed, '14:00'),
        expiresAt: side === 'OUR_LISTING' ? at(addDays(listed, 183), '23:59') : null,
        pendingAt:
          tx && ['UNDER_CONTRACT', 'PENDING', 'SOLD'].includes(status)
            ? at(tx[9], '18:00')
            : status === 'PENDING'
              ? at('2026-10-07', '18:00')
              : null,
        soldAt: sold ? at(tx[10], '20:00') : null,
        soldPrice: sold ? tx[8] : null,
        daysOnMarket:
          status === 'COMING_SOON'
            ? 0
            : daysBetween(
                at(listed, '14:00'),
                status === 'EXPIRED' ? at(addDays(listed, 183), '23:59') : end,
              ),
        commissionOfferedToBuyerAgentPercent: 2.5,
        performance: null,
        createdAt: at(addDays(listed, status === 'COMING_SOON' ? -16 : -5), '15:00'),
      }
    },
  )
  const listingOf = (pid) => listings.find((l) => l.propertyId === pid).id
  // listing expiry for property_003 (expired) is exactly 183 days later; keep consistent.

  // ---------------- buyers / sellers / co-clients ----------------
  const buyers = BUYERS.map(([id, leadId, agent, status, amt, pre, criteria, loanId]) => {
    const l = L(leadId)
    const sc = scores.find((s) => s.leadId === leadId)
    return {
      id,
      tenantId: l.tenantId,
      leadId,
      contactId: l.contactId,
      agentUserId: agent,
      status,
      preApprovalStatus: pre,
      preApprovedAmount: amt,
      mortgageLoanId: loanId,
      searchCriteria: criteria,
      temperature: l.temperature,
      engagementScore: sc ? sc.score : null,
      createdAt: l.convertedAt,
    }
  })
  const sellers = SELLERS.map(([id, leadId, agent, pid, status, motivation, payoff]) => {
    const l = L(leadId)
    const p = PROPERTIES.find((x) => x[0] === pid)
    return {
      id,
      tenantId: l.tenantId,
      leadId,
      contactId: l.contactId,
      agentUserId: agent,
      propertyId: pid,
      listingId: listingOf(pid),
      status,
      motivation,
      targetPrice: p[13],
      mortgagePayoffEstimate: payoff,
      listingAgreementSignedAt:
        status === 'PRE_LISTING' ? at('2026-10-10', '17:00') : at(addDays(p[18], -3), '17:00'),
      createdAt: l.convertedAt,
    }
  })
  table(
    {
      path: '11-realtor-crm/buyers.json',
      module: 'Realtor CRM',
      entity: 'Buyer',
      description:
        'Buyer client records created from converted buyer leads; hybrid tenant buyers link to their mortgage loan.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead1^',
        contactId: 'Contact^',
        agentUserId: 'User^',
        mortgageLoanId: 'MortgageLoan?',
      },
      enums: {
        status: ['ACTIVE_SEARCH', 'UNDER_CONTRACT', 'CLOSED', 'PAUSED', 'INACTIVE'],
        preApprovalStatus: ['NOT_STARTED', 'PRE_QUALIFIED', 'PRE_APPROVED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.2 Realtor CRM Buyer Workflow', '6.3 Buyer Portal'],
    },
    buyers,
  )
  table(
    {
      path: '11-realtor-crm/sellers.json',
      module: 'Realtor CRM',
      entity: 'Seller',
      description: 'Seller client records linked to the property and listing they are selling.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead1^',
        contactId: 'Contact^',
        agentUserId: 'User^',
        propertyId: 'Property1^',
        listingId: 'PropertyListing1',
      },
      enums: { status: ['PRE_LISTING', 'ACTIVE_LISTING', 'UNDER_CONTRACT', 'SOLD', 'EXPIRED', 'WITHDRAWN'] },
      sourceType: 'PDF',
      pdfRefs: ['2.2 Realtor CRM Seller Workflow', '6.3 Seller Portal'],
    },
    sellers,
  )
  const co = [
    ['buyer_001', 'lead_024'],
    ['seller_001', 'lead_026'],
    ['buyer_007', 'lead_021'],
    ['buyer_005', 'lead_031'],
    ['seller_006', 'lead_037'],
  ].map(([owner, leadId], i) => {
    const l = L(leadId)
    const cid = l.coContactIds[0]
    const isBuyer = owner.startsWith('buyer')
    return {
      id: `co_client_${String(i + 1).padStart(3, '0')}`,
      tenantId: l.tenantId,
      clientType: isBuyer ? 'CO_BUYER' : 'CO_SELLER',
      buyerId: isBuyer ? owner : null,
      sellerId: isBuyer ? null : owner,
      contactId: cid,
      relationshipToPrimary: contacts.find((c) => c.id === cid).relationshipToPrimary,
      portalSeat: 2,
      sharedAccess: true,
      createdAt: l.convertedAt,
    }
  })
  table(
    {
      path: '11-realtor-crm/co-clients.json',
      module: 'Realtor CRM',
      entity: 'CoClient',
      description:
        'Co-Buyer / Co-Seller (spouse, family member) linked to the primary buyer or seller; up to 4 people per portal.',
      fk: { tenantId: 'Tenant^', buyerId: 'Buyer?^', sellerId: 'Seller?^', contactId: 'Contact^' },
      enums: { clientType: ['CO_BUYER', 'CO_SELLER'] },
      sourceType: 'PDF',
      pdfRefs: ['6.3 1. Supported Users - Co-Buyer / Co-Seller up to 4'],
    },
    co,
  )

  // ---------------- inquiries ----------------
  const inq = [
    [
      'property_002',
      'lead_029',
      null,
      'SCHEDULE_SHOWING_WIDGET',
      'Can we see this Saturday or Tuesday evening?',
      'CONVERTED_TO_SHOWING',
      '2026-10-19T14:05:00Z',
      6,
    ],
    [
      'property_007',
      'lead_025',
      'buyer_002',
      'IDX',
      'Is the seller open to a rate buy-down credit?',
      'RESPONDED',
      '2026-08-21T16:00:00Z',
      22,
    ],
    [
      'property_008',
      'lead_025',
      'buyer_002',
      'PORTAL',
      'Any HOA? Can we schedule a second visit?',
      'RESPONDED',
      '2026-10-13T15:30:00Z',
      14,
    ],
    [
      'property_001',
      null,
      null,
      'PROPERTY_INQUIRY_WIDGET',
      'Is this still available?',
      'RESPONDED',
      '2026-09-14T18:20:00Z',
      41,
    ],
    [
      'property_002',
      'lead_031',
      'buyer_005',
      'PORTAL',
      'Interested - basement finished?',
      'CONVERTED_TO_SHOWING',
      '2026-10-06T17:00:00Z',
      9,
    ],
    [
      'property_011',
      null,
      null,
      'PROPERTY_INQUIRY_WIDGET',
      'Is there a garage?',
      'NEW',
      '2026-10-19T20:40:00Z',
      null,
    ],
    [
      'property_013',
      'lead_022',
      'buyer_008',
      'IDX',
      'Would like to tour this condo.',
      'CONVERTED_TO_SHOWING',
      '2026-10-15T16:10:00Z',
      12,
    ],
    [
      'property_014',
      null,
      null,
      'OPEN_HOUSE',
      'Follow-up after open house - price flexibility?',
      'RESPONDED',
      '2026-10-12T15:00:00Z',
      95,
    ],
    ['property_015', 'lead_036', null, 'IDX', 'Is the backyard fenced?', 'NEW', '2026-10-18T13:30:00Z', null],
    [
      'property_004',
      'lead_031',
      'buyer_005',
      'PORTAL',
      'Please notify us when this goes live.',
      'RESPONDED',
      '2026-10-14T19:00:00Z',
      30,
    ],
    [
      'property_010',
      'lead_033',
      'buyer_004',
      'IDX',
      'Can I see it before the weekend?',
      'CONVERTED_TO_SHOWING',
      '2026-10-03T15:00:00Z',
      18,
    ],
    [
      'property_002',
      null,
      null,
      'PHONE',
      'Caller asked about school district.',
      'CLOSED',
      '2026-10-02T21:00:00Z',
      3,
    ],
  ]
  const standalone = { property_011: cByName('Rosa', 'Whitman'), property_014: cByName('Marcus', 'Lee') }
  const inquiries = table(
    {
      path: '12-property-management/property-inquiries.json',
      module: 'Property Management',
      entity: 'PropertyInquiry',
      description:
        'Property-specific inquiries from inquiry / schedule-showing widgets, IDX, portal, phone and open-house follow-ups.',
      fk: {
        tenantId: 'Tenant^',
        propertyId: 'Property^',
        listingId: 'PropertyListing',
        leadId: 'Lead?',
        buyerId: 'Buyer?',
        contactId: 'Contact?',
        assignedUserId: 'User',
      },
      enums: {
        channel: [
          'PROPERTY_INQUIRY_WIDGET',
          'SCHEDULE_SHOWING_WIDGET',
          'IDX',
          'PORTAL',
          'PHONE',
          'OPEN_HOUSE',
        ],
        status: ['NEW', 'RESPONDED', 'CONVERTED_TO_SHOWING', 'CLOSED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['3.2/3.3 Property inquiry + "schedule showing" widgets'],
    },
    inq.map(([pid, leadId, buyerId, channel, message, status, created, resp], i) => {
      const p = props.find((x) => x.id === pid)
      const lead = leadId ? L(leadId) : null
      const listing = listings.find((x) => x.propertyId === pid)
      return {
        id: `property_inquiry_${String(i + 1).padStart(3, '0')}`,
        tenantId: p.tenantId,
        propertyId: pid,
        listingId: listing.id,
        leadId,
        buyerId,
        contactId: lead ? lead.contactId : standalone[pid] || null,
        inquirerName: lead ? null : standalone[pid] ? null : 'Anonymous website visitor',
        channel,
        message,
        status,
        assignedUserId:
          listing.listingAgentUserId ||
          (lead
            ? lead.primaryAgentUserId
            : { tenant_002: 'user_022', tenant_004: 'user_042', tenant_005: 'user_051' }[p.tenantId]),
        createdAt: created,
        respondedAt: resp ? addMinutes(created, resp) : null,
        firstResponseMinutes: resp,
      }
    }),
  )

  // ---------------- showings & feedback ----------------
  const sh = [
    ['property_002', null, 'lead_029', null, 'user_022', '2026-10-21T22:00:00Z', 'REQUESTED', 'WIDGET', null],
    ['property_007', 'buyer_002', null, null, 'user_022', '2026-08-24T17:00:00Z', 'COMPLETED', 'AGENT', null],
    [
      'property_001',
      'buyer_002',
      null,
      null,
      'user_022',
      '2026-09-30T23:00:00Z',
      'COMPLETED',
      'PORTAL',
      null,
    ],
    [
      'property_008',
      'buyer_002',
      null,
      null,
      'user_022',
      '2026-10-12T17:00:00Z',
      'COMPLETED',
      'PORTAL',
      null,
    ],
    [
      'property_008',
      'buyer_002',
      null,
      null,
      'user_022',
      '2026-10-17T22:30:00Z',
      'COMPLETED',
      'PORTAL',
      null,
    ],
    [
      'property_002',
      'buyer_005',
      null,
      null,
      'user_021',
      '2026-10-10T18:00:00Z',
      'COMPLETED',
      'PORTAL',
      null,
    ],
    [
      'property_002',
      null,
      null,
      'Marco Ruiz (buyer agent, mock)',
      'user_021',
      '2026-10-03T19:00:00Z',
      'COMPLETED',
      'AGENT',
      null,
    ],
    [
      'property_002',
      null,
      null,
      'Ellen Park (buyer agent, mock)',
      'user_021',
      '2026-10-14T23:00:00Z',
      'CANCELLED',
      'AGENT',
      null,
    ],
    [
      'property_001',
      null,
      null,
      'Marco Ruiz (buyer agent, mock)',
      'user_021',
      '2026-09-20T18:00:00Z',
      'COMPLETED',
      'AGENT',
      null,
    ],
    ['property_010', 'buyer_004', null, null, 'user_022', '2026-10-05T17:30:00Z', 'COMPLETED', 'AGENT', null],
    [
      'property_005',
      'buyer_001',
      null,
      null,
      'user_022',
      '2026-09-25T23:00:00Z',
      'COMPLETED',
      'PORTAL',
      null,
    ],
    [
      'property_013',
      'buyer_008',
      null,
      null,
      'user_042',
      '2026-10-22T22:00:00Z',
      'CONFIRMED',
      'PORTAL',
      null,
    ],
    [
      'property_011',
      null,
      null,
      'Amy Chu (buyer agent, mock)',
      'user_042',
      '2026-10-12T18:00:00Z',
      'NO_SHOW',
      'AGENT',
      null,
    ],
    [
      'property_011',
      null,
      null,
      'Amy Chu (buyer agent, mock)',
      'user_042',
      '2026-10-16T18:00:00Z',
      'COMPLETED',
      'AGENT',
      null,
    ],
    [
      'property_015',
      null,
      'lead_036',
      null,
      'user_051',
      '2026-10-18T19:00:00Z',
      'RESCHEDULED',
      'PORTAL',
      null,
    ],
    ['property_015', null, 'lead_036', null, 'user_051', '2026-10-23T23:00:00Z', 'CONFIRMED', 'PORTAL', 15],
    ['property_006', 'buyer_003', null, null, 'user_022', '2026-07-15T17:00:00Z', 'COMPLETED', 'AGENT', null],
    ['property_009', 'buyer_006', null, null, 'user_021', '2026-04-06T18:00:00Z', 'COMPLETED', 'AGENT', null],
  ]
  const showings = table(
    {
      path: '12-property-management/property-showings.json',
      module: 'Property Management',
      entity: 'PropertyShowing',
      description:
        'Showing scheduler: buyer showings and buyer-agent showings on own listings, with reschedule chain, reminders and calendar sync.',
      fk: {
        tenantId: 'Tenant^',
        propertyId: 'Property^',
        listingId: 'PropertyListing^',
        buyerId: 'Buyer?^',
        leadId: 'Lead?',
        contactId: 'Contact?',
        showingAgentUserId: 'User^',
        rescheduledFromShowingId: 'PropertyShowing?',
      },
      enums: {
        status: ['REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'RESCHEDULED'],
        requestedVia: ['PORTAL', 'AGENT', 'WIDGET'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '5.3 Showing scheduler + showing feedback capture',
        '6.3 2.2 Showing & Appointment Management',
        '4.4 Failed appointment reschedule',
      ],
    },
    sh.map(([pid, buyerId, leadId, ext, agent, start, status, via, from], i) => {
      const p = props.find((x) => x.id === pid)
      const b = buyerId ? buyers.find((x) => x.id === buyerId) : null
      return {
        id: `showing_${String(i + 1).padStart(3, '0')}`,
        tenantId: p.tenantId,
        propertyId: pid,
        listingId: listingOf(pid),
        buyerId,
        leadId: leadId || (b ? b.leadId : null),
        contactId: b ? b.contactId : leadId ? L(leadId).contactId : null,
        externalBuyerAgentName: ext,
        showingAgentUserId: agent,
        scheduledStart: start,
        scheduledEnd: addMinutes(start, 45),
        status,
        requestedVia: via,
        rescheduledFromShowingId: from ? `showing_${String(from).padStart(3, '0')}` : null,
        reminderSentAt: ['CONFIRMED', 'COMPLETED', 'NO_SHOW'].includes(status) ? addHours(start, -24) : null,
        calendarSync: {
          provider: i % 2 ? 'OUTLOOK' : 'GOOGLE',
          status: status === 'CANCELLED' ? 'REMOVED' : 'SYNCED',
        },
        cancellationReason:
          status === 'CANCELLED'
            ? 'Buyer went under contract elsewhere'
            : status === 'RESCHEDULED'
              ? 'Buyer requested a later date'
              : null,
        createdAt: addHours(start, -50) < SNAPSHOT ? addHours(start, -50) : addHours(SNAPSHOT, -(i + 3)),
      }
    }),
  )
  const fb = [
    [2, 'BUYER', 4, 'HIGH', 'FAIR', 'Loved the kitchen; worried about road noise.'],
    [3, 'BUYER', 4, 'HIGH', 'TOO_HIGH', 'Great layout; price feels high versus comps.'],
    [4, 'BUYER', 5, 'HIGH', 'FAIR', 'Best fit so far - want to see it again.'],
    [5, 'BUYER', 5, 'HIGH', 'GOOD_VALUE', 'Second visit confirmed - ready to make an offer.'],
    [6, 'BUYER', 3, 'MEDIUM', 'TOO_HIGH', 'Nice house, but needs a 5th bedroom on the main level.'],
    [7, 'BUYER_AGENT', 3, 'MEDIUM', 'TOO_HIGH', 'Clients felt finishes are dated for the price.'],
    [9, 'BUYER_AGENT', 4, 'HIGH', 'FAIR', 'Clients plan to submit an offer.'],
    [10, 'BUYER', 4, 'HIGH', 'FAIR', 'Perfect location for commute.'],
    [14, 'BUYER_AGENT', 2, 'LOW', 'TOO_HIGH', 'Kitchen requires full remodel.'],
  ]
  table(
    {
      path: '12-property-management/showing-feedback.json',
      module: 'Property Management',
      entity: 'ShowingFeedback',
      description:
        'Structured buyer / buyer-agent feedback per completed showing (ratings, interest, price opinion, comments).',
      fk: {
        showingId: 'PropertyShowing1^',
        tenantId: 'Tenant',
        propertyId: 'Property',
        listingId: 'PropertyListing',
        buyerId: 'Buyer?',
      },
      enums: {
        submittedByType: ['BUYER', 'BUYER_AGENT'],
        interestLevel: ['HIGH', 'MEDIUM', 'LOW', 'NONE'],
        priceOpinion: ['TOO_HIGH', 'FAIR', 'GOOD_VALUE'],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.3 3.2 Showing Feedback', '5.3 showing feedback capture'],
    },
    fb.map(([n, by, rating, interest, price, comments], i) => {
      const s = showings[n - 1]
      if (s.status !== 'COMPLETED') throw new Error('feedback on non-completed showing')
      return {
        id: `showing_feedback_${String(i + 1).padStart(3, '0')}`,
        showingId: s.id,
        tenantId: s.tenantId,
        propertyId: s.propertyId,
        listingId: s.listingId,
        buyerId: s.buyerId,
        submittedByType: by,
        rating,
        interestLevel: interest,
        priceOpinion: price,
        comments,
        sharedWithSeller: !!sellers.find((x) => x.propertyId === s.propertyId),
        submittedAt: addHours(s.scheduledStart, 5),
      }
    }),
  )

  // saved properties / searches / interactions
  const saved = [
    ['buyer_002', 'property_007'],
    ['buyer_002', 'property_008'],
    ['buyer_002', 'property_001'],
    ['buyer_004', 'property_010'],
    ['buyer_004', 'property_003'],
    ['buyer_005', 'property_002'],
    ['buyer_005', 'property_004'],
    ['buyer_001', 'property_005'],
    ['buyer_008', 'property_013'],
    ['buyer_003', 'property_006'],
    ['buyer_007', 'property_012'],
  ]
  const savedRows = table(
    {
      path: '12-property-management/saved-properties.json',
      module: 'Property Management',
      entity: 'SavedProperty',
      description: 'Buyer favorites (saved listings) from the buyer portal or added by the agent.',
      fk: { tenantId: 'Tenant', buyerId: 'Buyer^', propertyId: 'Property^' },
      enums: { savedVia: ['PORTAL', 'AGENT'] },
      sourceType: 'PDF',
      pdfRefs: ['3.3 IDX/MLS property search + saved listings', '6.3 2.1 Save favorite properties'],
    },
    saved.map(([buyerId, propertyId], i) => {
      const b = buyers.find((x) => x.id === buyerId)
      return {
        id: `saved_property_${String(i + 1).padStart(3, '0')}`,
        tenantId: b.tenantId,
        buyerId,
        propertyId,
        savedVia: i % 4 === 3 ? 'AGENT' : 'PORTAL',
        note: i === 1 ? 'Top choice' : null,
        savedAt: at(addDays(dateOf(b.createdAt), 3 + i), '02:15'),
      }
    }),
  )
  table(
    {
      path: '12-property-management/saved-searches.json',
      module: 'Property Management',
      entity: 'SavedSearch',
      description: 'IDX saved searches with new-listing alert frequency (buyer notifications).',
      fk: { tenantId: 'Tenant', buyerId: 'Buyer^' },
      enums: { alertFrequency: ['INSTANT', 'DAILY', 'WEEKLY'], status: ['ACTIVE', 'PAUSED'] },
      sourceType: 'PDF',
      pdfRefs: ['3.3 IDX/MLS', '6.3 4.5 Real-time alerts for new listings'],
    },
    ['buyer_002', 'buyer_004', 'buyer_005', 'buyer_008', 'buyer_001'].map((bid, i) => {
      const b = buyers.find((x) => x.id === bid)
      return {
        id: `saved_search_${String(i + 1).padStart(3, '0')}`,
        tenantId: b.tenantId,
        buyerId: bid,
        name: `${b.searchCriteria.areas.join(' / ')} under $${Math.round(b.searchCriteria.maxPrice / 1000)}k`,
        criteria: b.searchCriteria,
        alertFrequency: ['INSTANT', 'DAILY', 'DAILY', 'WEEKLY', 'WEEKLY'][i],
        status: bid === 'buyer_001' ? 'PAUSED' : 'ACTIVE',
        lastAlertAt: at(addDays('2026-10-20', -i), '12:00'),
        matchesLast30Days: [9, 4, 3, 6, 0][i],
        createdAt: addHours(b.createdAt, 3),
      }
    }),
  )
  const rand = rng(42)
  const actors = [
    ['buyer_002', ['property_007', 'property_008', 'property_001']],
    ['buyer_004', ['property_010', 'property_003']],
    ['buyer_005', ['property_002', 'property_004']],
    ['buyer_008', ['property_013', 'property_011']],
    ['buyer_001', ['property_005']],
    [null, ['property_002'], 'lead_029'],
  ]
  const inter = []
  for (const [bid, pids, leadId] of actors) {
    const b = bid ? buyers.find((x) => x.id === bid) : null
    for (const pid of pids) {
      const n = pid === 'property_008' ? 6 : 3
      for (let k = 0; k < n; k++) {
        const type =
          k === 0
            ? 'VIEW'
            : ['VIEW', 'PHOTO_GALLERY', 'CALCULATOR_USE', 'FAVORITE', 'SHARE', 'MAP_VIEW'][
                Math.floor(rand() * 6)
              ]
        const base = b
          ? b.status === 'CLOSED'
            ? '2026-07-10'
            : b.status === 'UNDER_CONTRACT'
              ? '2026-09-20'
              : '2026-10-08'
          : '2026-10-18'
        inter.push({
          tenantId: b ? b.tenantId : 'tenant_002',
          buyerId: bid,
          contactId: b ? b.contactId : L(leadId).contactId,
          propertyId: pid,
          eventType: type,
          durationSeconds: type === 'VIEW' ? 40 + Math.floor(rand() * 300) : null,
          device: rand() > 0.5 ? 'MOBILE' : 'DESKTOP',
          occurredAt: (() => {
            const v = at(
              addDays(base, k + Math.floor(rand() * 3)),
              `${String(12 + Math.floor(rand() * 10)).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}`,
            )
            let w = v
            while (w > SNAPSHOT) w = addDays(w, -1)
            return w
          })(),
        })
      }
    }
  }
  const interactions = table(
    {
      path: '12-property-management/property-interactions.json',
      module: 'Property Management',
      entity: 'PropertyInteraction',
      description:
        'Behavioral tracking (views, clicks, favorites, engagement time) used for interest signals and repeat-visit detection.',
      fk: { tenantId: 'Tenant^', buyerId: 'Buyer?', contactId: 'Contact^', propertyId: 'Property^' },
      enums: {
        eventType: ['VIEW', 'PHOTO_GALLERY', 'CALCULATOR_USE', 'FAVORITE', 'SHARE', 'MAP_VIEW'],
        device: ['MOBILE', 'DESKTOP'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.4 Behavioral tracking (views, clicks, favorites)',
        '6.3 2.3 Property Interaction Tracking',
      ],
    },
    inter
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      .map((x, i) => ({ id: `property_interaction_${String(i + 1).padStart(3, '0')}`, ...x })),
  )

  // ---------------- offers ----------------
  const offers = OFFERS.map(
    ([
      id,
      pid,
      buyerId,
      sellerId,
      bAgent,
      lAgent,
      ext,
      amount,
      versions,
      status,
      submittedAt,
      respondedAt,
      financing,
      loanId,
    ]) => {
      const p = props.find((x) => x.id === pid)
      const last = versions.length ? versions[versions.length - 1][1] : amount
      const created = submittedAt ? addHours(submittedAt, -3) : at('2026-10-19', '18:00')
      return {
        id,
        tenantId: p.tenantId,
        propertyId: pid,
        listingId: listingOf(pid),
        buyerId,
        sellerId,
        buyerAgentUserId: bAgent,
        listingAgentUserId: lAgent,
        externalCounterpartyAgent: ext,
        offerAmount: amount,
        currentAmount: last,
        acceptedAmount: status === 'ACCEPTED' ? last : null,
        earnestMoney: r2(amount * 0.01),
        financingType: financing,
        downPaymentPercent: financing === 'CASH' ? 100 : financing === 'FHA' ? 3.5 : 20,
        contingencies: financing === 'CASH' ? ['INSPECTION'] : ['INSPECTION', 'APPRAISAL', 'FINANCING'],
        inspectionPeriodDays: 10,
        proposedClosingDate: addDays(dateOf(submittedAt || '2026-10-19T00:00:00Z'), 42),
        expiresAt: submittedAt ? addHours(submittedAt, 72) : null,
        currentVersion: versions.length + 1,
        status,
        buyerPortalReviewStatus: status === 'DRAFT' ? 'PENDING_BUYER_REVIEW' : null,
        preparedByUserId: bAgent || lAgent,
        submittedAt,
        respondedAt,
        mortgageLoanId: loanId,
        createdAt: created,
      }
    },
  )
  table(
    {
      path: '13-offers-transactions/offers.json',
      module: 'Offers & Transactions',
      entity: 'Offer',
      description:
        'Offers with key dates; version 1 is the offer itself, later versions live in counteroffers.json. Seller-side offers from external buyers have buyerId = null.',
      fk: {
        tenantId: 'Tenant^',
        propertyId: 'Property^',
        listingId: 'PropertyListing^',
        buyerId: 'Buyer?^',
        sellerId: 'Seller?^',
        buyerAgentUserId: 'User?',
        listingAgentUserId: 'User?',
        preparedByUserId: 'User',
        mortgageLoanId: 'MortgageLoan?',
      },
      enums: {
        status: ['DRAFT', 'SUBMITTED', 'COUNTERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'],
        financingType: ['CONVENTIONAL', 'FHA', 'VA', 'CASH'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.3 Offer tracking (offers/counters + key dates)', '6.3 2.4 / 3.3 Offer Management'],
    },
    offers,
  )
  const counters = []
  for (const [oid, , , , , , , , versions, status] of OFFERS) {
    versions.forEach(([from, amount, when], k) => {
      const lastV = k === versions.length - 1
      const o = offers.find((x) => x.id === oid)
      counters.push({
        offerId: oid,
        tenantId: o.tenantId,
        versionNumber: k + 2,
        fromParty: from,
        amount,
        changedTerms:
          from === 'SELLER'
            ? { closingDate: addDays(o.proposedClosingDate, 7), sellerCredit: 0 }
            : { inspectionPeriodDays: 7 },
        status: lastV ? (status === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED') : 'SUPERSEDED',
        createdAt: when,
        respondedAt: lastV ? o.respondedAt : versions[k + 1][2],
      })
    })
  }
  table(
    {
      path: '13-offers-transactions/counteroffers.json',
      module: 'Offers & Transactions',
      entity: 'Counteroffer',
      description: 'Versioned offer history (v2, v3, ...) - counters from seller or buyer.',
      fk: { offerId: 'Offer^', tenantId: 'Tenant' },
      enums: { fromParty: ['BUYER', 'SELLER'], status: ['PENDING', 'SUPERSEDED', 'ACCEPTED', 'REJECTED'] },
      sourceType: 'PDF',
      pdfRefs: ['6.3 2.4 Versioned offer history (v1, v2, v3)', '6.3 3.3 counter offers + version history'],
    },
    counters.map((c, i) => ({ id: `counteroffer_${String(i + 1).padStart(3, '0')}`, ...c })),
  )

  // ---------------- transactions ----------------
  const feeByTx = { transaction_003: 'partner_005', transaction_004: 'partner_006' }
  const txs = TRANSACTIONS.map(
    ([
      id,
      tenantId,
      side,
      offerId,
      buyerId,
      sellerId,
      pid,
      agent,
      price,
      contract,
      closing,
      status,
      rate,
      leadId,
    ]) => {
      const gross = r2((price * rate) / 100)
      const agentAmt = r2((gross * AGENT_SPLIT_PERCENT) / 100)
      const partner = feeByTx[id] ? PARTNERS.find((p) => p[0] === feeByTx[id]) : null
      const feeAmt = partner ? (partner[9] === 'FLAT' ? partner[10] : r2((gross * partner[10]) / 100)) : 0
      const o = offers.find((x) => x.id === offerId)
      return {
        id,
        tenantId,
        side,
        leadId,
        offerId,
        propertyId: pid,
        listingId: listingOf(pid),
        buyerId,
        sellerId,
        agentUserId: agent,
        coordinatorUserId: tenantId === 'tenant_002' ? 'user_023' : null,
        stageId: L(leadId).stageId,
        salePrice: price,
        contractDate: contract,
        scheduledClosingDate: closing,
        actualClosingDate: status === 'CLOSED' ? closing : null,
        status,
        cancelledAt: status === 'CANCELLED' ? at('2026-09-18', '21:00') : null,
        cancellationReason:
          status === 'CANCELLED'
            ? 'Buyer terminated under inspection contingency (foundation repair estimate)'
            : null,
        financingType: o.financingType,
        mortgageLoanId: o.mortgageLoanId,
        earnestMoney: o.earnestMoney,
        commissionRatePercent: rate,
        grossCommission: status === 'CANCELLED' ? 0 : gross,
        agentSplitPercent: AGENT_SPLIT_PERCENT,
        agentCommission: status === 'CANCELLED' ? 0 : agentAmt,
        brokerageCommission: status === 'CANCELLED' ? 0 : r2(gross - agentAmt),
        referralPartnerId: partner ? partner[0] : null,
        referralFeeAmount: feeAmt,
        dealRoomUrl: `/deal-room/${id}`,
        createdAt: at(contract, '18:30'),
      }
    },
  )
  table(
    {
      path: '13-offers-transactions/transactions.json',
      module: 'Offers & Transactions',
      entity: 'Transaction',
      description:
        'Deals under contract / closed / cancelled linking lead <-> property <-> offer <-> buyer/seller (and mortgage loan in the hybrid tenant). Commission math: gross = salePrice x rate; agent = gross x split.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead1^',
        offerId: 'Offer1^',
        propertyId: 'Property^',
        listingId: 'PropertyListing',
        buyerId: 'Buyer?^',
        sellerId: 'Seller?^',
        agentUserId: 'User^',
        coordinatorUserId: 'User?',
        stageId: 'PipelineStage',
        mortgageLoanId: 'MortgageLoan?^',
        referralPartnerId: 'ReferralPartner?',
      },
      enums: { side: ['BUYER', 'SELLER'], status: ['UNDER_CONTRACT', 'CLOSED', 'CANCELLED'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '5.3 Listing record + transaction linking (lead <-> property <-> deal)',
        '5.3 Deal room timeline',
        '7.3 Commission & production analytics',
      ],
    },
    txs,
  )

  const tm = []
  for (const t of txs) {
    const steps = [
      ['CONTRACT_SIGNED', 0],
      ['EARNEST_MONEY_DUE', 3],
      ['INSPECTION_CONTINGENCY', 10],
      ['APPRAISAL', 21],
      ['FINANCING_CONTINGENCY', 25],
      ['FINAL_WALKTHROUGH', null],
      ['CLOSING', null],
    ]
    steps.forEach(([type, off]) => {
      const due =
        off === null
          ? type === 'CLOSING'
            ? t.scheduledClosingDate
            : addDays(t.scheduledClosingDate, -1)
          : addDays(t.contractDate, off)
      if (t.financingType === 'CASH' && ['APPRAISAL', 'FINANCING_CONTINGENCY'].includes(type)) return
      let status = due < '2026-10-20' ? 'COMPLETED' : 'PENDING'
      if (t.status === 'CLOSED') status = 'COMPLETED'
      if (t.status === 'CANCELLED')
        status =
          type === 'INSPECTION_CONTINGENCY' ? 'FAILED' : due <= '2026-09-10' ? 'COMPLETED' : 'CANCELLED'
      if (t.id === 'transaction_005' && type === 'APPRAISAL') status = 'OVERDUE'
      tm.push({
        transactionId: t.id,
        tenantId: t.tenantId,
        milestoneType: type,
        dueDate: due,
        status,
        completedAt: status === 'COMPLETED' ? at(due, '20:00') : null,
        alertDaysBefore: [3, 1],
        visibleToClient: true,
        ownerUserId: t.coordinatorUserId || t.agentUserId,
      })
    })
  }
  table(
    {
      path: '13-offers-transactions/transaction-milestones.json',
      module: 'Offers & Transactions',
      entity: 'TransactionMilestone',
      description:
        'Deal room timeline: contract, earnest money, inspection/appraisal/financing contingencies, walkthrough and closing deadlines with alert settings.',
      fk: { transactionId: 'Transaction^', tenantId: 'Tenant', ownerUserId: 'User' },
      enums: {
        milestoneType: [
          'CONTRACT_SIGNED',
          'EARNEST_MONEY_DUE',
          'INSPECTION_CONTINGENCY',
          'APPRAISAL',
          'FINANCING_CONTINGENCY',
          'FINAL_WALKTHROUGH',
          'CLOSING',
        ],
        status: ['PENDING', 'COMPLETED', 'OVERDUE', 'FAILED', 'CANCELLED', 'WAIVED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '5.3 Deal room timeline',
        '2.2 Deadline alerts for contingencies',
        '6.3 4.1 Deal Room & Transaction Tracking',
      ],
    },
    tm.map((m, i) => ({ id: `tx_milestone_${String(i + 1).padStart(3, '0')}`, ...m })),
  )

  // listing performance computed from data
  for (const l of listings) {
    const views = interactions.filter((x) => x.propertyId === l.propertyId && x.eventType === 'VIEW').length
    l.performance = {
      portalViews: views,
      syndicatedViewsReported: views * 25 + 120,
      saves: savedRows.filter((x) => x.propertyId === l.propertyId).length,
      inquiries: inquiries.filter((x) => x.propertyId === l.propertyId).length,
      showings: showings.filter(
        (x) => x.propertyId === l.propertyId && ['COMPLETED', 'CONFIRMED', 'REQUESTED'].includes(x.status),
      ).length,
      offers: offers.filter((x) => x.propertyId === l.propertyId && x.status !== 'DRAFT').length,
    }
  }
  table(
    {
      path: '12-property-management/property-listings.json',
      module: 'Property Management',
      entity: 'PropertyListing',
      description:
        'Listing records (own listings and IDX listings) with status, price history and a performance block computed from inquiries, showings, saves, offers and portal views in this dataset.',
      fk: {
        propertyId: 'Property1^',
        tenantId: 'Tenant^',
        sellerId: 'Seller?^',
        listingAgentUserId: 'User?^',
      },
      enums: {
        listingSide: ['OUR_LISTING', 'MLS_IDX'],
        listingType: ['SALE'],
        status: ['COMING_SOON', 'ACTIVE', 'PENDING', 'UNDER_CONTRACT', 'SOLD', 'EXPIRED', 'WITHDRAWN'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.3 Listing record', '6.3 3.1 Listing performance dashboard (views, inquiries)'],
    },
    listings,
  )

  // financial insights
  const fe = []
  const pay = (price, downPct, rate, taxes, hoa) => {
    const loan = price * (1 - downPct / 100)
    const pi = pmt(loan, rate, 360)
    const tax = r2(taxes / 12)
    const ins = 120
    return {
      loanAmount: loan,
      principalAndInterest: pi,
      taxesMonthly: tax,
      insuranceMonthly: ins,
      hoaMonthly: hoa,
      totalMonthlyPayment: r2(pi + tax + ins + hoa),
    }
  }
  const p5 = PROPERTIES.find((p) => p[0] === 'property_005')
  fe.push({
    type: 'PAYMENT_CALCULATOR',
    buyerId: 'buyer_001',
    sellerId: null,
    propertyId: 'property_005',
    inputs: { price: 428000, downPaymentPercent: 20, illustrativeRatePercent: 6.5, termMonths: 360 },
    outputs: pay(428000, 20, 6.5, p5[12], p5[11]),
  })
  fe.push({
    type: 'CLOSING_COST_ESTIMATE',
    buyerId: 'buyer_001',
    sellerId: null,
    propertyId: 'property_005',
    inputs: { price: 428000, estimateRatePercent: 2.5 },
    outputs: { lenderFees: 3200, titleAndEscrow: 4100, prepaids: 2400, recording: 1000, total: 10700 },
  })
  const p8 = PROPERTIES.find((p) => p[0] === 'property_008')
  fe.push({
    type: 'OFFER_SCENARIO_COMPARISON',
    buyerId: 'buyer_002',
    sellerId: null,
    propertyId: 'property_008',
    inputs: { scenarios: [485000, 498000, 510000], downPaymentPercent: 20, illustrativeRatePercent: 6.5 },
    outputs: {
      scenarios: [485000, 498000, 510000].map((pr) => ({ price: pr, ...pay(pr, 20, 6.5, p8[12], p8[11]) })),
    },
  })
  const net = (price, payoff, listRate, buyerRate, ccPct) => {
    const comm = r2((price * (listRate + buyerRate)) / 100)
    const cc = r2((price * ccPct) / 100)
    return {
      salePrice: price,
      commissionTotal: comm,
      listingSideCommission: r2((price * listRate) / 100),
      buyerSideCommission: r2((price * buyerRate) / 100),
      mortgagePayoff: payoff,
      estimatedClosingCosts: cc,
      netProceeds: r2(price - comm - payoff - cc),
    }
  }
  fe.push({
    type: 'NET_PROCEEDS',
    buyerId: null,
    sellerId: 'seller_001',
    propertyId: 'property_001',
    inputs: {
      salePrice: 482000,
      mortgagePayoff: 210000,
      listingCommissionPercent: 2.75,
      buyerAgentCommissionPercent: 2.5,
      closingCostPercent: 1,
    },
    outputs: net(482000, 210000, 2.75, 2.5, 1),
  })
  fe.push({
    type: 'NET_PROCEEDS',
    buyerId: null,
    sellerId: 'seller_002',
    propertyId: 'property_002',
    inputs: {
      salePrice: 610000,
      mortgagePayoff: 265000,
      listingCommissionPercent: 2.75,
      buyerAgentCommissionPercent: 2.5,
      closingCostPercent: 1,
    },
    outputs: net(610000, 265000, 2.75, 2.5, 1),
  })
  fe.push({
    type: 'COMMISSION_BREAKDOWN',
    buyerId: null,
    sellerId: 'seller_001',
    propertyId: 'property_001',
    inputs: { salePrice: 482000, listingCommissionPercent: 2.75, buyerAgentCommissionPercent: 2.5 },
    outputs: {
      listingBrokerage: r2(482000 * 0.0275),
      buyerBrokerage: r2(482000 * 0.025),
      total: r2(482000 * 0.0525),
    },
  })
  const l12 = all('MortgageLoan').find((x) => x.id === 'loan_012')
  fe.push({
    type: 'PAYMENT_CALCULATOR',
    buyerId: 'buyer_007',
    sellerId: null,
    propertyId: 'property_012',
    inputs: {
      price: 415000,
      downPaymentPercent: 10,
      illustrativeRatePercent: 6.5,
      termMonths: 360,
      linkedLoanId: 'loan_012',
    },
    outputs: {
      loanAmount: l12.loanAmount,
      principalAndInterest: l12.monthlyPrincipalAndInterest,
      escrowMonthly: l12.monthlyEscrow,
      totalMonthlyPayment: r2(l12.monthlyPrincipalAndInterest + l12.monthlyEscrow),
    },
  })
  fe.push({
    type: 'NET_PROCEEDS',
    buyerId: null,
    sellerId: 'seller_005',
    propertyId: 'property_011',
    inputs: {
      salePrice: 389000,
      mortgagePayoff: 0,
      listingCommissionPercent: 2.75,
      buyerAgentCommissionPercent: 2.5,
      closingCostPercent: 1.2,
    },
    outputs: net(389000, 0, 2.75, 2.5, 1.2),
  })
  table(
    {
      path: '13-offers-transactions/financial-estimates.json',
      module: 'Offers & Transactions',
      entity: 'FinancialEstimate',
      description:
        'Portal financial insights: buyer payment calculator, closing cost estimator, offer price scenarios; seller net proceeds and commission breakdown. Illustrative only.',
      fk: { tenantId: 'Tenant', buyerId: 'Buyer?', sellerId: 'Seller?', propertyId: 'Property' },
      enums: {
        type: [
          'PAYMENT_CALCULATOR',
          'CLOSING_COST_ESTIMATE',
          'OFFER_SCENARIO_COMPARISON',
          'NET_PROCEEDS',
          'COMMISSION_BREAKDOWN',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['6.3 2.5 Financial Insights (Buyer)', '6.3 3.4 Financial Insights (Seller)'],
    },
    fe.map((x, i) => ({
      id: `fin_estimate_${String(i + 1).padStart(3, '0')}`,
      tenantId: props.find((p) => p.id === x.propertyId).tenantId,
      ...x,
      requestedVia: i % 2 ? 'AGENT' : 'PORTAL',
      computedAt: at(addDays('2026-10-01', i * 2), '16:00'),
    })),
  )

  // ---------------- vendors ----------------
  const vendors = [
    [null, 'Keyline Home Inspections (Mock)', 'INSPECTOR', ['CO'], false, 4.7],
    [null, 'Swift Move Co (Mock)', 'MOVER', ['CO', 'IL', 'TX'], false, 4.4],
    ['tenant_002', 'Peak Roofing & Repair (Mock)', 'CONTRACTOR', ['CO'], true, 4.6],
    ['tenant_002', 'Handy Hands Denver (Mock)', 'HANDYMAN', ['CO'], true, 4.8],
    ['tenant_002', 'Mile High Inspections (Mock)', 'INSPECTOR', ['CO'], true, 4.9],
    ['tenant_004', 'North Shore Home Inspections (Mock)', 'INSPECTOR', ['IL'], true, 4.5],
    ['tenant_004', 'Lakeshore Movers (Mock)', 'MOVER', ['IL'], true, 4.2],
    [null, 'Evergreen Retail Lending (Mock)', 'LENDER', ['CO', 'IL', 'TX'], false, 4.3],
    ['tenant_005', 'Hill Country Inspections (Mock)', 'INSPECTOR', ['TX'], true, 4.6],
    ['tenant_002', 'Front Range Painters (Mock)', 'CONTRACTOR', ['CO'], false, 4.1],
  ]
  table(
    {
      path: '11-realtor-crm/vendors.json',
      module: 'Realtor CRM',
      entity: 'Vendor',
      description:
        'Vendor & service marketplace (inspectors, lenders, contractors, movers, handyman). tenantId = null means platform marketplace vendor visible to all tenants.',
      fk: { tenantId: 'Tenant?' },
      enums: { category: ['INSPECTOR', 'LENDER', 'CONTRACTOR', 'MOVER', 'HANDYMAN'] },
      sourceType: 'PDF',
      pdfRefs: ['3.4 Vendor & Service Integration - Marketplace Access', '7.3 Vendor directory'],
    },
    vendors.map(([tenantId, name, category, areas, rec, rating], i) => ({
      id: `vendor_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      name,
      category,
      serviceAreas: areas,
      agentRecommended: rec,
      rating,
      contactEmail: `bookings@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
      contactPhone: phone(),
      bookingUrl: `https://booking.example.com/mock/vendor_${i + 1}`,
      isActive: i !== 9,
    })),
  )
  table(
    {
      path: '11-realtor-crm/vendor-referrals.json',
      module: 'Realtor CRM',
      entity: 'VendorReferral',
      description:
        'Vendor contact/booking and referral tracking per transaction, including AI suggestions based on transaction stage.',
      fk: {
        tenantId: 'Tenant^',
        vendorId: 'Vendor^!',
        transactionId: 'Transaction?',
        buyerId: 'Buyer?',
        sellerId: 'Seller?',
        referredByUserId: 'User',
      },
      enums: { status: ['SUGGESTED', 'REFERRED', 'BOOKED', 'COMPLETED', 'DECLINED'] },
      sourceType: 'PDF',
      pdfRefs: [
        '3.4 Contact and booking integration; Referral tracking; AI suggestions based on transaction stage',
      ],
    },
    [
      [
        'tenant_002',
        'vendor_005',
        'transaction_001',
        'buyer_001',
        null,
        'user_022',
        'INSPECTION_CONTINGENCY',
        'COMPLETED',
        false,
        '2026-10-06',
      ],
      [
        'tenant_004',
        'vendor_006',
        'transaction_005',
        'buyer_007',
        null,
        'user_042',
        'INSPECTION_CONTINGENCY',
        'COMPLETED',
        false,
        '2026-10-01',
      ],
      [
        'tenant_002',
        'vendor_004',
        'transaction_002',
        null,
        'seller_001',
        'user_021',
        'FINAL_WALKTHROUGH',
        'BOOKED',
        false,
        '2026-11-15',
      ],
      [
        'tenant_002',
        'vendor_002',
        'transaction_001',
        'buyer_001',
        null,
        'user_022',
        'CLOSING',
        'SUGGESTED',
        true,
        null,
      ],
      [
        'tenant_002',
        'vendor_002',
        'transaction_003',
        'buyer_003',
        null,
        'user_022',
        'CLOSING',
        'COMPLETED',
        true,
        '2026-08-23',
      ],
      [
        'tenant_002',
        'vendor_001',
        'transaction_006',
        'buyer_002',
        null,
        'user_022',
        'INSPECTION_CONTINGENCY',
        'COMPLETED',
        false,
        '2026-09-08',
      ],
      [
        'tenant_002',
        'vendor_008',
        null,
        'buyer_005',
        null,
        'user_021',
        'ACTIVE_SEARCH',
        'REFERRED',
        true,
        null,
      ],
      [
        'tenant_004',
        'vendor_007',
        'transaction_005',
        'buyer_007',
        null,
        'user_042',
        'CLOSING',
        'SUGGESTED',
        true,
        null,
      ],
    ].map(([tenantId, vendorId, transactionId, buyerId, sellerId, by, stage, status, ai, booked], i) => ({
      id: `vendor_referral_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      vendorId,
      transactionId,
      buyerId,
      sellerId,
      referredByUserId: by,
      transactionStage: stage,
      status,
      aiSuggested: ai,
      bookedFor: booked,
      createdAt: at(addDays('2026-08-15', i * 7), '15:00'),
    })),
  )
  table(
    {
      path: '11-realtor-crm/vendor-lists.json',
      module: 'Realtor CRM',
      entity: 'VendorList',
      description: 'Shareable vendor lists (vendor directory) curated per tenant.',
      fk: { tenantId: 'Tenant^', vendorIds: '[Vendor!]', createdByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['7.3 Vendor directory (inspectors, movers, handyman) + shareable lists'],
    },
    [
      [
        'tenant_002',
        'Keystone Preferred Vendors',
        ['vendor_005', 'vendor_003', 'vendor_004', 'vendor_010', 'vendor_001', 'vendor_002'],
        'user_020',
      ],
      ['tenant_004', 'Lakeshore Closing Toolkit', ['vendor_006', 'vendor_007', 'vendor_002'], 'user_040'],
      ['tenant_005', 'Cedar Grove Inspection Partners', ['vendor_009', 'vendor_001'], 'user_050'],
    ].map(([tenantId, name, vendorIds, by], i) => ({
      id: `vendor_list_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      name,
      vendorIds,
      shareUrl: `https://share.example.com/mock/vendor-list-${i + 1}`,
      isPublic: i !== 2,
      createdByUserId: by,
      createdAt: at(addDays('2026-06-01', i * 20), '15:00'),
    })),
  )

  // open houses
  const oh = table(
    {
      path: '11-realtor-crm/open-house-events.json',
      module: 'Realtor CRM',
      entity: 'OpenHouseEvent',
      description: 'Open house kit events (tablet mode sign-in and follow-up cards).',
      fk: {
        tenantId: 'Tenant^',
        propertyId: 'Property^',
        listingId: 'PropertyListing',
        hostUserId: 'User^',
        marketingCampaignId: 'MarketingCampaign?',
        followUpTemplateId: 'CommunicationTemplate?',
      },
      enums: { status: ['SCHEDULED', 'COMPLETED', 'CANCELLED'] },
      sourceType: 'PDF',
      pdfRefs: ['8.1 Open house kit - Tablet mode, Follow-up cards'],
    },
    [
      ['tenant_002', 'property_002', 'user_021', '2026-10-04', 'COMPLETED'],
      ['tenant_005', 'property_014', 'user_051', '2026-10-11', 'COMPLETED'],
      ['tenant_004', 'property_011', 'user_042', '2026-10-18', 'COMPLETED'],
      ['tenant_002', 'property_002', 'user_021', '2026-10-25', 'SCHEDULED'],
    ].map(([tenantId, pid, host, date, status], i) => ({
      id: `open_house_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      propertyId: pid,
      listingId: listingOf(pid),
      hostUserId: host,
      startsAt: at(date, '18:00'),
      endsAt: at(date, '21:00'),
      status,
      tabletModeEnabled: true,
      marketingCampaignId: null,
      followUpTemplateId: null,
      signInCount: 0,
    })),
  )
  const signins = [
    ['open_house_001', cByName('Beatrice', 'Okoye'), 'lead_031', true, true, true],
    ['open_house_001', null, null, false, false, false],
    ['open_house_002', cByName('Ivy', 'Sorensen'), 'lead_036', false, false, true],
    ['open_house_002', cByName('Marcus', 'Lee'), null, false, true, false],
    ['open_house_003', cByName('Rosa', 'Whitman'), null, true, false, true],
    ['open_house_003', null, null, false, false, false],
    ['open_house_002', null, null, true, false, false],
  ]
  table(
    {
      path: '11-realtor-crm/open-house-signins.json',
      module: 'Realtor CRM',
      entity: 'OpenHouseSignin',
      description: 'Tablet-mode sign-ins captured at open houses; may create leads and consent records.',
      fk: { openHouseId: 'OpenHouseEvent^', tenantId: 'Tenant', contactId: 'Contact?', leadId: 'Lead?' },
      sourceType: 'PDF',
      pdfRefs: ['8.1 Open house kit'],
    },
    signins.map(([ohId, contactId, leadId, hasAgent, preApproved, consent], i) => {
      const ev = oh.find((x) => x.id === ohId)
      ev.signInCount++
      const c = contacts.find((x) => x.id === contactId)
      return {
        id: `oh_signin_${String(i + 1).padStart(3, '0')}`,
        openHouseId: ohId,
        tenantId: ev.tenantId,
        contactId,
        leadId,
        visitorName: c
          ? c.fullName
          : ['Walk-in visitor (declined details)', 'Neighbor (mock)', 'Walk-in visitor'][i % 3],
        email: c ? c.email : null,
        hasAgent,
        preApproved,
        consentCaptured: consent,
        followUpCardSent: consent,
        signedInAt: addMinutes(ev.startsAt, 20 + i * 11),
      }
    }),
  )

  // ---------------- partner referrals / fees / logs ----------------
  const loans = all('MortgageLoan')
  table(
    {
      path: '10-broker-referral-partners/outbound-referrals.json',
      module: 'Broker & Referral Partners',
      entity: 'OutboundReferral',
      description:
        'Outbound referrals: LO or Realtor refers a borrower/buyer to a partner from the lead record (date, user, partner, outcome).',
      fk: { tenantId: 'Tenant^', leadId: 'Lead^', fromUserId: 'User^', partnerId: 'ReferralPartner^' },
      enums: { outcome: ['PENDING', 'ACCEPTED', 'CLOSED', 'DECLINED'] },
      sourceType: 'PDF',
      pdfRefs: ['1.4 Lead Flow - Outbound', '1.4 Outbound Referral Report'],
    },
    [
      ['tenant_001', 'lead_007', 'user_012', 'partner_002', '2026-10-03', 'PENDING', null],
      ['tenant_001', 'lead_011', 'user_013', 'partner_001', '2025-09-01', 'DECLINED', '2025-09-20'],
      ['tenant_002', 'lead_025', 'user_022', 'partner_005', '2026-08-05', 'ACCEPTED', '2026-08-07'],
      ['tenant_002', 'lead_034', 'user_021', 'partner_006', '2026-10-16', 'ACCEPTED', '2026-10-17'],
      ['tenant_003', 'lead_020', 'user_031', 'partner_007', '2026-10-14', 'ACCEPTED', '2026-10-15'],
      ['tenant_004', 'lead_023', 'user_042', 'partner_008', '2026-09-03', 'DECLINED', '2026-09-10'],
    ].map(([tenantId, leadId, fromUserId, partnerId, date, outcome, oAt], i) => ({
      id: `outbound_referral_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      leadId,
      fromUserId,
      partnerId,
      referredAt: at(date, '16:00'),
      outcome,
      outcomeAt: oAt ? at(oAt, '16:00') : null,
      notes:
        outcome === 'DECLINED' && partnerId === 'partner_008'
          ? 'Partner inactive - not accepting referrals'
          : null,
    })),
  )
  const fees = [
    ['partner_002', 'loan_005', null, 'user_012', '2026-08-15', 'PAID', '2026-08-28'],
    ['partner_007', 'loan_011', null, 'user_031', '2026-07-01', 'PAID', '2026-07-15'],
    ['partner_005', null, 'transaction_003', 'user_022', '2026-08-22', 'PENDING', null],
    ['partner_006', null, 'transaction_004', 'user_020', '2026-05-23', 'PAID', '2026-06-05'],
  ]
  const feeRows = table(
    {
      path: '10-broker-referral-partners/referral-fees.json',
      module: 'Broker & Referral Partners',
      entity: 'ReferralFee',
      description:
        'Referral fee records triggered manually by LO/Realtor or Admin on deal close - only for partners with fee agreements enabled.',
      fk: {
        tenantId: 'Tenant^',
        partnerId: 'ReferralPartner^',
        loanId: 'MortgageLoan?',
        transactionId: 'Transaction?',
        triggeredByUserId: 'User',
      },
      enums: { status: ['PENDING', 'PAID', 'CANCELLED'], feeType: ['FLAT', 'PERCENTAGE'] },
      sourceType: 'PDF',
      pdfRefs: ['1.4 Referral fee toggle', '1.4 Referral Fee Report'],
    },
    fees.map(([pid, loanId, txId, by, trig, status, paid], i) => {
      const p = PARTNERS.find((x) => x[0] === pid)
      const basis = loanId
        ? loans.find((l) => l.id === loanId).loanAmount
        : txs.find((t) => t.id === txId).grossCommission
      const amount = p[9] === 'FLAT' ? p[10] : r2((basis * p[10]) / 100)
      return {
        id: `referral_fee_${String(i + 1).padStart(3, '0')}`,
        tenantId: p[1],
        partnerId: pid,
        loanId,
        transactionId: txId,
        feeType: p[9],
        feeValue: p[10],
        basisAmount: p[9] === 'FLAT' ? null : basis,
        amount,
        currency: 'USD',
        status,
        triggeredByUserId: by,
        triggeredAt: at(trig, '17:00'),
        paidAt: paid ? at(paid, '15:00') : null,
        paymentReference: paid ? `MOCK-ACH-${7700 + i}` : null,
      }
    }),
  )
  const plogs = []
  for (const l of leads.filter((x) => x.referralPartnerId)) {
    plogs.push({
      partnerId: l.referralPartnerId,
      tenantId: l.tenantId,
      activityType: 'LEAD_SUBMITTED',
      leadId: l.id,
      actorUserId: null,
      details: 'Lead submitted via partner portal form',
      occurredAt: l.createdAt,
    })
    plogs.push({
      partnerId: l.referralPartnerId,
      tenantId: l.tenantId,
      activityType: 'STAGE_NOTIFICATION_SENT',
      leadId: l.id,
      actorUserId: null,
      details: 'Partner notified of pipeline stage change',
      occurredAt: addMinutes(l.stageEnteredAt, 2),
    })
  }
  for (const p of PARTNERS.filter((x) => x[11] === 'ACTIVE'))
    plogs.push({
      partnerId: p[0],
      tenantId: p[1],
      activityType: 'LOGIN',
      leadId: null,
      actorUserId: null,
      details: 'Partner portal login',
      occurredAt: at(addDays('2026-10-20', -(Number(p[0].slice(-1)) * 2 - 1)), '17:30'),
    })
  plogs.push({
    partnerId: 'partner_004',
    tenantId: 'tenant_001',
    activityType: 'STATUS_CHANGED',
    leadId: null,
    actorUserId: 'user_010',
    details: 'Status ACTIVE -> SUSPENDED',
    occurredAt: at('2026-09-12', '16:00'),
  })
  plogs.push({
    partnerId: 'partner_004',
    tenantId: 'tenant_001',
    activityType: 'PORTAL_ACCESS_REVOKED',
    leadId: null,
    actorUserId: 'user_010',
    details: 'Portal login revoked by admin',
    occurredAt: at('2026-09-12', '16:01'),
  })
  plogs.push({
    partnerId: 'partner_002',
    tenantId: 'tenant_001',
    activityType: 'NOTE_ADDED',
    leadId: null,
    actorUserId: 'user_012',
    details: 'Internal note: wants monthly production recap',
    occurredAt: at('2026-09-02', '18:00'),
  })
  for (const f of feeRows.filter((x) => x.status === 'PAID'))
    plogs.push({
      partnerId: f.partnerId,
      tenantId: f.tenantId,
      activityType: 'FEE_PAID',
      leadId: null,
      actorUserId: f.triggeredByUserId,
      details: `Referral fee ${f.amount} USD paid`,
      occurredAt: f.paidAt,
    })
  table(
    {
      path: '10-broker-referral-partners/partner-activity-logs.json',
      module: 'Broker & Referral Partners',
      entity: 'PartnerActivityLog',
      description:
        'System activity log per partner (leads submitted, logins, stage notifications, notes, access changes, fee payments).',
      fk: { partnerId: 'ReferralPartner^', tenantId: 'Tenant', leadId: 'Lead?', actorUserId: 'User?' },
      enums: {
        activityType: [
          'LEAD_SUBMITTED',
          'STAGE_NOTIFICATION_SENT',
          'LOGIN',
          'STATUS_CHANGED',
          'PORTAL_ACCESS_REVOKED',
          'NOTE_ADDED',
          'FEE_PAID',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.4 Internal notes and system activity log per partner record',
        '1.4 Partner Activity Report',
      ],
    },
    plogs
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      .map((x, i) => ({ id: `partner_log_${String(i + 1).padStart(3, '0')}`, ...x })),
  )

  // tasks/notifications for realtor flow
  task({
    tenantId: 'tenant_004',
    title: 'Appraisal deadline passed - chase appraiser (934 Maple Grove)',
    taskTypeId: 'tasktype_offer',
    origin: 'REALTOR',
    status: 'ESCALATED',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-16', '22:00'),
    assignedUserId: 'user_042',
    assignedTeamId: 'team_009',
    createdBy: 'WORKFLOW',
    relatedModule: 'REALTOR',
    relatedEntityType: 'TRANSACTION',
    relatedEntityId: 'transaction_005',
    createdAt: at('2026-10-13', '15:00'),
    escalatedAt: at('2026-10-18', '15:00'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Confirm showing request for 77 Juniper Ridge (Sophie Larsen)',
    taskTypeId: 'tasktype_showing',
    origin: 'REALTOR',
    status: 'NEW',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-20', '23:00'),
    assignedUserId: 'user_022',
    assignedTeamId: 'team_004',
    createdBy: 'SYSTEM',
    relatedModule: 'REALTOR',
    relatedEntityType: 'SHOWING',
    relatedEntityId: 'showing_001',
    createdAt: at('2026-10-19', '14:06'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Review buyer offer draft with Elena (3301 Blue Spruce)',
    taskTypeId: 'tasktype_offer',
    origin: 'REALTOR',
    status: 'WAITING',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-21', '18:00'),
    assignedUserId: 'user_022',
    assignedTeamId: 'team_004',
    createdBy: 'USER',
    createdByUserId: 'user_022',
    relatedModule: 'REALTOR',
    relatedEntityType: 'OFFER',
    relatedEntityId: 'offer_010',
    createdAt: at('2026-10-19', '18:05'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Present offer comparison to Grace Liu (2 active offers)',
    taskTypeId: 'tasktype_offer',
    origin: 'REALTOR',
    status: 'IN_PROGRESS',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-21', '20:00'),
    assignedUserId: 'user_021',
    assignedTeamId: 'team_005',
    createdBy: 'SYSTEM',
    relatedModule: 'REALTOR',
    relatedEntityType: 'OFFER',
    relatedEntityId: 'offer_012',
    createdAt: at('2026-10-17', '18:10'),
  })
  task({
    tenantId: 'tenant_004',
    title: 'Respond to buyer offer on 1500 Harbor Lights (expires 10/21)',
    taskTypeId: 'tasktype_offer',
    origin: 'REALTOR',
    status: 'IN_PROGRESS',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-21', '19:00'),
    assignedUserId: 'user_042',
    assignedTeamId: 'team_009',
    createdBy: 'SYSTEM',
    relatedModule: 'REALTOR',
    relatedEntityType: 'OFFER',
    relatedEntityId: 'offer_009',
    createdAt: at('2026-10-18', '19:05'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Schedule final walkthrough - 615 Copper Canyon',
    taskTypeId: 'tasktype_showing',
    origin: 'REALTOR',
    status: 'NEW',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-11-10', '18:00'),
    assignedUserId: 'user_023',
    assignedTeamId: 'team_004',
    createdBy: 'WORKFLOW',
    relatedModule: 'REALTOR',
    relatedEntityType: 'TRANSACTION',
    relatedEntityId: 'transaction_001',
    createdAt: at('2026-10-02', '15:00'),
    visibleFrom: at('2026-11-06', '00:00'),
  })
  notify({
    tenantId: 'tenant_002',
    recipientId: 'user_021',
    priority: 'HIGH',
    type: 'NEW_OFFER',
    title: 'New offer on 77 Juniper Ridge Court',
    body: 'Cash offer submitted - expires in 72 hours.',
    sourceEntityType: 'OFFER',
    sourceEntityId: 'offer_012',
    createdAt: at('2026-10-17', '18:01'),
    readAt: at('2026-10-17', '18:30'),
  })
  notify({
    tenantId: 'tenant_004',
    recipientId: 'user_042',
    priority: 'CRITICAL',
    type: 'DEADLINE_MISSED',
    title: 'Appraisal deadline passed - transaction_005',
    body: 'Appraisal milestone is overdue for 934 Maple Grove Avenue.',
    sourceEntityType: 'TRANSACTION',
    sourceEntityId: 'transaction_005',
    createdAt: at('2026-10-17', '13:00'),
  })
  audit({
    tenantId: 'tenant_002',
    actorUserId: 'user_022',
    action: 'TRANSACTION_CANCELLED',
    entityType: 'TRANSACTION',
    entityId: 'transaction_006',
    changes: [{ field: 'status', oldValue: 'UNDER_CONTRACT', newValue: 'CANCELLED' }],
    occurredAt: at('2026-09-18', '21:00'),
  })
  audit({
    tenantId: 'tenant_002',
    actorUserId: 'user_021',
    action: 'OFFER_ACCEPTED',
    entityType: 'OFFER',
    entityId: 'offer_002',
    changes: [{ field: 'status', oldValue: 'COUNTERED', newValue: 'ACCEPTED' }],
    occurredAt: at('2026-10-04', '15:00'),
  })
  audit({
    tenantId: 'tenant_002',
    actorUserId: 'user_021',
    action: 'LISTING_PRICE_CHANGED',
    entityType: 'LISTING',
    entityId: 'listing_007',
    changes: [{ field: 'listPrice', oldValue: 469000, newValue: 459000 }],
    occurredAt: at('2026-09-22', '15:00'),
  })
  void fileUrl
  void mail
  void pct
  void SNAPSHOT
}
