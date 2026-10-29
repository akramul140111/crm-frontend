import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmPipelineBuilderData, type CrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'
import type { Pipeline, PipelineStatus, PipelineTemplate } from '@/mocks/pipeline-builder/types'

/**
 * Sample data of the Pipeline Builder pages, kept per CRM. Every action names the CRM, so a change can only
 * reach that product's templates and pipelines. A pipeline can only point at a template of its own CRM, and a
 * template that a pipeline was made from cannot be deleted. Everything is in memory for the tab: nothing is
 * sent to a server.
 */
export interface PipelineBuilderState {
  byCrm: Record<CrmModule, CrmPipelineBuilderData>
}

export const makeInitialPipelineBuilderState = (): PipelineBuilderState => ({
  byCrm: {
    mortgage: initialCrmPipelineBuilderData('mortgage'),
    realtor: initialCrmPipelineBuilderData('realtor'),
  },
})

interface Stamp {
  at: string
}

/** What a template form can change. Saving bumps the version. */
export type TemplateChanges = Partial<
  Pick<PipelineTemplate, 'name' | 'description' | 'pipelineType' | 'status' | 'stages'>
>
/** What a pipeline form can change. The tenant and the template are chosen when the pipeline is made. */
export type PipelineChanges = Partial<
  Pick<Pipeline, 'name' | 'description' | 'pipelineType' | 'status' | 'stages'>
>

export const pipelineBuilderSlice = createSlice({
  name: 'pipelineBuilder',
  initialState: makeInitialPipelineBuilderState,
  reducers: {
    // ---- Templates ----
    templateAdded: (state, action: PayloadAction<PipelineTemplate>) => {
      const { crm } = action.payload
      if (state.byCrm[crm].templates.some((t) => t.id === action.payload.id)) return
      state.byCrm[crm].templates.push(action.payload)
    },
    templateUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: TemplateChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const template = state.byCrm[crm].templates.find((t) => t.id === id)
      if (template) Object.assign(template, changes, { version: template.version + 1, updatedAt: at })
    },
    templateStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: PipelineStatus } & Stamp>,
    ) => {
      const { crm, id, status, at } = action.payload
      const template = state.byCrm[crm].templates.find((t) => t.id === id)
      if (template) Object.assign(template, { status, updatedAt: at })
    },
    /** Deletes a template, unless a pipeline of the same CRM was made from it. */
    templateDeleted: (state, action: PayloadAction<{ crm: CrmModule; id: string }>) => {
      const { crm, id } = action.payload
      const data = state.byCrm[crm]
      if (data.pipelines.some((p) => p.templateId === id)) return
      data.templates = data.templates.filter((t) => t.id !== id)
    },

    // ---- Pipelines ----
    /** Adds a pipeline, unless its template is not one of the same CRM. */
    pipelineAdded: (state, action: PayloadAction<Pipeline>) => {
      const pipeline = action.payload
      const data = state.byCrm[pipeline.crm]
      if (!data.templates.some((t) => t.id === pipeline.templateId)) return
      if (data.pipelines.some((p) => p.id === pipeline.id)) return
      data.pipelines.push(pipeline)
    },
    pipelineUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: PipelineChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const pipeline = state.byCrm[crm].pipelines.find((p) => p.id === id)
      if (pipeline) Object.assign(pipeline, changes, { version: pipeline.version + 1, updatedAt: at })
    },
    pipelineStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: PipelineStatus } & Stamp>,
    ) => {
      const { crm, id, status, at } = action.payload
      const pipeline = state.byCrm[crm].pipelines.find((p) => p.id === id)
      if (pipeline) Object.assign(pipeline, { status, updatedAt: at })
    },
    pipelineDeleted: (state, action: PayloadAction<{ crm: CrmModule; id: string }>) => {
      const { crm, id } = action.payload
      state.byCrm[crm].pipelines = state.byCrm[crm].pipelines.filter((p) => p.id !== id)
    },
  },
})

export const {
  templateAdded,
  templateUpdated,
  templateStatusChanged,
  templateDeleted,
  pipelineAdded,
  pipelineUpdated,
  pipelineStatusChanged,
  pipelineDeleted,
} = pipelineBuilderSlice.actions
export const pipelineBuilderReducer = pipelineBuilderSlice.reducer

type WithPipelineBuilder = { pipelineBuilder: PipelineBuilderState }
export const selectTemplates = (state: WithPipelineBuilder, crm: CrmModule) =>
  state.pipelineBuilder.byCrm[crm].templates
export const selectPipelines = (state: WithPipelineBuilder, crm: CrmModule) =>
  state.pipelineBuilder.byCrm[crm].pipelines
