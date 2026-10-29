import { toast } from '@/components/ui/toast'

/** Short feedback after an action on the page. Messages say "in this session" where nothing is saved. */
export const notify = {
  success: (title: string, description?: string) => toast.add({ title, description, type: 'success' }),
  error: (title: string, description?: string) => toast.add({ title, description, type: 'error' }),
  info: (title: string, description?: string) => toast.add({ title, description, type: 'info' }),
}
