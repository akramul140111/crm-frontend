// Module 22: HR attendance tracking + team communication (chat, announcements, meetings)
import { table, all, at, addDays, addMinutes, rng } from '../lib/ctx.mjs'

const OFFSET = { tenant_001: 6, tenant_002: 6, tenant_003: 4, tenant_004: 5 } // UTC offset (hours) for 9:00 local in October
const DAYS = [
  '2026-10-12',
  '2026-10-13',
  '2026-10-14',
  '2026-10-15',
  '2026-10-16',
  '2026-10-19',
  '2026-10-20',
]

export function run() {
  const users = all('User').filter(
    (u) =>
      ['tenant_001', 'tenant_002', 'tenant_003', 'tenant_004'].includes(u.tenantId) && u.status === 'ACTIVE',
  )
  const r = rng(7)
  const holidays = [
    ['tenant_003', '2026-10-12', "Indigenous Peoples' Day (observed)", 'user_030'],
    ['tenant_001', '2026-11-26', 'Thanksgiving', 'user_010'],
    ['tenant_002', '2026-11-26', 'Thanksgiving', 'user_020'],
    ['tenant_004', '2026-11-26', 'Thanksgiving', 'user_040'],
  ]
  table(
    {
      path: '22-hr-team-communication/holidays.json',
      module: 'HR & Team Communication',
      entity: 'Holiday',
      description: 'Holidays marked by authorized users.',
      fk: { tenantId: 'Tenant^', markedByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['8.2.5 mark holiday'],
    },
    holidays.map(([tenantId, date, name, by], i) => ({
      id: `holiday_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      date,
      name,
      markedByUserId: by,
    })),
  )
  const leave = [
    ['user_033', 'tenant_003', '2026-10-19', '2026-10-20', 'SICK', 'user_030'],
    ['user_022', 'tenant_002', '2026-10-16', '2026-10-16', 'PERSONAL', 'user_020'],
    ['user_043', 'tenant_004', '2026-10-15', '2026-10-15', 'PERSONAL', 'user_040'],
    ['user_013', 'tenant_001', '2026-11-03', '2026-11-05', 'VACATION', 'user_011'],
    ['user_021', 'tenant_002', '2026-10-30', '2026-10-30', 'PERSONAL', 'user_020'],
  ]
  table(
    {
      path: '22-hr-team-communication/leave-records.json',
      module: 'HR & Team Communication',
      entity: 'LeaveRecord',
      description:
        'Leave marked by HR admins/managers (INFERRED entity - the PDF only states "mark leave"; no leave-request workflow is specified).',
      fk: { userId: 'User^', tenantId: 'Tenant', markedByUserId: 'User' },
      enums: { leaveType: ['SICK', 'PERSONAL', 'VACATION'] },
      sourceType: 'INFERRED',
      pdfRefs: ['8.2.4 Attendance Statuses (Leave)', '8.2.5 mark leave'],
    },
    leave.map(([userId, tenantId, from, to, type, by], i) => ({
      id: `leave_${String(i + 1).padStart(3, '0')}`,
      userId,
      tenantId,
      startDate: from,
      endDate: to,
      leaveType: type,
      markedByUserId: by,
      markedAt: at(addDays(from, -1), '15:00'),
    })),
  )

  // Leave applications. Made-up examples for the Leave page (the owner asked for a full application flow; the PDF only says
  // "mark leave"). Each approved one points at the leave it made.
  const requests = [
    // [user, tenant, from, to, type, reason, status, appliedBy, appliedAt, decidedBy, decidedAt, note, cancelledBy, cancelledAt, leaveId]
    [
      'user_015',
      'tenant_001',
      '2026-11-23',
      '2026-11-27',
      'VACATION',
      'Family trip over the Thanksgiving week',
      'PENDING',
      'user_015',
      '2026-10-19T14:20:00Z',
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    [
      'user_014',
      'tenant_001',
      '2026-10-28',
      '2026-10-28',
      'PERSONAL',
      'Moving house, the movers come that morning',
      'PENDING',
      'user_014',
      '2026-10-20T13:05:00Z',
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    [
      'user_012',
      'tenant_001',
      '2026-12-21',
      '2026-12-31',
      'VACATION',
      'Year-end holiday with family',
      'DENIED',
      'user_012',
      '2026-10-08T16:40:00Z',
      'user_010',
      '2026-10-12T15:15:00Z',
      'Year-end closings are heavy. Please pick dates after January 5.',
      null,
      null,
      null,
    ],
    [
      'user_013',
      'tenant_001',
      '2026-11-03',
      '2026-11-05',
      'VACATION',
      'Visiting family out of state',
      'APPROVED',
      'user_013',
      '2026-10-30T15:10:00Z',
      'user_011',
      '2026-11-02T15:00:00Z',
      'Enjoy the trip.',
      null,
      null,
      'leave_004',
    ],
    [
      'user_011',
      'tenant_001',
      '2026-10-13',
      '2026-10-14',
      'SICK',
      'Flu, seeing a doctor today',
      'CANCELLED',
      'user_011',
      '2026-10-12T21:30:00Z',
      null,
      null,
      null,
      'user_011',
      '2026-10-13T14:00:00Z',
      null,
    ],
    [
      'user_023',
      'tenant_002',
      '2026-11-16',
      '2026-11-20',
      'VACATION',
      'Cousin’s wedding abroad',
      'PENDING',
      'user_023',
      '2026-10-18T15:45:00Z',
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    [
      'user_021',
      'tenant_002',
      '2026-10-30',
      '2026-10-30',
      'PERSONAL',
      'Dentist appointment',
      'APPROVED',
      'user_021',
      '2026-10-27T12:10:00Z',
      'user_020',
      '2026-10-29T15:00:00Z',
      null,
      null,
      null,
      'leave_005',
    ],
    [
      'user_022',
      'tenant_002',
      '2026-10-16',
      '2026-10-16',
      'PERSONAL',
      'Car in the shop all day',
      'APPROVED',
      'user_022',
      '2026-10-14T17:00:00Z',
      'user_020',
      '2026-10-15T15:00:00Z',
      null,
      null,
      null,
      'leave_002',
    ],
    [
      'user_021',
      'tenant_002',
      '2026-12-14',
      '2026-12-18',
      'VACATION',
      'Ski trip',
      'DENIED',
      'user_021',
      '2026-10-15T18:20:00Z',
      'user_020',
      '2026-10-16T14:30:00Z',
      'Two agents are already away that week. Please pick the week after.',
      null,
      null,
      null,
    ],
    [
      'user_033',
      'tenant_003',
      '2026-10-19',
      '2026-10-20',
      'SICK',
      'Fever, cannot come in',
      'APPROVED',
      'user_033',
      '2026-10-18T14:00:00Z',
      'user_030',
      '2026-10-18T15:00:00Z',
      null,
      null,
      null,
      'leave_001',
    ],
    [
      'user_031',
      'tenant_003',
      '2026-11-09',
      '2026-11-13',
      'VACATION',
      'Family visiting from abroad',
      'PENDING',
      'user_031',
      '2026-10-19T16:05:00Z',
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  ]
  table(
    {
      path: '22-hr-team-communication/leave-requests.json',
      module: 'HR & Team Communication',
      entity: 'LeaveRequest',
      description:
        'Leave applications of staff and what was decided on them (INFERRED entity, made-up examples - the PDF only states "mark leave"; the application flow was asked for by the product owner).',
      fk: {
        userId: 'User^',
        tenantId: 'Tenant',
        appliedByUserId: 'User',
        decidedByUserId: 'User?',
        cancelledByUserId: 'User?',
        leaveId: 'LeaveRecord?',
      },
      enums: {
        leaveType: ['SICK', 'PERSONAL', 'VACATION'],
        status: ['PENDING', 'APPROVED', 'DENIED', 'CANCELLED'],
      },
      sourceType: 'INFERRED',
      pdfRefs: ['8.2.4 Attendance Statuses (Leave)', '8.2.5 mark leave'],
    },
    requests.map(
      (
        [
          userId,
          tenantId,
          from,
          to,
          type,
          reason,
          status,
          appliedBy,
          appliedAt,
          decidedBy,
          decidedAt,
          note,
          cancelledBy,
          cancelledAt,
          leaveId,
        ],
        i,
      ) => ({
        id: `leave_request_${String(i + 1).padStart(3, '0')}`,
        userId,
        tenantId,
        startDate: from,
        endDate: to,
        leaveType: type,
        reason,
        status,
        appliedByUserId: appliedBy,
        appliedAt,
        decidedByUserId: decidedBy,
        decidedAt,
        decisionNote: note,
        cancelledByUserId: cancelledBy,
        cancelledAt,
        leaveId,
      }),
    ),
  )

  const recs = []
  for (const u of users) {
    for (const d of DAYS) {
      const off = OFFSET[u.tenantId]
      const isHoliday = holidays.find((h) => h[0] === u.tenantId && h[1] === d)
      const lv = leave.find((l) => l[0] === u.id && d >= l[2] && d <= l[3])
      const today = d === '2026-10-20'
      let status = 'PRESENT'
      let inMin = Math.floor(r() * 12)
      let outMin = 8 * 60 + 45 + Math.floor(r() * 30)
      let brk = 30 + Math.floor(r() * 15)
      if (isHoliday) status = 'HOLIDAY'
      else if (lv) status = 'LEAVE'
      else if (u.id === 'user_014' && d === '2026-10-20') {
        status = 'LATE'
        inMin = 47
      } else if (u.id === 'user_013' && today) status = 'ON_BREAK'
      else if (u.id === 'user_022' && ['2026-10-19', '2026-10-20'].includes(d)) status = 'REMOTE'
      else if (u.id === 'user_042' && d === '2026-10-13') {
        status = 'HALF_DAY'
        outMin = 4 * 60 + 10
        brk = 0
      } else if (u.id === 'user_041' && d === '2026-10-14') {
        status = 'ABSENT'
      } else if (u.id === 'user_014' && d === '2026-10-14') {
        status = 'MANUAL_CORRECTION_PENDING'
      } else if (u.id === 'user_021' && d === '2026-10-16') {
        status = 'BACK_FROM_BREAK'
      } else if (inMin > 9) status = 'LATE'
      const worked = !['HOLIDAY', 'LEAVE', 'ABSENT'].includes(status)
      const checkIn = worked
        ? at(d, `${String(9 + off).padStart(2, '0')}:${String(inMin).padStart(2, '0')}`)
        : null
      const noOut = today || status === 'MANUAL_CORRECTION_PENDING'
      const checkOut = worked && !noOut ? addMinutes(checkIn, outMin) : null
      const breaks =
        worked && brk && (!today || status === 'ON_BREAK')
          ? [
              {
                start: addMinutes(checkIn, status === 'ON_BREAK' ? 45 : 210),
                end: status === 'ON_BREAK' ? null : addMinutes(checkIn, 210 + brk),
              },
            ]
          : []
      const breakMinutes = breaks.reduce((s, b) => s + (b.end ? brk : 0), 0)
      recs.push({
        userId: u.id,
        tenantId: u.tenantId,
        roleId: u.roleId,
        teamId: u.primaryTeamId,
        date: d,
        status,
        captureMode: status === 'REMOTE' || r() > 0.7 ? 'MOBILE_APP' : 'WEB_APP',
        checkInAt: checkIn,
        checkOutAt: checkOut,
        breaks,
        breakMinutes,
        totalWorkMinutes: checkOut ? outMin - breakMinutes : null,
        remarks:
          status === 'MANUAL_CORRECTION_PENDING'
            ? 'Forgot to clock out'
            : status === 'HALF_DAY'
              ? 'Afternoon closing appointment off-site'
              : null,
        correctionId: null,
        approverUserId: null,
      })
    }
  }
  const att = recs.map((x, i) => ({ id: `attendance_${String(i + 1).padStart(3, '0')}`, ...x }))
  const corr = [
    [
      att.find((a) => a.userId === 'user_014' && a.date === '2026-10-14'),
      'Forgot to clock out',
      { checkOutAt: null },
      { checkOutAt: '2026-10-14T23:50:00Z' },
      'PENDING',
      'user_010',
    ],
    [
      att.find((a) => a.userId === 'user_021' && a.date === '2026-10-13'),
      'Clock-in failed on mobile app',
      { checkInAt: att.find((a) => a.userId === 'user_021' && a.date === '2026-10-13').checkInAt },
      { checkInAt: '2026-10-13T15:00:00Z' },
      'APPROVED',
      'user_020',
    ],
    [
      att.find((a) => a.userId === 'user_031' && a.date === '2026-10-15'),
      'Requested remote status',
      { status: 'PRESENT' },
      { status: 'REMOTE' },
      'REJECTED',
      'user_035',
    ],
  ]
  const corrRows = corr.map(([a, reason, oldV, newV, status, appr], i) => {
    const id = `attendance_correction_${String(i + 1).padStart(3, '0')}`
    a.correctionId = id
    a.approverUserId = appr
    if (status === 'APPROVED') Object.assign(a, newV)
    return {
      id,
      attendanceRecordId: a.id,
      tenantId: a.tenantId,
      requestedByUserId: a.userId,
      reason,
      previousValues: oldV,
      requestedValues: newV,
      status,
      approverUserId: appr,
      requestedAt: at(addDays(a.date, 1), '14:00'),
      decidedAt: status === 'PENDING' ? null : at(addDays(a.date, 2), '15:00'),
    }
  })
  // recompute work minutes after approved correction
  for (const a of att)
    if (a.checkOutAt && a.checkInAt)
      a.totalWorkMinutes =
        Math.round((new Date(a.checkOutAt) - new Date(a.checkInAt)) / 60000) - a.breakMinutes
  table(
    {
      path: '22-hr-team-communication/attendance-records.json',
      module: 'HR & Team Communication',
      entity: 'AttendanceRecord',
      description:
        'Daily attendance for internal users (web/mobile capture, breaks, total hours, PDF statuses incl. Late, Half Day, Leave, Absent, On Break, Remote, Holiday, Manual Correction Pending).',
      fk: {
        userId: 'User^',
        tenantId: 'Tenant^',
        roleId: 'Role',
        teamId: 'Team',
        correctionId: 'AttendanceCorrection?',
        approverUserId: 'User?',
      },
      enums: {
        status: [
          'PRESENT',
          'LATE',
          'HALF_DAY',
          'LEAVE',
          'ABSENT',
          'ON_BREAK',
          'BACK_FROM_BREAK',
          'REMOTE',
          'HOLIDAY',
          'MANUAL_CORRECTION_PENDING',
        ],
        captureMode: ['WEB_APP', 'MOBILE_APP', 'MANUAL'],
      },
      sourceType: 'PDF',
      pdfRefs: ['8.2.2 HR Tracking Module (8.2.2.1, Capture Modes, Data Fields, Statuses)'],
    },
    att,
  )
  table(
    {
      path: '22-hr-team-communication/attendance-corrections.json',
      module: 'HR & Team Communication',
      entity: 'AttendanceCorrection',
      description: 'Attendance correction requests with reason, previous/requested values and approver.',
      fk: {
        attendanceRecordId: 'AttendanceRecord1^',
        tenantId: 'Tenant',
        requestedByUserId: 'User',
        approverUserId: 'User',
      },
      enums: { status: ['PENDING', 'APPROVED', 'REJECTED'] },
      sourceType: 'PDF',
      pdfRefs: ['8.2.3 correction reason, approver', '8.2.5 correct attendance, approve corrections'],
    },
    corrRows,
  )

  // team communication
  const ch = [
    [
      'tenant_001',
      'team_002',
      'lending',
      'GROUP',
      ['user_010', 'user_011', 'user_012', 'user_013', 'user_015'],
    ],
    ['tenant_001', 'team_003', 'processing', 'GROUP', ['user_011', 'user_014', 'user_016']],
    [
      'tenant_001',
      null,
      'announcements',
      'ANNOUNCEMENT',
      ['user_010', 'user_011', 'user_012', 'user_013', 'user_014', 'user_015', 'user_016'],
    ],
    ['tenant_002', 'team_005', 'listings', 'GROUP', ['user_020', 'user_021', 'user_023']],
    ['tenant_003', null, 'natalie-samuel', 'DIRECT', ['user_031', 'user_032']],
  ]
  const chans = table(
    {
      path: '22-hr-team-communication/team-chat-channels.json',
      module: 'HR & Team Communication',
      entity: 'TeamChatChannel',
      description: 'Team chat, group chat, direct messages and announcement channels.',
      fk: { tenantId: 'Tenant^', teamId: 'Team?', memberUserIds: '[User]', createdByUserId: 'User' },
      enums: { channelType: ['GROUP', 'DIRECT', 'ANNOUNCEMENT'] },
      sourceType: 'PDF',
      pdfRefs: ['8.3 Team Communication - Team Chat, Team Group Chat, Team Announcement'],
    },
    ch.map(([tenantId, teamId, name, type, members], i) => ({
      id: `chat_channel_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      teamId,
      name,
      channelType: type,
      memberUserIds: members,
      createdByUserId: members[0],
      createdAt: at(addDays('2026-02-01', i * 10), '15:00'),
    })),
  )
  const msgs = [
    [1, 'user_012', 'Turner file: updated pay stub just came in via portal.', '2026-10-19T22:30:00Z'],
    [1, 'user_011', 'Great - Grace please prioritize review today.', '2026-10-20T13:10:00Z'],
    [
      2,
      'user_014',
      'Reviewing Turner pay stub now; appraisal for Alvarez still pending repair photos.',
      '2026-10-20T13:20:00Z',
    ],
    [
      2,
      'user_011',
      'Alvarez closes 10/30 - escalate to lender AE if no photos by Wed.',
      '2026-10-20T13:25:00Z',
    ],
    [4, 'user_021', 'Two offers on Juniper Ridge - presenting to Grace tomorrow.', '2026-10-17T18:30:00Z'],
    [4, 'user_020', 'Run net sheets for both and loop in Lucas.', '2026-10-17T18:40:00Z'],
    [4, 'user_023', 'Net sheets uploaded to the portal.', '2026-10-18T15:00:00Z'],
    [5, 'user_031', 'Bell file: UW needs VOD - can you request it today?', '2026-10-15T14:50:00Z'],
    [5, 'user_032', 'Requested; borrower says tomorrow.', '2026-10-15T15:10:00Z'],
    [
      1,
      'user_013',
      'Jasmine Wright is a hot LendingTree lead - SMS consent pending, calling instead.',
      '2026-10-19T17:00:00Z',
    ],
  ]
  table(
    {
      path: '22-hr-team-communication/team-chat-messages.json',
      module: 'HR & Team Communication',
      entity: 'TeamChatMessage',
      description: 'Messages in team chat channels.',
      fk: { channelId: 'TeamChatChannel^', tenantId: 'Tenant', senderUserId: 'User^' },
      sourceType: 'PDF',
      pdfRefs: ['8.3 Team Chat'],
    },
    msgs.map(([n, uid, body, when], i) => ({
      id: `chat_message_${String(i + 1).padStart(3, '0')}`,
      channelId: chans[n - 1].id,
      tenantId: chans[n - 1].tenantId,
      senderUserId: uid,
      body,
      sentAt: when,
    })),
  )
  table(
    {
      path: '22-hr-team-communication/team-announcements.json',
      module: 'HR & Team Communication',
      entity: 'TeamAnnouncement',
      description: 'Team announcements with acknowledgement tracking.',
      fk: {
        tenantId: 'Tenant^',
        channelId: 'TeamChatChannel?',
        postedByUserId: 'User^',
        acknowledgedByUserIds: '[User]',
      },
      sourceType: 'PDF',
      pdfRefs: ['8.3 Team Announcement'],
    },
    [
      [
        'tenant_001',
        'chat_channel_003',
        'user_010',
        'New HELOC pipeline is live',
        'Use the HELOC pipeline for all home equity requests starting today.',
        ['user_011', 'user_012', 'user_013'],
        '2026-10-09',
      ],
      [
        'tenant_001',
        'chat_channel_003',
        'user_010',
        'Thanksgiving office hours',
        'Office closed 11/26; processing desk on call.',
        ['user_014'],
        '2026-10-19',
      ],
      [
        'tenant_002',
        null,
        'user_020',
        'Q4 listing goals',
        'We are at 78% of the Q4 listing goal - push for 3 more listings.',
        ['user_021', 'user_022'],
        '2026-10-01',
      ],
      [
        'tenant_003',
        null,
        'user_030',
        'OFAC re-check reminder',
        'Mandatory OFAC re-check before every final approval.',
        ['user_033', 'user_034', 'user_035'],
        '2026-10-05',
      ],
    ].map(([tenantId, channelId, by, title, body, acks, date], i) => ({
      id: `announcement_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      channelId,
      postedByUserId: by,
      title,
      body,
      acknowledgedByUserIds: acks,
      postedAt: at(date, '15:00'),
    })),
  )
  table(
    {
      path: '22-hr-team-communication/team-meetings.json',
      module: 'HR & Team Communication',
      entity: 'TeamMeeting',
      description: 'Team meetings via 3rd-party integration (Zoom / Google Meet).',
      fk: {
        tenantId: 'Tenant^',
        organizerUserId: 'User^',
        attendeeUserIds: '[User]',
        integrationConfigurationId: 'IntegrationConfiguration?',
      },
      enums: { provider: ['ZOOM', 'GOOGLE_MEET'], status: ['SCHEDULED', 'COMPLETED', 'CANCELLED'] },
      sourceType: 'PDF',
      pdfRefs: ['8.3 Team meeting (call/video - 3rd party integration Zoom/Meets)'],
    },
    [
      [
        'tenant_002',
        'user_020',
        ['user_021', 'user_022', 'user_023'],
        'ZOOM',
        'Weekly sales meeting',
        '2026-10-19T15:30:00Z',
        'COMPLETED',
        'integration_config_014',
      ],
      [
        'tenant_002',
        'user_020',
        ['user_021', 'user_022', 'user_023'],
        'ZOOM',
        'Weekly sales meeting',
        '2026-10-26T15:30:00Z',
        'SCHEDULED',
        'integration_config_014',
      ],
      [
        'tenant_003',
        'user_035',
        ['user_031', 'user_032', 'user_033', 'user_034'],
        'GOOGLE_MEET',
        'Pipeline & conditions huddle',
        '2026-10-20T13:30:00Z',
        'COMPLETED',
        'integration_config_017',
      ],
      [
        'tenant_001',
        'user_011',
        ['user_012', 'user_013', 'user_014'],
        'ZOOM',
        'Stuck files review',
        '2026-10-21T15:00:00Z',
        'SCHEDULED',
        null,
      ],
    ].map(([tenantId, org, att2, provider, title, start, status, cfg], i) => ({
      id: `team_meeting_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      organizerUserId: org,
      attendeeUserIds: att2,
      provider,
      title,
      startsAt: start,
      endsAt: addMinutes(start, 45),
      status,
      joinUrl: `https://meet.example.com/mock/${i + 1}`,
      integrationConfigurationId: cfg,
    })),
  )
}
