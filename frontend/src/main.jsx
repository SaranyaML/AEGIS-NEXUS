import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Styles first, in cascade order: tokens → global primitives → shell layout → components.
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/dashboard.css';
import './styles/earth.css';
import './styles/risk.css';
import './styles/jarvis.css';
import './styles/travel.css';
import './styles/modules.css';
import './styles/frost.css';
import './styles/alpha.css';
import './styles/cave.css';
import './styles/typography.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
