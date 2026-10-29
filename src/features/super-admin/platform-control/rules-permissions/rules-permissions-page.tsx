'use client'

import { BanIcon, GridIcon, KeyRoundIcon, LayersIcon, ShieldCheckIcon, ShieldIcon } from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { permissionGroups } from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { PermissionGroupsPanel } from '@/features/super-admin/platform-control/rules-permissions/permission-groups-panel'
import { PermissionMatrixPanel } from '@/features/super-admin/platform-control/rules-permissions/permission-matrix-panel'
import { RolesPanel } from '@/features/super-admin/platform-control/rules-permissions/roles-panel'
import { platformCrumbs } from '@/features/super-admin/platform-control/shared/crumbs'
import type { CrmModule } from '@/lib/crm-module'
import { PERMANENTLY_DENIED_KEYS, rbacPermissions } from '@/mocks/platform-control/rbac-matrix'
import { useAppSelector } from '@/redux/hooks'
import { selectRoles } from '@/redux/platform-control/rules-permissions-slice'

/**
 * Platform-level roles and permissions, shared by both CRMs. Permission groups say which CRM they apply to,
 * and the matrix keeps CRM-specific groups apart from shared ones. `crm` is only the CRM the Super Admin is
 * browsing from.
 */
export function RulesPermissionsPage({ crm }: { crm: CrmModule }) {
  const roles = useAppSelector(selectRoles)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Global Role and Permissions"
        description={`The roles that exist and what each role may do, for the Mortgage CRM and the Realtor CRM together. You are browsing from the ${crmOption(crm).label}.`}
        crumbs={platformCrumbs(crm, 'Global Role and Permissions')}
      />

      <StatGrid>
        <StatCard
          label="Roles"
          value={roles.length}
          hint="Platform, internal, partner and customer"
          icon={ShieldIcon}
        />
        <StatCard
          label="Permission groups"
          value={permissionGroups.length}
          hint="Shared and CRM-specific"
          icon={LayersIcon}
        />
        <StatCard
          label="Permissions"
          value={rbacPermissions.length}
          hint="Each held at a scope per role"
          icon={KeyRoundIcon}
        />
        <StatCard
          label="Denied to every role"
          value={PERMANENTLY_DENIED_KEYS.length}
          hint="Cannot be changed"
          icon={BanIcon}
        />
      </StatGrid>

      <Tabs defaultValue="roles" className="gap-6">
        <TabsList>
          <TabsTrigger value="roles">
            <ShieldCheckIcon aria-hidden />
            Roles
          </TabsTrigger>
          <TabsTrigger value="groups">
            <LayersIcon aria-hidden />
            Permission Groups
          </TabsTrigger>
          <TabsTrigger value="matrix">
            <GridIcon aria-hidden />
            Permission Matrix
          </TabsTrigger>
        </TabsList>
        <TabsContent value="roles">
          <RolesPanel />
        </TabsContent>
        <TabsContent value="groups">
          <PermissionGroupsPanel />
        </TabsContent>
        <TabsContent value="matrix">
          <PermissionMatrixPanel crm={crm} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
