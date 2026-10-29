import { NOW } from '@/mocks/communication/build'

const LOADED = Date.now()

/**
 * "Now" for the Communication pages. The sample data is a snapshot taken at one moment, with its consent end dates,
 * open requests and due dates measured from it, so the clock starts at that moment and runs forward from there for as
 * long as the page is open. A message or note made in a session always sorts after the sample data.
 */
export const communicationNow = () => NOW + (Date.now() - LOADED)
export const communicationNowIso = () => new Date(communicationNow()).toISOString()
