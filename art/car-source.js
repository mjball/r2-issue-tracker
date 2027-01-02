// Our own simplified side view of an R2. Key points were measured from a side photo, in that photo's pixels, then drawn by hand
// as plain shapes. Not Rivian's artwork, and no logo. The lines and dots mark the areas of the car; app.js adds the counts.
var CAR = `<svg viewBox="0 0 810 396" role="img" aria-label="Side view of a Rivian R2 with a mark on each area of the car">
<defs><clipPath id="bodyclip"><path d="M10 156Q15 150 24 147.5Q34 144 45 142.5L100 139Q130 136 150 134L185 133H634L638 138Q642 160 637 182L633 200H597V231H185L165 200L37 207H12Q6 185 8 160Z"/></clipPath>
<g id="wheel"><circle class="tyre" r="59.5"/><circle class="tread" r="55.5"/><circle class="rim" r="40.5"/><path id="y" class="spoke" d="M0 -6V-17L-13.5 -36.5M0 -17L13.5 -36.5"/><use href="#y" transform="rotate(72)"/><use href="#y" transform="rotate(144)"/><use href="#y" transform="rotate(216)"/><use href="#y" transform="rotate(288)"/><circle class="hub" r="10"/></g></defs>
<g id="r2" transform="translate(23.3 -19) scale(1.18)">
<ellipse class="ground" cx="322" cy="306" rx="318" ry="6"/>
<path class="under" d="M40 200H600V250H484V262H150V250H40Z"/>
<path class="paint" d="M10 156Q15 150 24 147.5Q34 144 45 142.5L100 139Q130 136 150 134L185 133H634L638 138Q642 160 637 182L633 200H597V231H185L165 200L37 207H12Q6 185 8 160Z"/>
<g clip-path="url(#bodyclip)"><path class="shade" d="M0 205H642V235H0Z"/><path class="lite" d="M8 160Q20 149 45 142.5L150 134H204L196 139L60 148Z"/></g>
<path class="paint" d="M466 72H511L531 121H633.5L638 138H460V125Z"/>
<path class="paint" d="M215 129H470V136H210ZM590 197H634V206H590Z"/><path class="clad" d="M28 207H42V256H33Z"/>
<path class="windscreen" d="M185 133L217 111L252 87.5L282 72Q289 68 297 67.5L296 74L204 135Z"/>
<path class="roof" d="M203 135L282 76Q290 70 297 67Q312 66 330 66L452 65L562 67.5L594 69.5Q604 70.5 608 75Q613 79 617 86L634 122.5H529Q524 122 522.5 117L509.5 74H469.5V124Q469 130 463 130.5L372 131.5L346 132.5Z"/>
<path class="pane" d="M210 132L291 78Q294 76.5 298 76.5H354Q357 76.5 356.5 79L345 131ZM378.5 76.5H467V124Q467 128.5 462 128.5L373.5 129.5ZM513 76.5H597Q600 76.5 601 79L615 117Q616 120 613 120H530Q526 120 524.5 116Z"/>
<path class="glint" d="M262 131L312 76.5H327L280 131ZM395 129L414 76.5H423L404 129ZM540 120L553 76.5H561L548 120Z"/>
<path class="seam" d="M40 157Q120 152 193 150M199 136Q191 148 191 168Q191 205 199 232M358 131Q354 150 355 232M484.5 74L491 120L496.5 145V168"/>
<path class="clad" d="M197 231.5H452V250H190L183 231.5Z"/><path class="sill" d="M188 233H450V236H189Z"/>
<path class="clad" d="M33 262L37 210Q41 194 47 185Q55 173 65 170Q80 165 100 165Q120 165 132 167.5Q143 170 150 177.5Q159 188 165 200L185 235L190 250H172L160 212Q140 178 101 178Q62 178 46 215L40 262Z"/>
<path class="clad" d="M448 231L462 197Q469 182 477 175Q486 168.5 497 167.5Q510 165 524 165H557Q570 167 577 174Q585 181 589.5 190L597 207V252L588 253L586 212Q566 178 527 178Q488 178 468 212L456 252H440Z"/>
<path class="well" d="M40 262L46 215Q62 177 101 177Q140 177 160 212L174 256V262ZM456 256L468 212Q488 177 527 177Q566 177 586 212L588 254Z"/>
<path class="clad" d="M12 207H37L33 262L12 250Q6 244 5 237L4 215Z"/><path class="clad" d="M593 203L637 197L641 200V216L639 230Q636 238 629.5 242L593 253Z"/>
<path class="mirror" d="M226 117Q229 113 240 113H252Q262 114 263 122L262 132Q262 135 257 135.5L236 136Q226 135 225 128Z"/><path class="roof" d="M263 119L275 120Q279 122 279 131H262Z"/>
<rect class="grip" x="312" y="152" width="29" height="6.5" rx="3.2"/><rect class="grip" x="446" y="150" width="30" height="6.5" rx="3.2"/>
<path class="grip" d="M597 191V177Q598 170 605 169.5L626 169Q626 176 622 182Q617 190 608 191Z"/>
<path class="lamp" d="M9.5 157.5H39.5Q39.5 162 36 165L10 169.5Z"/><path class="tail" d="M606 138H637.5Q640 143 639 149.5H613Q607 148 606 138Z"/><path class="tail" d="M603 225L635 223.5L633 228L603 229.5Z"/><path class="amber" d="M161 207H173V210H162.5Z"/>
<use href="#wheel" x="101.4" y="247"/><use href="#wheel" x="526.6" y="247"/></g>
<g class="mark" data-area="Electronics and comfort"><rect class="hit" x="92" y="136" width="52" height="52"/><path class="halo" d="M118 92V162"/><path class="lead" d="M118 92V162"/><circle class="dot" cx="118" cy="162" r="6.5"/><text x="118" y="82" text-anchor="middle">Electronics</text></g>
<g class="mark" data-area="Interior"><rect class="hit" x="368" y="82" width="52" height="52"/><path class="halo" d="M394 32V108"/><path class="lead" d="M394 32V108"/><circle class="dot" cx="394" cy="108" r="6.5"/><text x="394" y="22" text-anchor="middle">Interior</text></g>
<g class="mark" data-area="Glass, doors and seals"><rect class="hit" x="664" y="76" width="52" height="52"/><path class="halo" d="M690 32V102"/><path class="lead" d="M690 32V102"/><circle class="dot" cx="690" cy="102" r="6.5"/><text x="690" y="22" text-anchor="middle">Glass and doors</text></g>
<g class="mark" data-area="Body and paint"><rect class="hit" x="398" y="170" width="52" height="52"/><path class="halo" d="M424 362V196"/><path class="lead" d="M424 362V196"/><circle class="dot" cx="424" cy="196" r="6.5"/><text x="424" y="384" text-anchor="middle">Body and paint</text></g>
<g class="mark" data-area="Wheels and driving"><rect class="hit" x="117" y="294" width="52" height="52"/><path class="halo" d="M143 362V320"/><path class="lead" d="M143 362V320"/><circle class="dot" cx="143" cy="320" r="6.5"/><text x="143" y="384" text-anchor="middle">Wheels and driving</text></g>
<g class="mark" data-area="Handover"><rect class="hit" x="726" y="198" width="52" height="52"/><path class="halo" d="M752 362V224"/><path class="lead" d="M752 362V224"/><circle class="dot" cx="752" cy="224" r="6.5"/><text x="806" y="384" text-anchor="end">Handover</text></g>
</svg>`;
