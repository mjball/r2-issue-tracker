'use strict';
// Jokes stay in the header, the empty list and the thank-you. Never beside a report, since some describe crashes.
if (PERSONALITY) {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'fun.css' }));
  globalThis.NOTHING = 'No tickets here. Either all is well, or nobody has told the help desk.';
  const say = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
  say('tag', 'The unofficial help desk for the Rivian R2. See what owners are reporting, by issue, place, VIN range and date. Not connected to Rivian.');
  say('thanks', 'Ticket filed. Thank you!');
  // The mascot: a boxy little car on help desk duty, with a headset. Not a drawing of a real model.
  const box = document.createElement('template');
  box.innerHTML = `<svg viewBox="0 0 118 78" aria-hidden="true"><path d="M26 34V20q0-8 8-8h50q8 0 8 8v14" fill="#9fd0b6"/><path d="M33 33V22q0-4 4-4h19v15zM62 33V18h19q4 0 4 4v11z" fill="#12372a"/><rect x="12" y="32" width="94" height="30" rx="9" fill="#d5e8dc"/><rect x="20" y="60" width="17" height="14" rx="4" fill="#0a1f18"/><rect x="81" y="60" width="17" height="14" rx="4" fill="#0a1f18"/><circle cx="33" cy="45" r="7" fill="#fff"/><circle cx="85" cy="45" r="7" fill="#fff"/><circle cx="35" cy="46" r="3.4" fill="#12372a"/><circle cx="83" cy="46" r="3.4" fill="#12372a"/><path d="M50 50q9 7 18 0" fill="none" stroke="#12372a" stroke-width="3" stroke-linecap="round"/><path d="M14 36Q10 4 59 4t45 32" fill="none" stroke="#ffc53d" stroke-width="4"/><rect x="6" y="33" width="12" height="18" rx="5" fill="#ffc53d"/><rect x="100" y="33" width="12" height="18" rx="5" fill="#ffc53d"/><path d="M12 51q2 14 30 9" fill="none" stroke="#ffc53d" stroke-width="3"/><circle cx="43" cy="59" r="3.5" fill="#ffc53d"/></svg>`;
  document.querySelector('header h1').append(box.content);
}
