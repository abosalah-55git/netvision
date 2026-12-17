import React from "react";

const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.7 };

export const ICONS = {
  grid: <svg viewBox="0 0 24 24" {...P}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  pulse: <svg viewBox="0 0 24 24" {...P}><path d="M2 12h4l3-8 4 16 3-8h6"/></svg>,
  share: <svg viewBox="0 0 24 24" {...P}><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8 7.5l3 8M16 7.5l-3 8M8.5 6h7"/></svg>,
  server: <svg viewBox="0 0 24 24" {...P}><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/><circle cx="7.5" cy="16.5" r="1" fill="currentColor"/></svg>,
  trend: <svg viewBox="0 0 24 24" {...P}><path d="M3 17l5-6 4 3 6-8 3 4"/><path d="M17 6h4v4"/></svg>,
  target: <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>,
  branch: <svg viewBox="0 0 24 24" {...P}><circle cx="6" cy="5" r="2.3"/><circle cx="6" cy="19" r="2.3"/><circle cx="18" cy="12" r="2.3"/><path d="M6 7.3v9.4M8 6l7.7 4.8M8 18l7.7-4.8"/></svg>,
  bell: <svg viewBox="0 0 24 24" {...P}><path d="M18 9a6 6 0 10-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 004 0"/></svg>,
  doc: <svg viewBox="0 0 24 24" {...P}><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 12h7M9 16h7"/></svg>,
  gear: <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2.2 2.2M17.3 17.3l2.2 2.2M19.5 4.5l-2.2 2.2M6.7 17.3l-2.2 2.2"/></svg>,
  wifi: <svg viewBox="0 0 24 24" {...P}><path d="M2 9a15 15 0 0120 0M5.5 12.5a10 10 0 0113 0M9 16a5 5 0 016 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/></svg>,
  shield: <svg viewBox="0 0 24 24" {...P}><path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z"/></svg>,
  logout: <svg viewBox="0 0 24 24" {...P}><path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4"/><path d="M9 8l-4 4 4 4"/><path d="M5 12h9"/></svg>,
};

export function Icon({ name }) {
  return ICONS[name] || ICONS.grid;
}
