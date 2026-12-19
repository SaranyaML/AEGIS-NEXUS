import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function ChristmasPage() {
  return (
    <ModulePlaceholder
      moduleId="christmas"
      planned={[
        'Sample Christmas destinations you can fly to on the globe',
        'Current weather and winter risk for each destination',
        'Sample itineraries and estimated budgets, clearly labelled',
        'One-click hand-off to NEXUS Travel',
      ]}
    />
  );
}
