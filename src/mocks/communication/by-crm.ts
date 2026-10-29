import type { CrmModule } from '@/lib/crm-module'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import type { CrmCommunicationData } from '@/mocks/communication/types'

/** A fresh deep copy of one CRM's communication data, so a store never shares a record with another store or CRM. */
export function initialCrmCommunicationData(crm: CrmModule): CrmCommunicationData {
  return structuredClone(crm === 'mortgage' ? mortgageCommunication : realtorCommunication)
}
