export type TaskStatus = 'OPEN' | 'DONE' | 'CANCELLED';

export interface Task {
  id: string;
  leadId: string | null;
  title: string;
  description: string | null;
  dueAt: string | null;
  assigneeId: string | null;
  status: TaskStatus;
  completedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}
