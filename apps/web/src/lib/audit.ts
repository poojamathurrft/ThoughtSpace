const LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'user.create': 'Added a team member',
  'user.update': 'Updated a team member',
  'user.resend_invite': 'Resent an invitation',
  'user.access_link': 'Created an invite or reset link',
  'user.deactivate': 'Deactivated a team member',
  'user.reactivate': 'Reactivated a team member',
  'user.delete': 'Deleted a team member',
  'project.create': 'Created a project',
  'project.update': 'Updated a project',
  'task.create': 'Created a task',
  'task.update': 'Updated a task',
  'points.reverse': 'Reversed a points entry',
  'idea.status': 'Changed an idea status',
  'assessment.create': 'Saved a growth review',
  'assessment.publish': 'Published a growth review',
  'reimbursement.review': 'Reviewed a reimbursement',
  'reimbursement.pay': 'Recorded a reimbursement payment',
  'report.monthly': 'Downloaded the monthly report',
  'report.intern': 'Downloaded an intern report',
  'report.internship': 'Generated an internship report',
  'report.final_assessment': 'Saved a final assessment',
  'settings.update': 'Changed settings',
};
/** Plain-language text for an audit action code. Unknown codes are tidied, never shown raw. */
export function auditLabel(code: string) {
  if (LABELS[code]) return LABELS[code];
  const t = code.replace(/[._]+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
