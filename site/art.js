// The projection screen uses the actual hourly shape of each run.
function paint(d) {
  let seed = 48;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const star = Array.from({ length: 80 }, () => {
    const x = rnd() * 820,
      y = rnd() * 145,
      r = 0.35 + rnd() * 1.05;
    return (
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      r +
      '" opacity="' +
      (0.3 + rnd() * 0.65) +
      '"/>'
    );
  }).join("");
  const audience = Array.from({ length: 21 }, (_, i) => {
    const x = 292 + i * 24 + rnd() * 12,
      y = 279 + rnd() * 46,
      s = (y - 228) / 87,
      fill = y < 298 ? "#252341" : "#141832";
    return (
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") scale(" +
      s +
      ')" fill="' +
      fill +
      '"><path d="M-15 38l1-25Q-12 3 0 3T14 13L18 38Z"/><ellipse cy="-3" rx="7.2" ry="9"/><path d="M-18 17h36v6h-36zM-17 21h4v24h-4zM13 21h4v24h-4z"/></g>'
    );
  }).join("");
  const cap = Math.ceil(Math.max(60, ...d.hours.flat()) / 100) * 100;
  const curves = d.hours.map((h, i) => {
    const path = h
      .map(
        (v, j) =>
          (j ? "L" : "M") + (436 + j * 12.5) + " " + (199 - (88 * v) / cap),
      )
      .join(" ");
    const focus = d.index === i;
    return (
      '<path d="' +
      path +
      (focus ? "L723 199H436Z" : "") +
      '" stroke="' +
      (focus ? "#af3d24" : "#766e83") +
      '" stroke-width="' +
      (focus ? 2.5 : 1.5) +
      '" fill="' +
      (focus ? "url(#ink)" : "none") +
      '" stroke-dasharray="' +
      (focus ? "none" : "4 3") +
      '"/>'
    );
  });
  const graph = curves.splice(d.index, 1)[0] + curves.join("");
  const lights = Array.from(
    { length: 11 },
    (_, i) =>
      '<circle cx="' +
      (300 + i * 10) +
      '" cy="' +
      (251 + Math.sin((Math.PI * i) / 10) * 8) +
      '" r="1.8" fill="#ffdf95"/>',
  ).join("");
  document.querySelector("#art").innerHTML = `<defs>
 <linearGradient id="sky" x1=".2" y1="0" x2=".38" y2="1"><stop stop-color="#18213f"/><stop offset=".31" stop-color="#554a75"/><stop offset=".54" stop-color="#d2746b"/><stop offset=".71" stop-color="#ffb165"/><stop offset="1" stop-color="#ffe9ba"/></linearGradient>
 <linearGradient id="ink" x2="0" y2="1"><stop stop-color="#f07b36"/><stop offset="1" stop-color="#f6b859" stop-opacity=".45"/></linearGradient>
 <linearGradient id="shade"><stop stop-color="#141731" stop-opacity=".82"/><stop offset=".54" stop-color="#292041" stop-opacity="0"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#fff6cd"/><stop offset="1" stop-color="#ffebbb"/></radialGradient>
 <filter id="paper"><feTurbulence baseFrequency=".5" numOctaves="2" stitchTiles="stitch"/></filter>
 </defs>
 <path fill="url(#sky)" d="M0 0h820v340H0z"/><g fill="#fff7dd">${star}</g>
 <path fill="#ffda8b" d="M338 235a45 45 0 1 1 90 0Z"/><g stroke="#ffefcc" stroke-width="1.3"><path d="M381 64h10m-5-5v10M742 26h12m-6-6v12M422 121h8m-4-4v8"/></g>
 <path fill="#bc625b" d="M0 196L143 152 227 216 269 208 324 222 366 208 418 235 489 209 560 222 600 193 624 197 685 165 719 171 820 103V340H0Z"/>
 <path fill="#7e485f" d="M0 195L83 209 167 185 218 199 242 222 292 219 323 233 366 241 410 230 460 239 540 225 634 199 752 207 785 190 820 180V340H0Z"/>
 <path fill="#493457" d="M0 224L110 186 284 231 357 253 501 259 703 233 756 213 820 212V340H0Z"/>
 <path fill="#282344" d="M0 255Q200 213 337 263T820 226V340H0Z"/>
 <path fill="#171a35" d="M0 270Q170 239 355 282T820 263V340H0Z"/>
 <path fill="url(#shade)" d="M0 0h820v340H0z"/>
 <g stroke="#171831" stroke-width="6"><path d="M421 228v69M740 228v72"/></g>
 <path stroke="#21203b" stroke-width="2" fill="none" d="M298 243v39m-3-33q56 21 109 0m352-4q35 13 76-22"/>${lights}
 <rect x="397" y="53" width="365" height="194" rx="3" fill="#231f39"/>
 <rect x="404" y="60" width="351" height="180" fill="url(#glow)"/>
 <g fill="#4b3141" font-family="DM, sans-serif" font-weight="740"><text x="433" y="90" font-size="14">Solar forecast</text><text text-anchor="end" x="724" y="90" font-size="12">0–${cap} W/m²</text>
 <path d="M436 111h288M436 155h288M436 199h288" stroke="#b2855c" stroke-width="1" fill="none" opacity=".44"/>
 ${graph}
 <g font-size="11" text-anchor="middle"><text x="436" y="218">00</text><text x="511" y="218">06</text><text x="586" y="218">12</text><text x="661" y="218">18</text><text x="724" y="218">23</text></g></g>
 <path d="M535 299L406 61H753L553 300Z" fill="#fff1b8" opacity=".065"/>
 ${audience}<path fill="#10142a" d="M492 340l17-43h41l20 43z"/><rect x="506" y="286" width="47" height="12" rx="3" fill="#12182c"/>
 <path fill="#14172d" d="M787 340q4-66 6-95q-28-4-26-38v-10q4-6 8-1l1 20q1 11 13 13v-59q7-10 13 0v41q12 1 11-29l7-4v37l-18 12 9 113Z"/>
 <path filter="url(#paper)" d="M0 0h820v340H0z" opacity=".07"/>
 `;
}
