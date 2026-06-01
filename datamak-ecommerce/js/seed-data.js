// ============================================
// DataMak Technologies | Database Seeding Script
// Seeds Firestore with stable IDs and local image paths
// ============================================

import {
    db,
    collections,
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from './firebase-config.js';

import { seedCatalog, seedCatalogSummary } from './seed-catalog.js';

const addSeedMetadata = (record, existingCreatedAt = null) => ({
    ...record,
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp()
});

const upsertCollectionRecords = async (collectionName, records) => {
    let processed = 0;

    for (const record of records) {
        const { id, ...rest } = record;
        const recordRef = doc(db, collectionName, id);
        const existingRecord = await getDoc(recordRef);
        const normalizedRecord = collectionName === collections.products
            ? { ...rest, inStock: Number(rest.stock || 0) > 0 }
            : rest;

        await setDoc(
            recordRef,
            addSeedMetadata(normalizedRecord, existingRecord.exists() ? existingRecord.data().createdAt : null),
            { merge: true }
        );
        processed += 1;
    }

    return processed;
};

const seedDatabase = async () => {
    try {
        console.log('Starting database seeding...');

        const productsCount = await upsertCollectionRecords(collections.products, seedCatalog.products);
        console.log(`Products upserted: ${productsCount}`);

        const hostingCount = await upsertCollectionRecords(collections.hostingPlans, seedCatalog.hostingPlans);
        console.log(`Hosting plans upserted: ${hostingCount}`);

        const testimonialsCount = await upsertCollectionRecords(collections.testimonials, seedCatalog.testimonials);
        console.log(`Testimonials upserted: ${testimonialsCount}`);

        const categoriesCount = await upsertCollectionRecords(collections.categories, seedCatalog.categories);
        console.log(`Categories upserted: ${categoriesCount}`);

        return {
            success: true,
            message: 'Firestore seeding completed successfully.',
            counts: {
                products: productsCount,
                hostingPlans: hostingCount,
                testimonials: testimonialsCount,
                categories: categoriesCount
            }
        };
    } catch (error) {
        console.error('Seeding error:', error);
        return {
            success: false,
            error: error.message
        };
    }
};

export {
    seedDatabase,
    seedCatalog,
    seedCatalogSummary
};
