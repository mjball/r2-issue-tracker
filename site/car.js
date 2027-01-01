// The drawing at the top: a plain boxy SUV, seen from the side, with tape marks where the three main build problems sit.
var CAR = `<svg viewBox="0 0 800 350" role="img" aria-label="Side view of an SUV marked at the front door window, the seam between fender and door, and the rear bumper">
<defs><clipPath id="body"><path id="shape" d="M52 262Q34 260 34 240V176Q34 150 60 144L214 126L276 62Q288 50 306 50H672Q694 50 704 66L742 146Q750 156 750 172V240Q750 260 732 262H684A76 76 0 0 0 532 262H242A76 76 0 0 0 90 262Z"/></clipPath>
<clipPath id="glass"><path d="M240 128L291 75Q296 70 304 70H398V128Z"/></clipPath></defs>
<ellipse class="ground" cx="392" cy="318" rx="372" ry="9"/>
<use href="#shape" class="paint"/>
<g clip-path="url(#body)"><path class="shade" d="M0 196H800V280H0Z"/><path class="sill" d="M0 240H800V280H0Z"/><path class="lite" d="M34 152L214 131H750V137H214L34 158Z"/></g>
<path class="pane" d="M414 70H534V128H414ZM550 70H662Q674 70 679 80L702 128H550Z"/>
<path class="gapfill" d="M240 128L291 75Q296 70 304 70H398V128Z"/>
<g clip-path="url(#glass)"><path class="pane" d="M222 142L291 89L410 97V150H222Z"/><path class="edge" d="M222 142L291 89L410 97"/></g>
<path class="seam" d="M232 128Q226 190 240 240M406 60V240M406 240H512M542 128V160Q542 176 530 190M232 240H406M214 126L240 128M60 144Q120 150 214 142"/>
<path class="seam" d="M704 66L742 146M590 146h44v34h-44z"/>
<rect class="grip" x="352" y="148" width="38" height="9" rx="4.5"/><rect class="grip" x="490" y="148" width="38" height="9" rx="4.5"/>
<path class="mirror" d="M232 112h26q8 0 8 8v4q0 8-8 8h-18q-8 0-8-8z"/>
<rect class="lamp" x="40" y="162" width="11" height="38" rx="5.5"/><rect class="tail" x="738" y="164" width="9" height="40" rx="4.5"/>
<g id="wheel"><circle class="tyre" cx="166" cy="262" r="62"/><circle class="rim" cx="166" cy="262" r="41"/><path class="spoke" d="M166 262V223M166 262L203 250M166 262L189 293M166 262L143 293M166 262L129 250"/><circle class="hub" cx="166" cy="262" r="9"/></g>
<use href="#wheel" x="442"/>
<path class="scuff" d="M694 212l26-10M698 222l32-13M706 229l20-8"/>
<g class="mark" data-issue="Window separation"><path class="lead" d="M330 66V30"/><path class="tape" d="M306 66l46-7 2 15-46 7z"/><text x="330" y="20" text-anchor="middle">Window separation</text></g>
<g class="mark" data-issue="Panel gaps &amp; alignment"><path class="lead" d="M236 196L330 300"/><path class="tape" d="M212 180l46 6-2 15-46-6z"/><text x="336" y="312" text-anchor="start">Panel gaps</text></g>
<g class="mark" data-issue="Scuffs, dents &amp; paint"><path class="lead" d="M768 30V190L738 208"/><path class="tape" d="M686 226l44-15 5 14-44 15z"/><text x="788" y="20" text-anchor="end">Scuffs and dents</text></g>
</svg>`;
