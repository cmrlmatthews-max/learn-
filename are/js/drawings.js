/*
  ARE Cube: line drawings, one per division. Original technical drawings in a 200 x 104 box.
  Classes (styled in app.css): l thin line, h heavy line, a accent line, d dimension line,
  dd dash-dot, ds dashed, f accent tint, t small label, tb bold label.
  The strings are fixed text written here. No user data goes into them.
*/

const f = (n) => String(Math.round(n * 10) / 10);

/* Horizontal dimension string with oblique ticks. */
function dimH(x1, x2, y, label) {
  return '<g class="d">' +
    '<path d="M' + x1 + ' ' + y + 'H' + x2 + 'M' + f(x1 - 1.6) + ' ' + f(y + 1.6) + 'L' + f(x1 + 1.6) + ' ' + f(y - 1.6) +
    'M' + f(x2 - 1.6) + ' ' + f(y + 1.6) + 'L' + f(x2 + 1.6) + ' ' + f(y - 1.6) +
    'M' + x1 + ' ' + f(y - 3) + 'V' + f(y + 3) + 'M' + x2 + ' ' + f(y - 3) + 'V' + f(y + 3) + '"/>' +
    '<text class="t" x="' + f((x1 + x2) / 2) + '" y="' + f(y - 1.3) + '" text-anchor="middle">' + label + '</text></g>';
}

/* Vertical dimension string. */
function dimV(x, y1, y2, label) {
  const cy = (y1 + y2) / 2;
  return '<g class="d">' +
    '<path d="M' + x + ' ' + y1 + 'V' + y2 + 'M' + f(x - 1.6) + ' ' + f(y1 + 1.6) + 'L' + f(x + 1.6) + ' ' + f(y1 - 1.6) +
    'M' + f(x - 1.6) + ' ' + f(y2 + 1.6) + 'L' + f(x + 1.6) + ' ' + f(y2 - 1.6) +
    'M' + f(x - 3) + ' ' + y1 + 'H' + f(x + 3) + 'M' + f(x - 3) + ' ' + y2 + 'H' + f(x + 3) + '"/>' +
    '<text class="t" transform="rotate(-90 ' + f(x - 1.3) + ' ' + f(cy) + ')" x="' + f(x - 1.3) + '" y="' + f(cy) + '" text-anchor="middle">' + label + '</text></g>';
}

/* Level marker: a triangle on a datum line. */
function level(x, y, label, lineFrom, lineTo) {
  return '<g class="a">' +
    '<path class="dd" d="M' + lineFrom + ' ' + y + 'H' + lineTo + '"/>' +
    '<path d="M' + f(x - 2.6) + ' ' + f(y - 4.4) + 'H' + f(x + 2.6) + 'L' + x + ' ' + y + 'Z"/></g>' +
    '<text class="t" x="' + f(x + 4) + '" y="' + f(y - 0.6) + '">' + label + '</text>';
}

function pcm() {
  let clauses = '';
  const lens = [128, 124, 128, 116, 128];
  for (let i = 0; i < 5; i++) {
    const y = 28 + i * 6;
    clauses += '<text class="t" x="70" y="' + y + '">' + '1.' + (i + 1) + '</text><path class="l" d="M79 ' + f(y - 1) + 'H' + lens[i] + '"/>';
  }
  return '' +
    '<path class="l" d="M68 3H122L138 19V90"/>' +
    '<path class="h" d="M64 6H118L134 22V94H64Z"/><path class="l" d="M118 6V22H134"/>' +
    '<text class="tb" x="70" y="17">AGREEMENT</text><path class="l" d="M70 20H110"/>' +
    clauses +
    '<path class="a" d="M74 78q3-7 6-2t6-1 6 0"/>' +
    '<path class="l" d="M70 80H96M104 80H128"/><path class="a" d="M70.5 77l3 3m0-3l-3 3"/>' +
    '<text class="t" x="70" y="85">OWNER</text><text class="t" x="104" y="85">ARCHITECT</text>' +
    '<g class="a"><circle cx="119" cy="62" r="8"/><circle class="ds" cx="119" cy="62" r="5.6"/>' +
    '<path d="M119 57.4l1.4 3 3.2.4-2.4 2.2.7 3.2-2.9-1.7-2.9 1.7.7-3.2-2.4-2.2 3.2-.4z"/>' +
    '<path d="M114.5 69.5l-2.5 9 4-2 2 3 1-9.5M123.5 69.5l2.5 9-4-2-2 3"/></g>' +
    dimV(56, 6, 94, '11"') + dimH(64, 134, 99, '8½"') +
    '<g class="l"><path d="M30 19H70M30 40H70M34 62H64"/></g>' +
    '<text class="t" x="6" y="18">A PARTIES</text><text class="t" x="6" y="39">B SCOPE</text><text class="t" x="6" y="61">C FEE</text>' +
    '<path class="l" d="M127 62H146"/><text class="t" x="148" y="61">D SEAL</text>' +
    '<text class="t" x="148" y="86">REV 02</text>';
}

