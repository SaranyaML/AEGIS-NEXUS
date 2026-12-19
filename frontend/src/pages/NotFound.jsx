import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState.jsx';

export default function NotFound() {
  return (
    <div className="page">
      <h1 className="sr-only">Page not found</h1>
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
