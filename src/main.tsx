import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { MuseumStoreProvider } from './store/museumStore';
import './styles/theme.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MuseumStoreProvider>
      <App />
    </MuseumStoreProvider>
  </React.StrictMode>,
);
