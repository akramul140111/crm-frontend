import { ArrowRightIcon } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AREAS,
  CAPABILITIES,
  CONTAINER,
  CRMS,
  SECURITY_POINTS,
  type Feature,
} from '@/features/landing/landing-content'

function Section({
  id,
  title,
  description,
  children,
  tinted = false,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
  tinted?: boolean
}) {
  return (
    <section id={id} className={`scroll-mt-16 py-16 md:py-20 ${tinted ? 'bg-muted/40' : ''}`}>
      <div className={`${CONTAINER} flex flex-col gap-10`}>
        <div className="flex max-w-2xl flex-col gap-2">
          <h2 className="text-3xl">{title}</h2>
          <p className="text-muted-foreground text-lg">{description}</p>
        </div>
        {children}
      </div>
    </section>
  )
}

function FeatureCard({ title, description, icon: Icon }: Feature) {
  return (
    <Card>
      <CardHeader>
        <span className="bg-primary/10 text-primary mb-2 grid size-10 place-items-center rounded-lg">
          <Icon className="size-5" aria-hidden />
        </span>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  )
}

export function LandingSections() {
  return (
    <>
      <Section
        id="platform"
        title="Four workspaces, one platform"
        description="Each role gets a workspace built for its job, with the same navigation, tables and controls throughout."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AREAS.map((area) => (
            <FeatureCard key={area.title} {...area} />
          ))}
        </div>
      </Section>

      <Section
        id="capabilities"
        tinted
        title="Built for governance from the first day"
        description="The foundations every other module depends on: access, isolation, workflow, compliance, AI and billing."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability) => (
            <FeatureCard key={capability.title} {...capability} />
          ))}
        </div>
      </Section>

      <Section
        id="crms"
        title="Two CRMs, one platform"
        description="Mortgage and Realtor pipelines run side by side, and licenses decide who sees which features."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          {CRMS.map((crm) => (
            <Card key={crm.title}>
              <CardHeader>
                <span className="bg-primary/10 text-primary mb-2 grid size-10 place-items-center rounded-lg">
                  <crm.icon className="size-5" aria-hidden />
                </span>
                <CardTitle>{crm.title}</CardTitle>
                <CardDescription>{crm.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="flex flex-wrap gap-2" aria-label={`${crm.title} default stages`}>
                  {crm.stages.map((stage, index) => (
                    <li key={stage}>
                      <Badge variant="secondary">
                        {index + 1}. {stage}
                      </Badge>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        id="security"
        tinted
        title="Security and audit you can rely on"
        description="Sensitive actions are controlled, recorded and never rewritten."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {SECURITY_POINTS.map((point) => (
            <FeatureCard key={point.title} {...point} />
          ))}
        </div>
      </Section>

      <section className="py-16 md:py-20">
        <div className={CONTAINER}>
          <div className="bg-brand-surface text-brand-surface-foreground ring-border flex flex-col items-start justify-between gap-6 rounded-2xl p-8 ring-1 md:flex-row md:items-center md:p-12">
            <div className="flex max-w-xl flex-col gap-2">
              <h2 className="text-3xl">Ready to open your workspace?</h2>
              <p className="text-brand-surface-foreground/80 text-lg">
                Sign in to reach the dashboard for your role.
              </p>
            </div>
            <Link href="/login" className={buttonVariants({ size: 'lg', variant: 'secondary' })}>
              Sign in
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
