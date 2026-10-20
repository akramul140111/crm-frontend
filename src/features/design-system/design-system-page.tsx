import { ReviewStatus } from './review-status';
import { Badge, Button, Input } from '@/components/atoms';
import { Card, Field, PageHeader } from '@/components/molecules';
import { reviewCatalogue } from './catalogue';

export function DesignSystemPage() {
  return (
    <>
      <PageHeader
        title="Design system"
        description="Versioned component guidance and review evidence. All new UI must use semantic tokens and pass WCAG 2.2 AA review."
        actions={<Button>Request review</Button>}
      />

      <section aria-labelledby="principles" className="grid gap-4 lg:grid-cols-3">
        <Card title="Accessibility baseline">
          <p id="principles" className="text-muted-foreground">
            WCAG 2.2 AA, keyboard access, visible focus, semantic controls, and non-colour status cues.
          </p>
        </Card>
        <Card title="Theme safety">
          <p className="text-muted-foreground">
            Tenant branding is constrained to an accessible primary colour, logo, name, and favicon. Arbitrary
            CSS is not allowed.
          </p>
        </Card>
        <Card title="Release evidence">
          <p className="text-muted-foreground">
            Automated axe and Playwright checks are required; manual screen-reader and compliance review
            remain explicit.
          </p>
        </Card>
      </section>

      <section aria-labelledby="component-preview" className="mt-8">
        <h2 id="component-preview" className="text-lg font-semibold">
          Component preview
        </h2>
        <Card className="mt-3" title="Foundation controls">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Save changes</Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="danger">Delete</Button>
            <Badge tone="success">Active</Badge>
            <Badge tone="warning">Needs review</Badge>
          </div>
          <div className="mt-5 max-w-md">
            <Field label="Example field" hint="Labels and guidance stay associated with their control.">
              <Input placeholder="Enter a value" />
            </Field>
          </div>
        </Card>
      </section>

      <section aria-labelledby="review-catalogue" className="mt-8">
        <h2 id="review-catalogue" className="text-lg font-semibold">
          Review catalogue
        </h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {reviewCatalogue.map((record) => (
            <Card key={record.name} title={record.name} actions={<ReviewStatus state={record.state} />}>
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Version</dt>
                  <dd>{record.version}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Owner</dt>
                  <dd>{record.owner}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Accessibility</dt>
                  <dd>{record.accessibility}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Evidence</dt>
                  <dd>
                    <ul className="mt-1 list-disc pl-5">
                      {record.evidence.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}
