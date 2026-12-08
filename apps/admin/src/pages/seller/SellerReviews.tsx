import { Stars } from '@shared/ui';
import { date } from '@shared/format';
import { DataTable, type Column } from '../../components/DataTable';
import { PageHeader } from '../../components/Layout';

const columns: Column[] = [
  { key: 'productName', header: 'Product' },
  { key: 'rating', header: 'Rating', render: (r) => <Stars value={r.rating} /> },
  { key: 'text', wrap: true, header: 'Review', render: (r) => <span className="block max-w-md">{r.text}</span> },
  { key: 'userName', header: 'By' },
  { key: 'createdAt', header: 'Date', render: (r) => date(r.createdAt) },
];

export default function SellerReviews() {
  return (
    <>
      <PageHeader title="Reviews" text="What shoppers say about your products." />
      <DataTable path="/seller/reviews" columns={columns} exportName="my-reviews" />
    </>
  );
}
