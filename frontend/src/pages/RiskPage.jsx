import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function RiskPage() {
  return (
    <ModulePlaceholder
      moduleId="risk"
      planned={[
        'Rule-based winter-risk score with published thresholds',
        'Contributing factors: temperature, visibility, wind, rain, humidity',
        'Historical comparison and location comparison charts',
        'Recommended precautions — estimates, never official warnings',
      ]}
    />
  );
}
