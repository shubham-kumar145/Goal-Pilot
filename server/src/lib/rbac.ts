// Role based access control: every action has one permission string.
export const ROLES = ['customer', 'seller', 'viewer', 'support', 'manager', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export const ADMIN_ROLES: Role[] = ['viewer', 'support', 'manager', 'admin'];

export type Permission =
  | 'dashboard.read' | 'order.read' | 'order.update' | 'order.cancel'
  | 'payment.read' | 'payment.retry'
  | 'refund.read' | 'refund.create' | 'refund.approve'
  | 'product.read' | 'product.update' | 'product.delete'
  | 'customer.read' | 'customer.block' | 'customer.contact'
  | 'coupon.read' | 'coupon.create' | 'coupon.update'
  | 'review.read' | 'review.update'
  | 'report.read' | 'report.export'
  | 'user.manage' | 'audit.read' | 'audit.export' | 'settings.read' | 'settings.update'
  | 'goalpilot.use' | 'approval.decide' | 'seller.portal' | 'banner.manage';

const VIEWER: Permission[] = [
  'dashboard.read', 'order.read', 'payment.read', 'refund.read', 'product.read', 'customer.read',
  'coupon.read', 'review.read', 'report.read', 'report.export', 'audit.read', 'goalpilot.use', 'settings.read',
];
const SUPPORT: Permission[] = [...VIEWER, 'order.update', 'payment.retry', 'refund.create', 'customer.contact', 'review.update'];
const MANAGER: Permission[] = [
  ...SUPPORT, 'order.cancel', 'refund.approve', 'product.update', 'product.delete', 'coupon.create', 'coupon.update', 'approval.decide', 'banner.manage',
];
const ADMIN: Permission[] = [...MANAGER, 'customer.block', 'user.manage', 'audit.export', 'settings.update'];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  customer: [],
  seller: ['seller.portal'],
  viewer: VIEWER,
  support: SUPPORT,
  manager: MANAGER,
  admin: ADMIN,
};

// Money limits per role (in rupees). Infinity = no limit.
export const REFUND_LIMIT: Record<Role, number> = {
  customer: 0, seller: 0, viewer: 0, support: 2000, manager: Infinity, admin: Infinity,
};

export const can = (role: Role, perm: Permission) => ROLE_PERMISSIONS[role]?.includes(perm) ?? false;

// Lowest role that holds a permission — used in "Ask a Manager" messages.
export function lowestRoleWith(perm: Permission): Role | null {
  for (const r of ADMIN_ROLES) if (can(r, perm)) return r;
  return null;
}

export const ROLE_LABEL: Record<Role, string> = {
  customer: 'Customer', seller: 'Seller', viewer: 'Viewer', support: 'Support', manager: 'Manager', admin: 'Admin',
};
