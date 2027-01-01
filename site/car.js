// Our own simplified side view of an R2, drawn to its published length, height and wheelbase (4.05 units per inch).
// Not Rivian's artwork, and no logo. The tape marks are the areas of the car; app.js adds the counts.
var CAR = `<svg viewBox="0 0 810 372" role="img" aria-label="Side view of a Rivian R2 with a mark on each area of the car">
<defs><clipPath id="above"><path d="M0 0H810V274H0Z"/></clipPath>
<g id="wheel"><circle class="tyre" r="64"/><circle class="tread" r="60"/><circle class="rim" r="43"/><path id="y" class="spoke" d="M0 -6V-20L-12 -39M0 -20L12 -39"/><use href="#y" transform="rotate(72)"/><use href="#y" transform="rotate(144)"/><use href="#y" transform="rotate(216)"/><use href="#y" transform="rotate(288)"/><circle class="hub" r="8"/></g></defs>
<ellipse class="ground" cx="400" cy="320" rx="384" ry="8"/>
<path class="under" d="M70 232H745V276H70Z"/>
<path class="paint" d="M28 212V160Q28 146 42 141L72 132Q160 121 262 120H742L764 122Q772 134 776 160L780 212V240H60L28 212Z"/>
<path class="shade" d="M28 192Q400 206 779 192L780 240H60L28 212Z"/>
<path class="lite" d="M42 141L72 132Q160 121 262 120H430V125H262Q160 126 74 138Z"/>
<path class="clad" d="M232 238H552V276H232Z"/>
<path class="clad" d="M22 212Q24 205 40 205H92V262L70 272H52Q24 250 22 212Z"/><path class="clad" d="M694 202H782Q786 226 780 250L736 268H694Z"/>
<g clip-path="url(#above)"><circle class="clad" cx="158" cy="256" r="87"/><circle class="clad" cx="626" cy="256" r="87"/><circle class="well" cx="158" cy="256" r="74"/><circle class="well" cx="626" cy="256" r="74"/></g>
<path class="roof" d="M258 121L372 58Q388 49 408 49L694 52Q722 53 732 64L768 121Z"/>
<path class="paint" d="M566 62H597Q601 62 603 67L619 121H566Z"/>
<path class="pane" d="M298 116L386 66Q392 62 400 62H448V116ZM458 62H550Q558 62 558 70V108Q558 116 550 116H458ZM609 62H696Q712 62 718 70L742 115H632Q625 115 623 109Z"/>
<path class="glint" d="M330 116L402 62H420L352 116ZM486 116L516 62H528L500 116Z"/>
<path class="seam" d="M262 121Q256 180 262 238M454 121V238M574 62L592 121L594 158Q566 170 550 206L540 238M262 121H430"/>
<path class="mirror" d="M293 117V100Q294 91 304 91H320Q327 92 326 103L324 114H303V118Z"/>
<rect class="grip" x="394" y="139" width="40" height="9" rx="4.5"/><rect class="grip" x="524" y="139" width="38" height="9" rx="4.5"/>
<path class="grip" d="M728 168H762L757 186Q755 193 747 193H722Z"/>
<path class="lamp" d="M30 155Q31 145 42 141L74 133L66 146Q48 148 33 156Z"/><path class="tail" d="M730 134H769L773 147H738Q732 146 730 134Z"/><path class="tail" d="M736 229L782 225V229L736 233Z"/>
<use href="#wheel" x="158" y="256"/><use href="#wheel" x="626" y="256"/>
<g class="mark" data-area="Electronics and comfort"><path class="lead" d="M112 84V146"/><path class="tape" d="M92 143l40-5 2 13-40 5z"/><text x="112" y="74" text-anchor="middle">Electronics</text></g>
<g class="mark" data-area="Interior"><path class="lead" d="M372 32V96"/><path class="tape" d="M352 90l40-5 2 13-40 5z"/><text x="372" y="22" text-anchor="middle">Interior</text></g>
<g class="mark" data-area="Glass, doors and seals"><path class="lead" d="M660 32V78"/><path class="tape" d="M640 78l40-5 2 13-40 5z"/><text x="660" y="22" text-anchor="middle">Glass and doors</text></g>
<g class="mark" data-area="Body and paint"><path class="lead" d="M424 196V338"/><path class="tape" d="M402 188l44 5-2 14-44-5z"/><text x="424" y="360" text-anchor="middle">Body and paint</text></g>
<g class="mark" data-area="Wheels and driving"><path class="lead" d="M158 300V338"/><path class="tape" d="M138 292l40-5 2 14-40 5z"/><text x="158" y="360" text-anchor="middle">Wheels and driving</text></g>
<g class="mark" data-area="Handover"><path class="lead" d="M750 226V338"/><path class="tape" d="M730 214l42-6 2 14-42 6z"/><text x="806" y="360" text-anchor="end">Handover</text></g>
</svg>`;
