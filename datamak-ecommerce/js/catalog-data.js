// ============================================
// DataMak Technologies | Fallback Catalog Data
// Mirrors the real seed catalog for offline/demo use
// ============================================

import { seedCatalog } from './seed-catalog.js';

const cloneRecord = (record) => ({
    ...record,
    features: Array.isArray(record.features) ? [...record.features] : undefined,
    specs: record.specs ? { ...record.specs } : undefined
});

const getFallbackProducts = () => seedCatalog.products.map(cloneRecord);
const getFallbackHostingPlans = () => seedCatalog.hostingPlans.map(cloneRecord);

export {
    getFallbackProducts,
    getFallbackHostingPlans
};
