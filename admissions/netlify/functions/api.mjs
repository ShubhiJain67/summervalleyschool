import { getStore } from '@netlify/blobs';
import { makeApi } from '../../lib/api.mjs';
// Region must be given on every call, or Netlify silently uses Ohio (us-east-2).
const store = () => getStore({ name: process.env.STORE_NAME || 'admissions-test', region: 'ap-southeast-1', consistency: 'strong' });
export default (req) => makeApi(store(), process.env)(req);
export const config = { path: '/api/*', rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 150 } };
