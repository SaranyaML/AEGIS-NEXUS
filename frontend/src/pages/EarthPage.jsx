import { useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function EarthPage() {
  const [params] = useSearchParams();
  const query = params.get('q');

  return (
    <ModulePlaceholder
      moduleId="earth"
      planned={[
        'CesiumJS globe with real imagery and terrain',
        'Location search with fly-to and coordinates',
        'Weather and winter-risk overlays',
        'Route visualisation for NEXUS Travel',
      ]}
    >
      {query && (
        <div className="notice glass" role="status">
          <Info size={18} aria-hidden="true" />
          <p>
            Search received for <strong>“{query}”</strong>. Location lookup is not built yet: it connects to the
            geocoding service in Phase 3, so no result is shown.
          </p>
        </div>
      )}
    </ModulePlaceholder>
  );
}
