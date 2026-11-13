import { describe, expect, it } from 'vitest'
import {
  ALL_PHASES,
  DISPOSITIONS,
  MORTGAGE_PHASES,
  REALTOR_BUYER_PHASES,
  REALTOR_SELLER_PHASES,
  criterionById,
  dispositionLabel,
  phasesForPipeline,
} from '@/features/team-admin/workflow/phases'

describe('the phases of the documents', () => {
  it('has seven Mortgage phases, in the documents’ order', () => {
    expect(MORTGAGE_PHASES.map((p) => [p.number, p.name])).toEqual([
      ['1', 'Lead Intake'],
      ['2', 'Pre-Qualification'],
      ['3', 'Loan Type & Scenario Analysis'],
      ['4', 'Application & Processing'],
      ['5', 'Underwriting & Clear to Close'],
      ['6', 'Closing & Funding'],
      ['7', 'Post-Closing & Retention'],
    ])
  })

  it('has a buyer path and a seller path in the Realtor CRM, which differ only in phase 3', () => {
    expect(REALTOR_BUYER_PHASES.map((p) => p.number)).toEqual(['1', '2', '3A', '4', '5', '6', '7'])
    expect(REALTOR_SELLER_PHASES.map((p) => p.number)).toEqual(['1', '2', '3B', '4', '5', '6', '7'])
    expect(REALTOR_BUYER_PHASES.map((p) => p.name).filter((_, i) => i !== 2)).toEqual(
      REALTOR_SELLER_PHASES.map((p) => p.name).filter((_, i) => i !== 2),
    )
    expect(REALTOR_BUYER_PHASES[2].name).toBe('Buyer Workflow')
    expect(REALTOR_SELLER_PHASES[2].name).toBe('Seller Workflow')
  })

  it('gives every phase but the last at least one exit criterion, and the last none', () => {
    for (const phases of [MORTGAGE_PHASES, REALTOR_BUYER_PHASES, REALTOR_SELLER_PHASES]) {
      for (const phase of phases.slice(0, -1)) expect(phase.criteria.length).toBeGreaterThan(0)
      expect(phases.at(-1)?.criteria).toEqual([])
      expect(phases.at(-1)?.terminal).toBe(true)
    }
  })

  it('never reuses a criterion id, so a confirmation always means one thing', () => {
    const ids = ALL_PHASES.flatMap((p) => p.criteria.map((c) => c.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(ALL_PHASES.map((p) => p.id)).size).toBe(ALL_PHASES.length)
  })

  it('finds a criterion by its id, and nothing for an unknown one', () => {
    expect(criterionById('m1.engaged')?.label).toBe('Lead marked Engaged / Qualified for Review')
    expect(criterionById('m1.engaged')).toMatchObject({ kind: 'auto', attestable: true })
    expect(criterionById('nope')).toBeUndefined()
  })

  it('picks the phases a pipeline moves through, and none for a pipeline the documents do not describe', () => {
    expect(phasesForPipeline('MORTGAGE', 'PURCHASE')).toBe(MORTGAGE_PHASES)
    expect(phasesForPipeline('MORTGAGE', null)).toBe(MORTGAGE_PHASES)
    expect(phasesForPipeline('REALTOR', 'BUYER')).toBe(REALTOR_BUYER_PHASES)
    expect(phasesForPipeline('REALTOR', 'SELLER_LISTING')).toBe(REALTOR_SELLER_PHASES)
    expect(phasesForPipeline('REALTOR', 'CUSTOM')).toBeNull()
    expect(phasesForPipeline('REALTOR', null)).toBeNull()
    expect(phasesForPipeline('SOMETHING_ELSE', 'BUYER')).toBeNull()
  })
})

describe('why a lead leaves the line', () => {
  it('has reasons for each CRM, each ending the lead or keeping it for nurture', () => {
    for (const crm of ['MORTGAGE', 'REALTOR'] as const) {
      expect(DISPOSITIONS[crm].length).toBeGreaterThan(0)
      for (const d of DISPOSITIONS[crm]) expect(['DEAD', 'NURTURE']).toContain(d.status)
    }
  })

  it('names a reason, and nothing for none or an unknown one', () => {
    expect(dispositionLabel('MORTGAGE', 'NO_RESPONSE')).toBe('No response')
    expect(dispositionLabel('MORTGAGE', null)).toBeNull()
    expect(dispositionLabel('REALTOR', 'NOT_A_REASON')).toBeNull()
  })
})
