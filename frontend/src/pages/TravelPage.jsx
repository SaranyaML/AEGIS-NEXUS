import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function TravelPage() {
  return (
    <ModulePlaceholder
      moduleId="travel"
      planned={[
        'Start, destination, date and transport mode',
        'Road route and distance on the 3D globe',
        'Weather and winter risk sampled along the route',
        'Departure advice, checklist and an estimated budget (labelled as estimates)',
      ]}
    />
  );
}