function pjm() {
  const rows = [
    ['PROGRAM', 50, 80, 1], ['SCHEMATIC', 75, 105, 1], ['DESIGN DEV', 100, 135, 1],
    ['CONSTR DOCS', 130, 160, 1], ['PERMIT', 135, 165, 0], ['BID', 155, 170, 1], ['CA', 170, 196, 1]
  ];
  let g = '';
  for (let i = 0; i <= 9; i++) {
    const x = 50 + i * 15;
    g += '<path class="l ds" d="M' + x + ' 15V90"/>';
    if (i < 9) g += '<text class="t" x="' + (x + 7.5) + '" y="11" text-anchor="middle">W' + (i + 1) + '</text>';
  }
  g += '<path class="d" d="M50 14H196"/>';
  let bars = '';
  let prev = null;
  rows.forEach((r, i) => {
    const y = 22 + i * 10.5;
    bars += '<text class="t" x="3" y="' + f(y + 1.3) + '">' + r[0] + '</text>';
    if (r[3]) bars += '<rect class="fa" x="' + r[1] + '" y="' + f(y - 2.6) + '" width="' + (r[2] - r[1]) + '" height="5.2"/>';
    else bars += '<rect class="l" x="' + r[1] + '" y="' + f(y - 2.6) + '" width="' + (r[2] - r[1]) + '" height="5.2"/><path class="a ds" d="M' + r[2] + ' ' + y + 'H176"/>';
    if (r[3]) {
      bars += '<path class="a" d="M' + r[2] + ' ' + f(y - 3.4) + 'l3.2 3.4-3.2 3.4-3.2-3.4z"/>';
      if (prev) {
        bars += '<path class="a" d="M' + prev[0] + ' ' + prev[1] + 'h2v' + f(y - prev[1] - 3) + 'h' + f(r[1] - prev[0] - 3 > 0 ? r[1] - prev[0] - 2 : 0) + '"/>';
      }
      prev = [r[2], y + 3];
    }
  });
  return g + bars +
    '<path class="h ds" d="M97 14V92"/><text class="tb" x="97" y="97" text-anchor="middle">TODAY</text>' +
    '<rect class="fa" x="4" y="94" width="9" height="3.6"/><text class="t" x="15" y="97.2">CRITICAL PATH</text>' +
    '<rect class="l" x="58" y="94" width="9" height="3.6"/><text class="t" x="69" y="97.2">FLOAT</text>' +
    '<path class="a" d="M118 96.7l2.8-3 2.8 3-2.8 3z"/><text class="t" x="125" y="97.2">MILESTONE</text>' +
    '<text class="t" x="168" y="97.2">52 WK</text>';
}

function pa() {
  return '' +
    /* contours */
    '<g class="l ds"><path d="M6 46C40 34 80 52 126 40S178 32 196 38"/><path d="M6 60C44 50 84 68 130 56S180 52 196 56"/><path d="M6 30C42 20 86 36 124 26S176 18 196 22"/></g>' +
    '<text class="t" x="8" y="44">412</text><text class="t" x="8" y="58">410</text><text class="t" x="8" y="28">414</text>' +
    /* street */
    '<path class="l" d="M2 91H198M2 101H198"/><path class="l dd" d="M2 96H198"/><text class="t" x="90" y="98.4">MAIN STREET</text>' +
    /* property line, setback, building */
    '<path class="h dd" d="M30 16L150 12L158 84L24 88Z"/>' +
    '<path class="a ds" d="M38 26L141 23L148 76L34 78Z"/>' +
    '<path class="fa2 h" d="M58 36H118V52H100V64H58Z"/><text class="tb" x="64" y="48">BLDG</text>' +
    /* sun path */
    '<path class="a ds" d="M40 54Q96 -4 152 54"/><circle class="a" cx="96" cy="25" r="2.6"/>' +
    '<path class="a" d="M96 19.4v-2.6M96 30.6v2.6M90.4 25h-2.6M101.6 25h2.6M92 21l-1.8-1.8M100 21l1.8-1.8"/>' +
    '<text class="t" x="102" y="21">SUN 12:00</text><text class="t" x="38" y="52">E</text><text class="t" x="148" y="52">W</text>' +
    /* north arrow */
    '<g class="l"><circle cx="182" cy="26" r="8"/><path class="h" d="M182 18L185.6 31 182 28.6 178.4 31Z"/></g><text class="tb" x="182" y="13.5" text-anchor="middle">N</text>' +
    /* dimensions */
    dimH(30, 150, 8, "120'-0\"") +
    '<text class="t" x="36" y="75" >SETBACK 15\'-0"</text><text class="t" x="30" y="86">PROPERTY LINE</text>' +
    '<g class="d"><path d="M150 88h40M150 86v4M160 86v4M170 86v4M190 86v4"/></g><text class="t" x="150" y="84.4">0   10  20   40</text>';
}

