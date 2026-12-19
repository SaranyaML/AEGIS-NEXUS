import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState.jsx';

export default function NotFound() {
  return (
    <div className="page">
      <section className="glass panel">
        <EmptyState
          icon={MapPinOff}
          title="Page not found"
          action={
            <Link to="/" className="btn btn-primary">
              Go to Command Centre
            </Link>
          }
        >
          <p>This location is off the map. Check the address or use the navigation.</p>
        </EmptyState>
      </section>
    </div>
  );
}
