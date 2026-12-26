import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { CampaignProvider } from './storage/campaign-provider';
import './styles/global.css';
import './styles/guide.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CampaignProvider>
      <App />
    </CampaignProvider>
  </StrictMode>,
);