function ppd() {
  let treads = '';
  for (let x = 48; x <= 78; x += 3) treads += 'M' + x + ' 62V82';
  return '' +
    '<g class="l dd" style="opacity:.55"><path d="M40 4V96M170 4V96"/></g>' +
    '<g class="l"><circle cx="40" cy="98" r="3.4"/><circle cx="170" cy="98" r="3.4"/></g><text class="t" x="40" y="99.3" text-anchor="middle">A</text><text class="t" x="170" y="99.3" text-anchor="middle">B</text>' +
    /* exterior wall poche */
    '<path class="poche" fill-rule="evenodd" d="M40 16H170V88H40ZM44 20V84H166V20Z"/><path class="h" d="M40 16H170V88H40Z"/><path class="l" d="M44 20H166V84H44Z"/>' +
    /* partitions */
    '<path class="w" d="M99 20V44M99 56V84M99 58H106M118 58H140M152 58H166M132 58V84"/>' +
    /* windows */
    '<g class="win"><rect x="52" y="16" width="24" height="4"/><rect x="40" y="30" width="4" height="20"/><rect x="166" y="28" width="4" height="16"/><rect x="108" y="84" width="14" height="4"/><rect x="140" y="84" width="16" height="4"/><rect x="118" y="16" width="30" height="4"/></g>' +
    '<g class="l"><path d="M64 16v4M40 40h4M166 36h4M115 84v4M148 84v4M133 16v4"/></g>' +
    /* main door gap and swings */
    '<rect class="gap" x="60" y="84" width="12" height="4"/><path class="l" d="M60 84V72M72 84A12 12 0 0 0 60 72"/>' +
    '<path class="l" d="M99 44H87M99 56A12 12 0 0 1 87 44"/>' +
    '<path class="l" d="M106 58V46M118 58A12 12 0 0 0 106 46M140 58V46M152 58A12 12 0 0 0 140 46"/>' +
    /* stair */
    '<rect class="l" x="48" y="62" width="30" height="20"/><path class="l" d="' + treads + '"/><path class="a" d="M52 72H74M71 70l3 2-3 2M62 62l4 7-4 5 4 6"/>' +
    '<text class="t" x="49" y="60">UP</text>' +
    /* labels */
    '<text class="tb" x="56" y="38">LIVING</text><text class="tb" x="120" y="38">KITCHEN</text><text class="t" x="104" y="76">BR 1</text><text class="t" x="137" y="76">BR 2</text><text class="t" x="80" y="76">STAIR</text>' +
    dimH(40, 170, 7, "43'-4\"") + dimH(40, 99, 13, "16'-0\"") + dimH(99, 170, 13, "27'-4\"") +
    dimV(31, 16, 88, "24'-0\"") +
    '<text class="t" x="132" y="53">01</text>';
}

