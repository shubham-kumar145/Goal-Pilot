// The Action Registry: the ONLY things GoalPilot (and Gemini) can do.
// Add a new action = add one file here and list it below.
import type { ActionDef } from '../types';
import navigate from './navigate';
import highlight from './highlight';
import searchOrders from './searchOrders';
import getOrder from './getOrder';
import updateOrderStatus from './updateOrderStatus';
import cancelOrder from './cancelOrder';
import searchPayments from './searchPayments';
import explainPayment from './explainPayment';
import retryPayment from './retryPayment';
import createRefund from './createRefund';
import searchProducts from './searchProducts';
import compareProducts from './compareProducts';
import updateProduct from './updateProduct';
import bulkUpdatePrice from './bulkUpdatePrice';
import bulkUpdateStock from './bulkUpdateStock';
import createCoupon from './createCoupon';
import expireCoupon from './expireCoupon';
import searchCustomers from './searchCustomers';
import blockCustomer from './blockCustomer';
import sendEmail from './sendEmail';
import getReport from './getReport';
import forecastStock from './forecastStock';
import exportCSV from './exportCSV';
import showChart from './showChart';
import askUser from './askUser';
import requestApproval from './requestApproval';
import summarize from './summarize';

const list: ActionDef<any>[] = [
  navigate, highlight, searchOrders, getOrder, updateOrderStatus, cancelOrder, searchPayments, explainPayment, retryPayment, createRefund,
  searchProducts, compareProducts, updateProduct, bulkUpdatePrice, bulkUpdateStock, createCoupon, expireCoupon, searchCustomers, blockCustomer,
  sendEmail, getReport, forecastStock, exportCSV, showChart, askUser, requestApproval, summarize,
];

export const registry: Record<string, ActionDef<any>> = Object.fromEntries(list.map((a) => [a.name, a]));
export const actionNames = list.map((a) => a.name);

/** Public view of the registry (for the UI and README). */
export const registryInfo = () =>
  list.map((a) => ({ name: a.name, description: a.description, permission: a.permission, risk: a.risk, undo: !!a.undo }));
