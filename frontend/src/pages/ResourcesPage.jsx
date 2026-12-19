import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function ResourcesPage() {
  return (
    <ModulePlaceholder
      moduleId="resources"
      planned={[
        'Estimated demand for shelters, blankets, food, water and medical help',
        'Every assumption shown next to the estimate',
        'Estimated demand kept separate from verified inventory',
      ]}
    />
  );
}
