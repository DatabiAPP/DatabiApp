'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { deleteCompanyRole, type CustomCompanyRole } from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import CreateCompanyRoleDialog from '@/components/appModals/CreateCompanyRoleDialog';
import { Button } from '@/components/ui/button';
import { getLocaleTexts } from '@/i18n';
import type { CompanyRoleAssignment } from '@ikxvxn/databi-sharedtypes';

export default function CompanyCustomRolesTab({ companyId, roles, assignments, onSaved, onDeleted }: {
  companyId: string;
  roles: CustomCompanyRole[];
  assignments: CompanyRoleAssignment[];
  onSaved: (role: CustomCompanyRole) => void;
  onDeleted: (roleKey: string) => void;
}) {
  const { pages: { authorizationAdmin: text } } = getLocaleTexts();
  const [editor, setEditor] = useState<{ trigger: HTMLButtonElement; role?: CustomCompanyRole } | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<CustomCompanyRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmDeletion = async () => {
    if (!roleToDelete) return false;
    setError(null);
    try {
      await deleteCompanyRole(companyId, roleToDelete.key);
      onDeleted(roleToDelete.key);
      toast.success(text.companyRoleDeleted);
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      return false;
    }
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{text.customCompanyRoles}</h2>
        <Button type="button" onClick={event => setEditor({ trigger: event.currentTarget })}>
          {text.createCompanyRole}
        </Button>
      </div>
      {roles.length === 0 ? <p className="text-sm text-muted-foreground">{text.noCustomCompanyRoles}</p> : (
        <ul className="grid gap-2">
          {roles.map(role => {
            const count = assignments.filter(assignment => assignment.roleKey === role.key).length;
            return (
              <li key={role.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <h3 className="font-medium">{role.name}</h3>
                  <p className="text-sm text-muted-foreground">{text.companyRoleMembers(count)}</p>
                  {count > 0 ? <p className="text-sm text-muted-foreground">{text.companyRoleInUse}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" aria-label={`${text.editCompanyRole}: ${role.name}`}
                    onClick={event => setEditor({ trigger: event.currentTarget, role })}>
                    {text.editCompanyRole}
                  </Button>
                  <Button type="button" variant="destructive" aria-label={`${text.deleteCompanyRole}: ${role.name}`}
                    disabled={count > 0} onClick={() => { setError(null); setRoleToDelete(role); }}>
                    {text.deleteCompanyRole}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editor ? (
        <CreateCompanyRoleDialog
          companyId={companyId}
          role={editor.role}
          trigger={editor.trigger}
          onClose={() => setEditor(null)}
          onSaved={role => {
            onSaved(role);
            toast.success(editor.role ? text.companyRoleUpdated : text.companyRoleCreated);
            setEditor(null);
          }}
        />
      ) : null}
      <ConfirmModal
        open={roleToDelete !== null}
        onOpenChange={open => { if (!open) setRoleToDelete(null); }}
        intent={ConfirmModalIntent.Delete}
        title={text.deleteCompanyRole}
        description={roleToDelete ? text.confirmCompanyRoleDeletion(roleToDelete.name) : undefined}
        confirmText={text.deleteCompanyRole}
        onConfirm={confirmDeletion}
      >
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </ConfirmModal>
    </div>
  );
}
