import type { Metadata } from 'next'
import { SetupTestPage } from '@/features/setup-test'

export const metadata: Metadata = { title: 'Setup test' }

export default function Home() {
  return <SetupTestPage />
}
