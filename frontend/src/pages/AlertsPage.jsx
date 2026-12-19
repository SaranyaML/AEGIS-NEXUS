import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function AlertsPage() {
  return (
    <ModulePlaceholder
      moduleId="alerts"
      planned={[
        'Alerts generated from risk assessments, with priority levels',
        'Read / unread state and notification history',
        'Notification preferences',
        'Delivery through AWS SNS only once it is actually connected',
      ]}
    />
  );
}
