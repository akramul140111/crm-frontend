import { renderTemplate, sampleValues } from '@/features/super-admin/communication/shared/placeholders'
import { cn } from '@/lib/utils'

/**
 * How a template reads with sample values filled in. An email shows its subject above the body; a text shows as a
 * bubble. The values are samples, not a real contact's.
 */
export function TemplatePreview({
  channel,
  subject,
  body,
  className,
}: {
  channel: 'SMS' | 'EMAIL'
  subject: string | null
  body: string
  className?: string
}) {
  const values = sampleValues()
  return (
    <div
      className={cn('bg-muted/50 flex flex-col gap-2 rounded-xl border p-4 text-sm', className)}
      data-slot="template-preview"
    >
      {channel === 'EMAIL' ? (
        <>
          <p className="font-medium break-words">{renderTemplate(subject ?? '', values) || 'No subject'}</p>
          <p className="break-words whitespace-pre-wrap">
            {renderTemplate(body, values) || 'Nothing written yet.'}
          </p>
        </>
      ) : (
        <p className="bg-primary text-primary-foreground w-fit max-w-[90%] rounded-xl px-3 py-2 break-words whitespace-pre-wrap">
          {renderTemplate(body, values) || 'Nothing written yet.'}
        </p>
      )}
      <p className="text-muted-foreground text-xs">
        Sample values: Alex as the contact, Sofia Martinez as the sender.
      </p>
    </div>
  )
}
