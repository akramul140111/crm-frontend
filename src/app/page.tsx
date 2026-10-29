import type { Metadata } from 'next'
import { LandingPage } from '@/features/landing/landing-page'

export const metadata: Metadata = {
  title: 'Enterprise CRM for mortgage and real estate',
  description:
    'CLIQ CRM is a multi-tenant, white-label CRM with role-based access, pipelines, AI governance and compliance for Mortgage and Realtor businesses.',
}

export default function Home() {
  return <LandingPage />
}
