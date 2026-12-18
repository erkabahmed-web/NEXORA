import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import '@fontsource-variable/inter';
import './styles.css';
import './styles-report.css';

const rootElement = document.getElementById('root');

ReactDOM.createRoot(rootElement).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);

window.addEventListener('unhandledrejection', event => {
  console.error('NEXORA unhandled promise rejection', event.reason);
});

window.addEventListener('error', event => {
  console.error('NEXORA runtime error', event.error || event.message);
});
