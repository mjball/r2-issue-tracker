// The field guide: a drawing and an entry for each issue. Words and drawings are in plates.js; app.js supplies the reports.
var SAFETY = ['Brakes', 'Steering & suspension', 'Motors & drivetrain', 'Unintended acceleration', 'Driver assistance & cameras', 'Electrical & shutdowns', 'Battery & charging', 'Airbags & seatbelts'];
var slug = s => s.toLowerCase().replace(/[^a-z]+/g, '-');
// One callout style everywhere: a dot on the spot, a thin straight line, and a short label at the edge.
// calls: [x%, y%, 't' or 'b', label, area]. With an area, the callout is a button that filters by it.
function figure(src, sizes, ratio, calls, words) {
  const make = (t, c, css = '', text = '') => { const n = document.createElement(t); n.className = c; n.style.cssText = css; n.textContent = text; return n; };
  const f = make('div', 'plate', `aspect-ratio:${ratio}`), img = make('img', ''); img.loading = 'lazy'; img.decoding = 'async'; img.alt = words; img.sizes = sizes; img.srcset = `art/${src}-s.webp 640w, art/${src}.webp ${src === 'car' ? 1600 : 1280}w`; img.src = `art/${src}.webp`; f.append(img);
  for (const [X, Y, side, label, area] of calls) {
    const to = area ? make('button', 'mark') : f, hide = n => (n.setAttribute('aria-hidden', 'true'), n);
    to.append(hide(make('span', 'line', side === 't' ? `left:${X}%;top:16px;height:calc(${Y}% - 16px)` : `left:${X}%;top:${Y}%;bottom:16px`)), hide(make('span', 'dot', `left:${X}%;top:${Y}%`)));
    const l = make('span', 'label', `${side === 't' ? 'top' : 'bottom'}:8px;left:${X}%;--s:-${X > 30 && X < 70 ? 50 : X}%`, label); if (!area) hide(l); to.append(l);
    if (area) { to.type = 'button'; to.dataset.area = area; f.append(to); }
  }
  return f;
}
var carFigure = () => { const f = figure('car', '(max-width: 820px) 100vw, 760px', '1840 / 1000', CAR_AREAS, 'The Rivian R2 drawn as an engraving, seen from the front left.'); f.firstChild.loading = 'eager'; return f; };
var plate = (issue, big) => figure(PLATES[issue].art, big ? '(max-width: 820px) 100vw, 640px' : '(max-width: 620px) 128px, 400px', '4 / 3', PLATES[issue].call, big ? `Drawing. ${TEXT[issue][0]}` : '');
// The side view shows 660 by 290 units of the car, starting at -6, 26.
var whereOnCar = issue => { const [x, y] = PLATES[issue].spot; return figure('side', '(max-width: 820px) 100vw, 580px', '660 / 290', [[(x + 6) / 6.6, (y - 26) / 2.9, 't', PLATES[issue].call[0][3]]], `Side view of the R2, with a dot where this is usually found: ${TEXT[issue][2]}.`); };
