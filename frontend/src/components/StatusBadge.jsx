export function AppointmentStatusBadge({ status }) {
  const map = {
    Waiting: 'badge badge-waiting',
    'In Progress': 'badge badge-inprogress',
    Completed: 'badge badge-completed',
    Cancelled: 'badge badge-cancelled',
  };
  return <span className={map[status] || 'badge badge-neutral'}>{status}</span>;
}
