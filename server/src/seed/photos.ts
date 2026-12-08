// Real sample product photos (Unsplash, free to use under the Unsplash License: https://unsplash.com/license).
// They show the right KIND of product (Apple → iPhone/MacBook/iPad photos, JBL → JBL speakers, mice → mice...),
// not always the exact model. Staff and sellers can upload the exact product photo from the admin.
const u = (id: string) => `https://images.unsplash.com/photo-${id}?w=900&h=900&fit=crop&q=80&auto=format`;

const P = {
  headphones: ['1505740420928-5e560c06d30e', '1583394838336-acd977736f90', '1546435770-a3e426bf472b', '1484704849700-f032a568e944', '1618366712010-f4ae9c647dcb', '1487215078519-e21cc028cb29', '1599669454699-248893623440', '1612444530582-fc66183b16f7', '1524678606370-a47ad25cb82a'],
  airpods: ['1572569511254-d8f925fe2cbb', '1600294037681-c80b4cb5b434', '1606741965326-cb990ae01bb2'],
  galaxyBuds: ['1598331668826-20cecc596b86', '1590658268037-6bf12165a8df'],
  earbuds: ['1606220588913-b3aacb4d2f46', '1590658268037-6bf12165a8df', '1631176093617-63490a3d785a', '1598331668826-20cecc596b86'],
  sonyBuds: ['1631176093617-63490a3d785a'],
  echo: ['1507646227500-4d389b0012be'],
  homeSpeaker: ['1545454675-3531b543be5d'],
  speakers: ['1608043152269-423dbba4e7e1', '1558537348-c0f8e733989d', '1589003077984-894e133dabab'],
  appleWatch: ['1579586337278-3befd40fd17a', '1434493789847-2f02dc6ca35d', '1544117519-31a4b719223d'],
  roundWatch: ['1523275335684-37898b6baf30'],
  watches: ['1617043786394-f977fa12eddf', '1508685096489-7aacd43bd3b1', '1575311373937-040b8e1fd5b6'],
  iphone: ['1592750475338-74b7b21085ab', '1511707171634-5f897ff02aa9', '1580910051074-3eb694886505', '1565849904461-04a58ad377e0'],
  galaxyPhone: ['1610945265064-0e34e5519bbf'],
  phones: ['1598327105666-5b89351aff97', '1601784551446-20c9e07cdbdb', '1610945265064-0e34e5519bbf'],
  macbook: ['1611186871348-b1ce696e52c9', '1496181133206-80ce9b88a853', '1517336714731-489689fd1ca8'],
  laptops: ['1588872657578-7efd1f1555ed', '1618424181497-157f25b6ddd5', '1525547719571-a2d4ac8945e2', '1603302576837-37561b2e2302'],
  ipad: ['1544244015-0df4b3ffc6b0', '1561154464-82e9adf32764', '1623126908029-58cb08a2b272', '1585790050230-5dd28404ccb9'],
  tablets: ['1527698266440-12104e498b76', '1589739900243-4b52cd9b104e', '1585790050230-5dd28404ccb9'],
  powerBank: ['1609091839311-d5365f9ff1c5'],
  charger: ['1583863788434-e58a36330cf0'],
  mouse: ['1527864550417-7fd91fc51a46', '1615663245857-ac93bb7c39e7'],
  keyboard: ['1587829741301-dc798b83add3', '1625948515291-69613efd103f'],
  laptopStand: ['1618424181497-157f25b6ddd5'],
};

/** Pick the photo set that fits this product best. */
function pools(name: string, brand: string, category: string): string[][] {
  const n = `${brand} ${name}`.toLowerCase();
  const apple = brand.toLowerCase() === 'apple';
  switch (category) {
    case 'headphones': return [P.headphones];
    case 'earbuds': return apple ? [P.airpods] : /galaxy buds/.test(n) ? [P.galaxyBuds, P.earbuds] : /sony/.test(n) ? [P.sonyBuds, P.earbuds] : [P.earbuds];
    case 'speakers': return /echo/.test(n) ? [P.echo, P.homeSpeaker] : /sound feast|soundbar|home/.test(n) ? [P.homeSpeaker, P.speakers] : [P.speakers];
    case 'smartwatches': return apple ? [P.appleWatch] : /garmin|forerunner|halo|round/.test(n) ? [P.roundWatch, P.watches] : [P.watches];
    case 'phones': return apple ? [P.iphone] : /samsung/.test(n) ? [P.galaxyPhone, P.phones] : [P.phones];
    case 'laptops': return apple ? [P.macbook] : [P.laptops];
    case 'tablets': return apple ? [P.ipad] : [P.tablets];
    case 'accessories':
      if (/power ?bank/.test(n)) return [P.powerBank];
      if (/charger|adapter|cable/.test(n)) return [P.charger];
      if (/mouse/.test(n)) return [P.mouse];
      if (/keyboard/.test(n)) return [P.keyboard];
      if (/stand/.test(n)) return [P.laptopStand];
      return [];
    default: return [];
  }
}

/** Up to 3 photo URLs for a product (different start per product, so lists don't look repeated). Empty = keep the drawn picture. */
export function samplePhotos(name: string, brand: string, category: string, index = 0): string[] {
  const ps = pools(name, brand, category);
  if (!ps.length) return [];
  const [main, ...rest] = ps;
  const first = main[index % main.length];
  const others = [...main.filter((x) => x !== first), ...rest.flat()].filter((x, i, a) => x !== first && a.indexOf(x) === i);
  const rot = index % Math.max(1, others.length);
  return [first, ...others.slice(rot), ...others.slice(0, rot)].slice(0, 3).map(u);
}
