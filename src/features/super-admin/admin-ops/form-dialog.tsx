'use client'

import { useId, useState } from 'react'
import { FilterSelect, type Option } from '@/components/admin/filter-bar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

export type FieldValue = string | boolean | string[]
export type FormValues = Record<string, FieldValue>

export interface FieldSpec {
  name: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'select' | 'switch' | 'date' | 'url' | 'multi'
  options?: readonly Option[]
  required?: boolean
  help?: string
  min?: number
  max?: number
  /** Returns an error message, or null when the value is fine. Runs after the built-in checks. */
  validate?: (value: FieldValue, values: FormValues) => string | null
}

/** The built-in checks: required, number range, https address, then the field's own. */
export function validateField(field: FieldSpec, values: FormValues): string | null {
  const value = values[field.name]
  const text = typeof value === 'string' ? value.trim() : ''
  if (field.required) {
    if (field.type === 'multi' && (!Array.isArray(value) || value.length === 0))
      return `Choose at least one ${field.label.toLowerCase()}`
    if (field.type !== 'multi' && field.type !== 'switch' && text === '')
      return `Enter ${field.label.toLowerCase()}`
  }
  if (field.type === 'number' && text !== '') {
    const n = Number(text)
    if (!Number.isFinite(n)) return `${field.label} must be a number`
    if (field.min !== undefined && n < field.min) return `${field.label} must be ${field.min} or more`
    if (field.max !== undefined && n > field.max) return `${field.label} must be ${field.max} or less`
  }
  if (field.type === 'url' && text !== '' && !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(text))
    return 'Enter an address that starts with https://'
  return field.validate ? field.validate(value, values) : null
}

/** Validates every field; the result maps a field name to its message. Empty means valid. */
export function validateForm(fields: readonly FieldSpec[], values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const message = validateField(field, values)
    if (message) errors[field.name] = message
  }
  return errors
}

/**
 * A small form in a dialog for the admin pages: text, number, date, address, select, switch and checkbox fields with
 * required, range and address checks. Nothing is submitted until every field is valid.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  initial,
  submitLabel,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  fields: readonly FieldSpec[]
  initial: FormValues
  submitLabel: string
  onSubmit: (values: FormValues) => void
}) {
  // The form remounts each time it opens, so it always starts from `initial`.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <FormBody
            fields={fields}
            initial={initial}
            submitLabel={submitLabel}
            onCancel={() => onOpenChange(false)}
            onSubmit={(values) => {
              onSubmit(values)
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormBody({
  fields,
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  fields: readonly FieldSpec[]
  initial: FormValues
  submitLabel: string
  onCancel: () => void
  onSubmit: (values: FormValues) => void
}) {
  const [values, setValues] = useState<FormValues>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const baseId = useId()
  const set = (name: string, value: FieldValue) => {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => {
      if (!current[name]) return current
      const next = { ...current }
      delete next[name]
      return next
    })
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const found = validateForm(fields, values)
        setErrors(found)
        if (Object.keys(found).length === 0) onSubmit(values)
      }}
    >
      <FieldGroup>
        {fields.map((field, index) => {
          const id = `${baseId}-${index}`
          const value = values[field.name]
          const error = errors[field.name]
          if (field.type === 'switch')
            return (
              <Field key={field.name} orientation="horizontal">
                <div className="flex flex-1 flex-col gap-1">
                  <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
                  {field.help && <FieldDescription>{field.help}</FieldDescription>}
                </div>
                <Switch id={id} checked={value === true} onCheckedChange={(v) => set(field.name, v)} />
              </Field>
            )
          return (
            <Field key={field.name} data-invalid={error ? true : undefined}>
              {field.type === 'select' ? (
                <>
                  <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
                  <FilterSelect
                    label={field.label}
                    value={typeof value === 'string' && value ? value : 'NONE'}
                    onValueChange={(v) => set(field.name, v === 'NONE' ? '' : v)}
                    options={[{ value: 'NONE', label: 'Choose an option' }, ...(field.options ?? [])]}
                  />
                </>
              ) : field.type === 'multi' ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-medium">{field.label}</legend>
                  {(field.options ?? []).map((option, i) => {
                    const checked = Array.isArray(value) && value.includes(option.value)
                    const optionId = `${id}-${i}`
                    return (
                      <div key={option.value} className="flex items-center gap-2">
                        <Checkbox
                          id={optionId}
                          checked={checked}
                          onCheckedChange={(on) => {
                            const current = Array.isArray(value) ? value : []
                            set(
                              field.name,
                              on ? [...current, option.value] : current.filter((v) => v !== option.value),
                            )
                          }}
                        />
                        <label htmlFor={optionId} className="text-sm">
                          {option.label}
                        </label>
                      </div>
                    )
                  })}
                </fieldset>
              ) : field.type === 'textarea' ? (
                <>
                  <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
                  <Textarea
                    id={id}
                    rows={3}
                    value={typeof value === 'string' ? value : ''}
                    aria-invalid={error ? true : undefined}
                    onChange={(e) => set(field.name, e.target.value)}
                  />
                </>
              ) : (
                <>
                  <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
                  <Input
                    id={id}
                    type={field.type === 'number' ? 'text' : field.type === 'date' ? 'date' : 'text'}
                    inputMode={field.type === 'number' ? 'decimal' : undefined}
                    value={typeof value === 'string' ? value : ''}
                    aria-invalid={error ? true : undefined}
                    onChange={(e) => set(field.name, e.target.value)}
                  />
                </>
              )}
              {field.help && <FieldDescription>{field.help}</FieldDescription>}
              {error && <FieldError errors={[{ message: error }]} />}
            </Field>
          )
        })}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{submitLabel}</Button>
      </DialogFooter>
    </form>
  )
}
