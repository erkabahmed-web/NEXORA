import React from 'react';

export default function AppFooter({ className = '' }) {
  return <footer className={`app-footer ${className}`.trim()}>
    Copyright © {new Date().getFullYear()} NEXORA System. All rights reserved.
  </footer>;
}
