// Generates simple, original SVG product pictures, so the demo needs no image files.
// Replace Product.images with real (royalty-free) photo URLs any time.
const COLORS: Record<string, [string, string]> = {
  headphones: ['#6366f1', '#a855f7'],
  earbuds: ['#0ea5e9', '#6366f1'],
  speakers: ['#f97316', '#ef4444'],
  smartwatches: ['#10b981', '#0ea5e9'],
  phones: ['#334155', '#6366f1'],
  laptops: ['#475569', '#0f172a'],
  accessories: ['#eab308', '#f97316'],
  tablets: ['#ec4899', '#8b5cf6'],
};

const SHAPES: Record<string, string> = {
  headphones: '<path d="M110 210v-40a90 90 0 0 1 180 0v40" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round"/><rect x="88" y="200" width="50" height="80" rx="18" fill="#fff"/><rect x="262" y="200" width="50" height="80" rx="18" fill="#fff"/>',
  earbuds: '<circle cx="150" cy="190" r="38" fill="#fff"/><rect x="138" y="200" width="24" height="80" rx="12" fill="#fff"/><circle cx="250" cy="190" r="38" fill="#fff"/><rect x="238" y="200" width="24" height="80" rx="12" fill="#fff"/>',
  speakers: '<rect x="130" y="110" width="140" height="190" rx="28" fill="#fff"/><circle cx="200" cy="240" r="40" fill="none" stroke="#0002" stroke-width="10"/><circle cx="200" cy="155" r="18" fill="#0002"/>',
  smartwatches: '<rect x="165" y="80" width="70" height="60" rx="10" fill="#fff8"/><rect x="165" y="260" width="70" height="60" rx="10" fill="#fff8"/><rect x="140" y="135" width="120" height="130" rx="30" fill="#fff"/><rect x="158" y="153" width="84" height="94" rx="18" fill="#0003"/>',
  phones: '<rect x="145" y="80" width="110" height="230" rx="22" fill="#fff"/><rect x="157" y="100" width="86" height="180" rx="10" fill="#0002"/><circle cx="200" cy="295" r="6" fill="#0003"/>',
  laptops: '<rect x="110" y="110" width="180" height="120" rx="10" fill="#fff"/><rect x="122" y="122" width="156" height="96" rx="4" fill="#0002"/><path d="M85 240h230l-15 30H100z" fill="#fff"/>',
  accessories: '<rect x="120" y="150" width="160" height="100" rx="20" fill="#fff"/><rect x="280" y="180" width="18" height="40" rx="6" fill="#fff"/><rect x="140" y="170" width="70" height="60" rx="8" fill="#0002"/>',
  tablets: '<rect x="120" y="90" width="160" height="220" rx="20" fill="#fff"/><rect x="134" y="106" width="132" height="182" rx="8" fill="#0002"/>',
};

export function productSVG(category: string, variant: number, title = '') {
  const [a, b] = COLORS[category] ?? ['#6366f1', '#ec4899'];
  const shape = SHAPES[category] ?? SHAPES.accessories;
  const angle = (variant * 47) % 360;
  const safe = title.replace(/[<>&"]/g, '').slice(0, 32);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${safe || category}">
<defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="400" height="400" fill="url(#g)"/>
<circle cx="${80 + variant * 60}" cy="70" r="90" fill="#ffffff14"/><circle cx="330" cy="${330 - variant * 30}" r="110" fill="#00000010"/>
<g transform="translate(0 ${variant === 2 ? 10 : 0}) ${variant === 3 ? 'rotate(-8 200 200)' : ''}">${shape}</g>
${safe ? `<text x="200" y="365" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="600" fill="#fff">${safe}</text>` : ''}
</svg>`;
}
