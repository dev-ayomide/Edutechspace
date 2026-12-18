/** Plain-language names for the actions the database records. */
export const actionLabels: Record<string, string> = {
  invite_lead: 'Invited a stack lead',
  invite_student: 'Invited a student',
  assign_lead: 'Assigned a lead to a stack',
  remove_lead: 'Removed a lead from a stack',
  resend_invitation: 'Resent an invitation',
  revoke_invitation: 'Revoked an invitation',
  approve_application: 'Approved an application',
  reject_application: 'Rejected an application',
  set_role: 'Changed a role',
  withdraw: 'Student withdrew from a stack',
  grant_attempts: 'Gave extra attempts',
  issue_certificate: 'Certificate issued',
  revoke_certificate: 'Revoked a certificate',
  reissue_certificate: 'Reissued a certificate',
}
