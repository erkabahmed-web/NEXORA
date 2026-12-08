import React from 'react';

export default function AppFooter({ className = '' }) {
  if (className.split(/\s+/).includes('login-copyright')) {
    return <footer className={`app-footer ${className}`.trim()}>
      Copyright © {new Date().getFullYear()} NEXORA System. All rights reserved.
    </footer>;
  }

  return <footer className="app-footer corporate-footer">
    <div className="corporate-footer-main">
      <div className="corporate-footer-identity">
        <span className="corporate-footer-mark" aria-hidden="true">N</span>
        <div><strong>NEXORA</strong><span>Smart Business &amp; Inventory Management System</span></div>
      </div>
      <div className="corporate-footer-status" aria-label="System Status: Available">
        <span className="corporate-footer-status-dot" aria-hidden="true" />
        <span>System Status</span><strong>Available</strong>
      </div>
    </div>
    <div className="corporate-footer-bottom">
      <span>Copyright © {new Date().getFullYear()} NEXORA. All rights reserved.</span>
      <span>Application Version <strong>1.0.0</strong></span>
      <span>Powered by <strong>NEXORA Technology</strong></span>
    </div>
  </footer>;
}
