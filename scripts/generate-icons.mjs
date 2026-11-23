// Genereert het logo en alle favicons/app-iconen uit één ontwerp.
// Gebruik: npm run icons
//
// Het logo: een lamp schijnt een lichtcirkel op de muur, met daarin de schaduw van
// een vlinder (een klassieke handschaduw: duimen in elkaar als lijfje, gespreide
// handen als vleugels). De hoeken eromheen zijn de zoeker van de camera:
// dezelfde hoeken als rond het camerabeeld in de app.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const BG = '#14110f';
const LAMP_LIGHT = '#ffe6ad';
const LAMP = '#f4bb52';
const LAMP_EDGE = '#c98a2b';
const SHADOW = '#14110f';

/**
 * Eén kant van de vlinder: een grote bovenvleugel, een kleinere ondervleugel en een voelspriet.
 * @param {-1 | 1} side -1 = links, 1 = rechts
 */
function wings(side) {
  const x = (dx) => 256 + side * dx;
  return `
        <ellipse cx="${x(88)}" cy="210" rx="66" ry="44" transform="rotate(${side * -32} ${x(88)} 210)"/>
        <ellipse cx="${x(64)}" cy="292" rx="48" ry="30" transform="rotate(${side * 36} ${x(64)} 292)"/>
        <path d="M${x(4)} 196 L${x(30)} 146" fill="none" stroke="${SHADOW}" stroke-width="10" stroke-linecap="round"/>`;
}

/**
 * @param {object} o
 * @param {number} [o.radius]   hoekafronding van de achtergrond (0 = vierkant)
 * @param {number} [o.scale]    schaal van de inhoud (maskable iconen hebben een veilige zone)
 * @param {boolean} [o.corners] zoekerhoeken tonen (weg bij heel kleine favicons)
 */
function logoSvg({ radius = 0, scale = 1, corners = true } = {}) {
  const spot = corners ? 168 : 214;
  const k = spot / 168; // de vlinder schaalt mee met de lichtcirkel
  const content = `
    <circle cx="256" cy="256" r="${spot}" fill="url(#lamp)"/>
    <g clip-path="url(#spot)" fill="${SHADOW}">
      <g transform="translate(256 256) scale(${k}) translate(-256 -238)">
        ${wings(-1)}
        ${wings(1)}
        <rect x="244" y="186" width="24" height="136" rx="12"/>
      </g>
    </g>
    ${
      corners
        ? `<g fill="none" stroke="${LAMP}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
      <path d="M88 148V88h60"/><path d="M364 88h60v60"/>
      <path d="M424 364v60h-60"/><path d="M148 424H88v-60"/>
    </g>`
        : ''
    }`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="lamp" cx="42%" cy="38%" r="70%">
      <stop offset="0" stop-color="${LAMP_LIGHT}"/>
      <stop offset="0.6" stop-color="${LAMP}"/>
      <stop offset="1" stop-color="${LAMP_EDGE}"/>
    </radialGradient>
    <clipPath id="spot"><circle cx="256" cy="256" r="${spot}"/></clipPath>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="${BG}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${content}
  </g>
</svg>
`;
}

const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

/** ICO-bestand met PNG's erin (ondersteund door alle huidige browsers). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

const rounded = logoSvg({ radius: 112 });
const fullBleed = logoSvg();
const maskable = logoSvg({ scale: 0.78 });
const small = logoSvg({ radius: 112, corners: false });

await mkdir('public/icons', { recursive: true });

const files = {
  'public/favicon.svg': small,
  'public/icons/logo.svg': rounded,
  'public/favicon.ico': ico(
    await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(small, size) }))),
  ),
  'public/icons/apple-touch-icon.png': await png(fullBleed, 180), // iOS rondt zelf af
  'public/icons/icon-192.png': await png(rounded, 192),
  'public/icons/icon-512.png': await png(rounded, 512),
  'public/icons/maskable-512.png': await png(maskable, 512),
};

for (const [path, data] of Object.entries(files)) {
  await writeFile(path, data);
  console.log('✓', path);
}
