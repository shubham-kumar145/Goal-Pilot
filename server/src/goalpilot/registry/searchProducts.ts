import { z } from 'zod';
import { define, pageUrl } from './_define';
import { searchProducts } from '../../modules/products.service';

export default define({
  name: 'searchProducts',
  description: 'Find products by name text, category (headphones, earbuds, speakers, smartwatches, phones, laptops, tablets, accessories), brand, price or stock.',
  inputSchema: z.object({
    q: z.string().optional().describe('Name text'), category: z.string().optional(), brand: z.string().optional().describe('Comma list ok'),
    minPrice: z.number().optional(), maxPrice: z.number().optional(), maxStock: z.number().optional(),
  }),
  permission: 'product.read',
  risk: 'safe',
  clicksSaved: (i) => 3 + Object.keys(i).length,
  title: (i) => `Find products${i.category ? ` in ${i.category}` : ''}${i.brand ? ` by ${i.brand}` : ''}${i.q ? ` matching "${i.q}"` : ''}`,
  page: (i) => pageUrl('products', i),
  async run(i) {
    const r = await searchProducts({ ...i, limit: 200, sort: 'name' });
    return {
      count: r.total, ids: r.items.map((p) => String(p._id)),
      items: r.items.slice(0, 30).map((p) => ({ id: String(p._id), name: p.name, brand: p.brand, price: p.price, stock: p.stock })),
    };
  },
  describe: (o) => `Found ${o.count} products`,
});
