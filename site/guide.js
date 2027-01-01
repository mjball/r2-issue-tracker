// The field guide: a drawing and an entry for each issue. Words and drawings are in plates.js; app.js supplies the reports.
var SAFETY = ['Brakes', 'Steering & suspension', 'Motors & drivetrain', 'Unintended acceleration', 'Driver assistance & cameras', 'Electrical & shutdowns', 'Battery & charging', 'Airbags & seatbelts'];
var slug = s => s.toLowerCase().replace(/[^a-z]+/g, '-');
{
// Everything here is our own fixed drawing, never report text, so it is safe to write as markup. The car is drawn once and reused.
const inside = CAR.match(/<g id="r2"[^>]*>([\s\S]*?)<\/g>\s*<g class="mark"/)[1], defs = CAR.match(/<defs>[\s\S]*?<\/defs>/)[0];
const spokes = '<g id="spokes"><path class="spoke" d="M0 -6V-17L-13.5 -36.5M0 -17L13.5 -36.5"/>' + [72, 144, 216, 288].map(a => `<use href="#y" transform="rotate(${a})"/>`).join('') + '<circle class="hub" r="10"/></g>';
const store = document.createElement('div'); store.className = 'store'; store.setAttribute('aria-hidden', 'true');
store.innerHTML = `<svg width="0" height="0">${defs.replace('</defs>', `<g id="plain">${inside}</g>${spokes}</defs>`)}</svg>`; document.body.prepend(store);
var HERO = CAR.replace(defs, '').replace(inside, '<use href="#plain"/>');
let made = 0;
// One callout style everywhere: a dot on the spot, a thin straight line, and a short label at the edge.
function figure(box, art, calls, words) {
  const f = document.createElement('div'), pc = (v, i) => (v - box[i]) / box[i + 2] * 100; f.className = 'plate'; f.style.aspectRatio = `${box[2]} / ${box[3]}`;
  if (words) { f.setAttribute('role', 'img'); f.setAttribute('aria-label', words); } else f.setAttribute('aria-hidden', 'true');
  f.innerHTML = `<svg viewBox="${box.join(' ')}" aria-hidden="true">${art}</svg>`;
  for (const [x, y, side, label, bare] of calls) {
    const X = pc(x, 0), Y = pc(y, 1), add = (c, css, t = '') => { const n = document.createElement('span'); n.className = c; n.style.cssText = css; n.textContent = t; f.append(n); };
    add('line', side === 't' ? `left:${X}%;top:16px;height:calc(${Y}% - 16px)` : `left:${X}%;top:${Y}%;bottom:16px`);
    if (!bare) add('dot', `left:${X}%;top:${Y}%`);
    add('label', `${side === 't' ? 'top' : 'bottom'}:8px;` + `left:${X}%;transform:translateX(-${X > 30 && X < 70 ? 50 : X}%)`, label);
  }
  return f;
}
var plate = (issue, big) => {
  const p = PLATES[issue], box = p.at || [0, 0, 160, 120], id = 'z' + ++made; let art = (p.at ? '<use href="#plain"/>' : '') + (p.art || p.in).replace(/open(?=["\)])/g, id + 'o');
  if (p.zoom) {
    const [x, y, X, Y, r, k] = p.zoom, small = r / k;
    art += `<clipPath id="${id}"><circle cx="${X}" cy="${Y}" r="${r}"/></clipPath><path class="zhalo" d="M${x} ${y + small}V${Y - r}"/><circle class="zhalo" cx="${x}" cy="${y}" r="${small}"/><path class="zline" d="M${x} ${y + small}V${Y - r}"/><circle class="zline" cx="${x}" cy="${y}" r="${small}"/>`
      + `<g clip-path="url(#${id})"><g transform="translate(${X} ${Y}) scale(${k}) translate(${-x} ${-y})"><use href="#plain"/>${p.art}</g></g><circle class="zhalo" cx="${X}" cy="${Y}" r="${r}"/><circle class="zline" cx="${X}" cy="${Y}" r="${r}"/>`;
  }
  return figure(box, art, p.call.map(c => p.zoom ? [...c, true] : c), big ? `Drawing. ${TEXT[issue][0]}` : '');
};
var whereOnCar = issue => figure([-6, 26, 660, 290], '<use href="#plain"/>', [[...PLATES[issue].spot, 't', PLATES[issue].call[0][3]]], `Side view of the R2, with a dot where this is usually found: ${TEXT[issue][2]}.`);
}
