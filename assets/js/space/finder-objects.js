// Miniatures of the six things on this desk. Their adjacent button labels
// carry the accessible names. Reuse the embedded 64px print so this tiny
// album never starts a second, full thumbnail download during room boot.
const objects = {
  products: `
    <defs><linearGradient id="finder-project-blue" x2=".14" y2="1"><stop stop-color="#9ccaff"/><stop offset="1" stop-color="#477fc6"/></linearGradient></defs>
    <path fill="#376494" d="M6 14Q6 9 11 9h20l7 6h29q5 0 5 5v32H6z"/>
    <g class="finder-object__insert">
      <rect x="16" y="7" width="51" height="39" rx="4" fill="#f8fcff" stroke="#b3ccdf"/>
      <path stroke="#f07a51" stroke-width="3" stroke-linecap="round" d="M22 13h.2m4.8 0h.2m4.8 0h.2"/>
      <path stroke="#adc2dc" d="M16 18h51"/>
    </g>
    <path fill="url(#finder-project-blue)" stroke="#497fbe" d="M5 25q0-4 4-4h60q5 0 5 5l-3 27q0 5-5 5H12q-5 0-5-5z"/>
    <path fill="none" stroke="#f9fcff" stroke-width="2.7" d="m32 34-7 6 7 6m14-12 7 6-7 6m-5-15-5 18"/>`,
  reader: `
    <rect x="15" y="9" width="48" height="49" rx="4" transform="rotate(-9 39 34)" fill="#c3633e"/>
    <g class="finder-object__insert" transform="rotate(4 39 30)">
      <rect x="18" y="4" width="44" height="52" rx="3" fill="#fff9eb" stroke="#d5b89b"/>
      <path fill="#ae4d2e" d="M24 12h31v4H24z"/>
      <path stroke="#ba9b7e" stroke-width="1.6" d="M39 22h16m-16 5h16m-16 5h12M24 38h31M24 43h27M24 48h17"/>
      <path fill="#484034" d="m24 32 5-12h2l5 12h-3l-1-3h-5l-1 3zm4-5h3l-1.5-4z" fill-rule="evenodd"/>
    </g>
    <path fill="#dd8342" stroke="#99562d" d="m49 49-5 3 1-6 23-27 4 3z"/><path stroke="#fff0bf" stroke-width="1.3" d="m66 22 3 3"/>`,
  photos: `
    <g transform="rotate(-12 38 35)"><rect x="7" y="11" width="56" height="43" rx="2" fill="#fffcf5" stroke="#bbbab1"/><path fill="#547d73" d="M10 14h50v34H10z"/></g>
    <g class="finder-object__insert" transform="rotate(8 43 31)">
      <rect x="15" y="10" width="57" height="45" rx="2" fill="#fff" stroke="#b9c9bf"/>
      <image x="18" y="13" width="51" height="36" preserveAspectRatio="xMidYMid slice"/>
    </g>`,
  books: `
    <rect x="9" y="12" width="15" height="45" rx="3" fill="#316862"/>
    <rect x="25" y="4" width="16" height="53" rx="3" fill="#aa5338"/>
    <rect x="42" y="14" width="12" height="43" rx="2" fill="#cda250"/>
    <path stroke="#f8db93" stroke-width="1.5" d="M11 18h11m-11 3h11m-11 29h11m6-39h10m-10 36h10m-10 4h10m6-30h8m-8 30h8"/>
    <g class="finder-object__insert" transform="rotate(-13 68 56)">
      <rect x="58" y="9" width="13" height="47" rx="2" fill="#597999"/>
      <path stroke="#faead0" stroke-width="2" d="M60 15h9m-9 26h9m-9 9h9"/>
    </g>`,
  notes: `
    <defs><linearGradient id="finder-ochre" x2=".4" y2="1"><stop stop-color="#ffd27c"/><stop offset="1" stop-color="#d99631"/></linearGradient></defs>
    <path fill="#ba4728" d="M44 46h7v16l-3.5-3-3.5 3z"/>
    <rect x="16" y="7" width="46" height="50" rx="5" fill="#99643a"/>
    <rect x="19" y="44" width="42" height="11" rx="3" fill="#fff3c9"/>
    <rect x="16" y="4" width="46" height="48" rx="4" fill="url(#finder-ochre)" stroke="#b07a2d"/>
    <path stroke="#91562d" d="M22 5v46"/><path stroke="#654336" stroke-width="3" d="M54 4v49"/>
    <g class="finder-object__insert"><rect x="27" y="14" width="21" height="14" rx="1" fill="#fff3d8"/><path stroke="#a89475" d="M31 19h13m-13 4h9"/></g>`,
  welcome: `
    <rect x="8" y="11" width="63" height="44" rx="6" fill="#877ca6" transform="rotate(-6 39 33)"/>
    <g class="finder-object__insert" transform="rotate(5 39 33)">
      <rect x="8" y="10" width="64" height="44" rx="5" fill="#fffdfa" stroke="#c0b7cb"/>
      <image href="/images/cubxxw-avatar-96.webp" x="11" y="18" width="28" height="28"/>
      <path stroke="#756593" stroke-width="3" d="M42 23h18"/><path stroke="#baafc8" stroke-width="2" d="M42 30h23M42 36h16"/>
      <path stroke="#726889" stroke-width="3" d="M37 14h6"/>
    </g>`,
};

export function finderObject(app, photos = []) {
  let art = objects[app];
  if (app === 'photos') {
    const print = photos.find(photo=>photo.id==='fuji')?.wallPreview || photos[0]?.wallPreview;
    if (/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(print)) {
      art = art.replace('<image ', `<image href="${print}" `);
    }
  }
  return `<svg class="finder-object" aria-hidden="true" focusable="false" viewBox="0 0 80 64" width="80" height="64" stroke-linecap="round" stroke-linejoin="round">
    ${art}
  </svg>`;
}
