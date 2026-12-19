import { useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function TravelPage() {
  const [params] = useSearchParams();
  const from = params.get('from');
  const to = params.get('to');

  return (
    <ModulePlaceholder
      moduleId="travel"
      planned={[
        'Start, destination, date and transport mode',
        'Road route and distance on the 3D globe',
        'Weather and winter risk sampled along the route',
        'Departure advice, checklist and an estimated budget (labelled as estimates)',
      ]}
    >
      {from && to && (
        <div className="notice glass" role="status">
          <Info size={18} aria-hidden="true" />
          <p>
            Route request received: <strong>{from} → {to}</strong>. Route planning is not built yet (Phase 6), so no
            distance or weather is shown.
          </p>
        </div>
      )}
    </ModulePlaceholder>
  );
}
