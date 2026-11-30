import React from 'react';

/**
 * Medallions for the two offices, until they get painted art:
 *   voevoda   a sword on red (war)
 *   posadnik  a hanging seal on iron blue (the city's government)
 * Drawn in SVG so they stay crisp at any size.
 */
const GOLD = '#b08a3e';

const Sword = () => (
  <>
    <circle cx="12" cy="12" r="11" fill="#9b2f1e" stroke={GOLD} strokeWidth="1.3" />
    <circle cx="12" cy="12" r="9.3" fill="none" stroke="#d9bf7a" strokeWidth="0.5" opacity="0.6" />
    <path d="M12 3.6 L13.4 6 L13.4 15 L10.6 15 L10.6 6 Z" fill="#eee6d3" stroke="#4a3d2e" strokeWidth="0.5" strokeLinejoin="round" />
    <path d="M12 6.4 V14.4" stroke="#9c9280" strokeWidth="0.6" />
    <rect x="7.4" y="15" width="9.2" height="1.7" rx="0.85" fill="#d9bf7a" stroke="#6b5a42" strokeWidth="0.4" />
    <rect x="11.2" y="16.7" width="1.6" height="3.1" fill="#5c4033" />
    <circle cx="12" cy="20.3" r="1.25" fill="#d9bf7a" stroke="#6b5a42" strokeWidth="0.4" />
  </>
);

const Seal = () => (
  <>
    <circle cx="12" cy="12" r="11" fill="#3e566b" stroke={GOLD} strokeWidth="1.3" />
    <circle cx="12" cy="12" r="9.3" fill="none" stroke="#d9bf7a" strokeWidth="0.5" opacity="0.6" />
    <path d="M8.6 3.8 L12 9 L15.4 3.8" fill="none" stroke="#c9b896" strokeWidth="0.9" strokeLinecap="round" />
    <circle cx="12" cy="14" r="5.6" fill="#c9a24a" stroke="#7a5a1c" strokeWidth="0.8" />
    <circle cx="12" cy="14" r="4.2" fill="none" stroke="#8a6a26" strokeWidth="0.6" />
    <path d="M12 11.2 V16.8 M9.6 13.4 H14.4" stroke="#7a5a1c" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M8.3 11.6 A4.6 4.6 0 0 1 11 9.6" fill="none" stroke="#f3dc98" strokeWidth="0.7" opacity="0.7" />
  </>
);

export const OfficeIcon = ({ office, className = 'w-5 h-5', title }) => (
  <svg viewBox="0 0 24 24" className={`inline-block flex-shrink-0 ${className}`} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
    {title && <title>{title}</title>}
    {office === 'voevoda' ? <Sword /> : <Seal />}
  </svg>
);

export default OfficeIcon;