function pdd() {
  const x0 = 22;
  const strips = [
    ['bk', 22, 32], ['ai', 32, 37], ['in', 37, 44], ['sh', 44, 46.5], ['st', 46.5, 58], ['gw', 58, 61]
  ];
  let s = '';
  strips.forEach((p) => {
    const cls = { bk: 'hbrick', ai: 'none', in: 'hins', sh: 'fa', st: 'none', gw: 'fa' }[p[0]];
    s += '<rect class="' + (cls === 'none' ? 'l' : cls + ' l') + '" x="' + p[1] + '" y="10" width="' + f(p[2] - p[1]) + '" height="70"/>';
  });
  let studs = '';
  for (let y = 14; y < 78; y += 12) studs += 'M46.5 ' + y + 'L58 ' + (y + 10) + 'M58 ' + y + 'L46.5 ' + (y + 10);
  let bubbles = '';
  [['1', 27], ['2', 34.5], ['3', 40.5], ['4', 45.3], ['5', 52.2], ['6', 59.5]].forEach((b) => {
    bubbles += '<circle class="l" cx="' + b[1] + '" cy="5" r="2.5"/><text class="t" x="' + b[1] + '" y="6.3" text-anchor="middle" style="font-size:3px">' + b[0] + '</text>';
  });
  return bubbles + s + '<path class="l" d="' + studs + '" style="opacity:.55"/>' +
    /* coping and flashing at the top */
    '<path class="h a" d="M19 9H64"/><path class="a" d="M22 10l-3 6"/>' +
    /* floor slab */
    '<rect class="hconc l" x="58" y="54" width="42" height="6"/><path class="l" d="M44 54H58M44 60H58"/>' +
    /* foundation and grade */
    '<rect class="hconc l" x="28" y="80" width="22" height="14"/><rect class="hconc l" x="22" y="94" width="34" height="6"/>' +
    '<path class="h" d="M4 80H28"/><path class="l" d="M6 80l-3 4M12 80l-3 4M18 80l-3 4M24 80l-3 4"/>' +
    /* levels */
    level(112, 9, "T.O. PARAPET +26'-0\"", 64, 108) + level(112, 57, "L2  +12'-0\"", 100, 108) + level(112, 80, "L1  ±0'-0\"", 50, 108) +
    /* detail callout */
    '<circle class="a ds" cx="36" cy="34" r="8"/><path class="a ds" d="M44 31L140 32"/>' +
    '<circle class="a" cx="166" cy="40" r="25"/><text class="tb" x="166" y="11" text-anchor="middle">DETAIL 3</text>' +
    '<rect class="hbrick l" x="144" y="43.5" width="22" height="16"/><rect class="hbrick l" x="144" y="24" width="22" height="16"/>' +
    '<path class="l" d="M176 22V60"/>' +
    '<path class="h a" d="M141 45.5L144 43.5H172L176 34"/>' +
    '<circle class="a" cx="146" cy="41.7" r="1.2"/><circle class="l" cx="150" cy="46.2" r="1"/>' +
    '<text class="t" x="145" y="66.5">FLASHING</text>' +
    /* legend */
    '<text class="t" x="102" y="88">1 BRICK  2 AIR</text><text class="t" x="102" y="93">3 INSUL  4 SHTG</text><text class="t" x="102" y="98">5 STUD   6 GWB</text>' +
    '<text class="t" x="102" y="103">DETAIL 3 \u00b7 1\u00bd" = 1\'-0"</text>';
}

function ce() {
  let rows = '';
  const items = [1, 1, 1, 1, 0, 0];
  items.forEach((on, i) => {
    const y = 39 + i * 9;
    rows += '<rect class="l" x="125" y="' + f(y - 3.6) + '" width="5" height="5"/>' +
      (on ? '<path class="a h" d="M125.8 ' + f(y - 1) + 'l1.8 2 3.6-5.2"/>' : '') +
      '<path class="l" d="M134 ' + f(y - 0.4) + 'H' + (on ? 164 : 156) + '"/>' + (on ? '' : '<text class="tb" x="159" y="' + f(y + 0.6) + '">!</text>');
  });
  let ruler = '';
  for (let y = 8; y <= 96; y += 3) ruler += 'M180 ' + y + 'h' + ((y - 8) % 15 === 0 ? 4 : 2);
  return '' +
    '<path class="l dd" d="M56 12V76"/>' +
    '<path class="fa2 h" d="M24 62C24 34 40 22 56 22C72 22 88 34 88 62Z"/>' +
    '<path class="h" d="M14 62H98C101 62 101 68 97 68H15C11 68 11 62 14 62Z"/>' +
    '<path class="l" d="M50 23V62M62 23V62"/><path class="a" d="M30 56H82" /><path class="a ds" d="M30 52H82"/>' +
    '<path class="l" d="M33 48C35 40 40 35 46 32" /><circle class="a" cx="56" cy="46" r="5"/><text class="tb" x="56" y="47.6" text-anchor="middle" style="font-size:4.4px">CE</text>' +
    dimH(12, 100, 80, '10"') + dimV(6, 22, 68, '5½"') +
    '<text class="t" x="14" y="92">HARD HAT TYPE I</text>' +
    /* clipboard */
    '<rect class="h" x="116" y="8" width="58" height="88" rx="3"/>' +
    '<rect class="fa" x="134" y="4" width="22" height="10" rx="2"/><circle class="l" cx="145" cy="9" r="1.6"/>' +
    '<rect class="l" x="121" y="18" width="48" height="73"/>' +
    '<text class="tb" x="125" y="27">PUNCH LIST</text><path class="l" d="M125 30H165"/>' +
    rows +
    '<path class="d" d="M178 8V96' + ruler + '"/>' +
    '<text class="t" x="125" y="88">CLOSED 4 / 6</text>';
}

const DRAW = { pcm, pjm, pa, ppd, pdd, ce };

export function drawingMarkup(id) {
  const fn = DRAW[id];
  return fn ? fn() : '';
}

/* Build the drawing as an SVG element. The markup above is fixed text, so it is safe to parse. */
export function drawingEl(id) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 104');
  svg.setAttribute('class', 'dwg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const doc = new DOMParser().parseFromString('<svg xmlns="' + NS + '">' + drawingMarkup(id) + '</svg>', 'image/svg+xml');
  Array.from(doc.documentElement.childNodes).forEach((n) => svg.appendChild(document.importNode(n, true)));
  return svg;
}
