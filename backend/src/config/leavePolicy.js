// Annual leave allocation per type (days). Used for balance display and validation.
export const LEAVE_TYPES = {
  casual: { label: 'Casual Leave', annual: 12 },
  sick: { label: 'Sick Leave', annual: 10 },
  earned: { label: 'Earned Leave', annual: 15 },
  maternity: { label: 'Maternity Leave', annual: 182 },
  paternity: { label: 'Paternity Leave', annual: 15 },
  unpaid: { label: 'Unpaid Leave', annual: 30 },
};
export const LEAVE_TYPE_KEYS = Object.keys(LEAVE_TYPES);
export const DEPARTMENTS = ['Engineering', 'Human Resources', 'Sales', 'Marketing', 'Finance', 'Operations', 'Design', 'Support'];
