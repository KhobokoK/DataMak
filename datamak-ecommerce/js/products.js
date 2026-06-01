// ============================================
// DataMak Technologies | Products Module
// Handles: Load Products, Filtering, Sorting, Search, Product Details, Hosting Plans
// ============================================

import { 
    db, 
    collections, 
    collection, 
    getDocs, 
    getDoc, 
    doc, 
    query, 
    orderBy
} from './firebase-config.js';

import { showToast, showLoader, showGlobalLoader, hideGlobalLoader } from './ui.js';
import { addToCart } from './cart.js';
import { getFallbackProducts, getFallbackHostingPlans } from './catalog-data.js';

// ============================================
// PRODUCT CATEGORIES
// ============================================
const PRODUCT_CATEGORIES = {
    COMPUTERS: 'Computers',
    LAPTOPS: 'Laptops',
    PRINTERS: 'Printers',
    NETWORKING: 'Networking Equipment',
    ACCESSORIES: 'ICT Accessories',
    HOSTING: 'Hosting Packages',
    VPS: 'VPS Hosting',
    DOMAINS: 'Domains'
};

// ============================================
// LOAD ALL PRODUCTS (with filters)
// ============================================
let allProductsCache = null;
let lastFetchTime = 0;
const CACHE_DURATION = 60000; // 1 minute cache
const defaultProductImage = 'https://placehold.co/400x300/0F172A/FFFFFF?text=Product';
const defaultProductDetailsImage = 'https://placehold.co/600x500/0F172A/FFFFFF?text=Product';

const dataSourceStatus = {
    products: {
        connected: false,
        source: 'loading',
        message: 'Checking Firestore connection for products...'
    },
    hosting: {
        connected: false,
        source: 'loading',
        message: 'Checking Firestore connection for hosting plans...'
    }
};

const normalizeProduct = (product, fallbackId = null) => {
    const parsedPrice = Number(product.price);
    const parsedStock = Number(product.stock);

    return {
        ...product,
        id: product.id || fallbackId || `product-${Date.now()}`,
        price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
        stock: Number.isFinite(parsedStock) ? parsedStock : (product.inStock === false ? 0 : 10),
        description: product.description || 'No description available.',
        imageUrl: product.imageUrl || defaultProductImage
    };
};

const normalizeHostingPlan = (plan, fallbackId = null) => ({
    ...plan,
    id: plan.id || fallbackId || `hosting-${Date.now()}`,
    price: Number.isFinite(Number(plan.price)) ? Number(plan.price) : 0,
    storage: plan.storage || extractFeature(plan.features, ['storage', 'ssd']),
    bandwidth: plan.bandwidth || extractFeature(plan.features, ['bandwidth']),
    domains: plan.domains || extractFeature(plan.features, ['website', 'domain']),
    emails: plan.emails || extractFeature(plan.features, ['email']),
    description: plan.description || 'Reliable hosting plan for your business website.',
    features: Array.isArray(plan.features) ? plan.features : []
});

function extractFeature(features = [], keywords = []) {
    const match = features.find((feature) =>
        keywords.some((keyword) => feature.toLowerCase().includes(keyword))
    );
    return match || 'Included';
}

const formatPlanLine = (value, suffix) => {
    if (!value) return suffix;
    return value.toLowerCase().includes(suffix.toLowerCase()) ? value : `${value} ${suffix}`;
};

const setDataSourceStatus = (type, status) => {
    dataSourceStatus[type] = {
        ...dataSourceStatus[type],
        ...status
    };
};

const getDataSourceStatus = (type) => dataSourceStatus[type];

const renderDataSourceStatus = (type, containerId) => {
    const container = document.getElementById(containerId);
    const status = getDataSourceStatus(type);

    if (!container || !status) return;

    const chipClass = status.source === 'firestore'
        ? 'live'
        : status.connected
            ? 'connected'
            : 'fallback';

    const title = type === 'hosting' ? 'Hosting Data Status' : 'Product Data Status';

    container.innerHTML = `
        <div class="data-status-panel">
            <div>
                <p class="data-status-label">${title}</p>
                <p class="data-status-message">${escapeHtml(status.message)}</p>
            </div>
            <span class="data-status-chip ${chipClass}">
                ${status.source === 'firestore' ? 'Live Firestore' : status.connected ? 'Connected' : 'Fallback Data'}
            </span>
        </div>
    `;
};

const sortProductsList = (products, sortBy = null) => {
    const sortedProducts = [...products];

    switch (sortBy) {
        case 'price_asc':
            return sortedProducts.sort((a, b) => a.price - b.price);
        case 'price_desc':
            return sortedProducts.sort((a, b) => b.price - a.price);
        case 'name_asc':
            return sortedProducts.sort((a, b) => a.name.localeCompare(b.name));
        case 'name_desc':
            return sortedProducts.sort((a, b) => b.name.localeCompare(a.name));
        case 'newest':
        case 'createdAt_desc':
        default:
            return sortedProducts.sort((a, b) => {
                const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
                const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
                return dateB - dateA;
            });
    }
};

const applyProductFilters = (products, filters = {}, sortBy = null) => {
    let filteredProducts = [...products];

    if (filters.category && filters.category !== 'All') {
        filteredProducts = filteredProducts.filter((product) => product.category === filters.category);
    }

    if (filters.minPrice) {
        filteredProducts = filteredProducts.filter((product) => product.price >= parseFloat(filters.minPrice));
    }

    if (filters.maxPrice) {
        filteredProducts = filteredProducts.filter((product) => product.price <= parseFloat(filters.maxPrice));
    }

    return sortProductsList(filteredProducts, sortBy);
};

const getFallbackProductList = () => getFallbackProducts().map((product) => normalizeProduct(product, product.id));
const getFallbackHostingList = () => getFallbackHostingPlans().map((plan) => normalizeHostingPlan(plan, plan.id));

const fetchProductsFromFirestore = async () => {
    const productsRef = collection(db, collections.products);

    try {
        const orderedSnapshot = await getDocs(query(productsRef, orderBy('createdAt', 'desc')));
        return orderedSnapshot;
    } catch (orderedError) {
        console.warn('Falling back to unordered products query:', orderedError);
        return getDocs(productsRef);
    }
};

const loadAllProducts = async (filters = {}, sortBy = null) => {
    if (allProductsCache && (Date.now() - lastFetchTime) < CACHE_DURATION) {
        return applyProductFilters(allProductsCache, filters, sortBy);
    }

    try {
        const querySnapshot = await fetchProductsFromFirestore();
        const products = [];

        querySnapshot.forEach((docSnap) => {
            products.push(normalizeProduct({
                id: docSnap.id,
                ...docSnap.data()
            }, docSnap.id));
        });

        if (products.length === 0) {
            const fallbackProducts = getFallbackProductList();
            allProductsCache = fallbackProducts;
            lastFetchTime = Date.now();
            setDataSourceStatus('products', {
                connected: true,
                source: 'fallback',
                message: 'Connected to Firebase Firestore, but no products were found yet. Showing demo catalog data.'
            });
            return applyProductFilters(fallbackProducts, filters, sortBy);
        }

        allProductsCache = sortProductsList(products, 'createdAt_desc');
        lastFetchTime = Date.now();
        setDataSourceStatus('products', {
            connected: true,
            source: 'firestore',
            message: `Connected to Firebase Firestore. Loaded ${products.length} product${products.length === 1 ? '' : 's'} from the database.`
        });

        return applyProductFilters(allProductsCache, filters, sortBy);
    } catch (error) {
        console.error('Error loading products:', error);
        const fallbackProducts = getFallbackProductList();
        allProductsCache = fallbackProducts;
        lastFetchTime = Date.now();
        setDataSourceStatus('products', {
            connected: false,
            source: 'fallback',
            message: 'Firestore could not be reached right now. Showing demo catalog data so the shop still works.'
        });
        showToast('Some live product updates are temporarily unavailable. You can still keep shopping.', 'error');
        return applyProductFilters(fallbackProducts, filters, sortBy);
    }
};

// ============================================
// SEARCH PRODUCTS
// ============================================
const searchProducts = async (searchTerm, products = null) => {
    const productList = products || await loadAllProducts();
    
    if (!searchTerm || searchTerm.trim() === '') {
        return productList;
    }
    
    const term = searchTerm.toLowerCase().trim();
    return productList.filter(product => 
        product.name.toLowerCase().includes(term) ||
        product.description.toLowerCase().includes(term) ||
        (product.category && product.category.toLowerCase().includes(term))
    );
};

// ============================================
// GET PRODUCT BY ID
// ============================================
const getProductById = async (productId) => {
    try {
        // Check cache first
        if (allProductsCache) {
            const cached = allProductsCache.find(p => p.id === productId);
            if (cached) return cached;
        }

        const fallbackMatch = getFallbackProductList().find((product) => product.id === productId);
        if (fallbackMatch) {
            return fallbackMatch;
        }
        
        const productRef = doc(db, collections.products, productId);
        const productSnap = await getDoc(productRef);
        
        if (productSnap.exists()) {
            return normalizeProduct({
                id: productSnap.id,
                ...productSnap.data()
            }, productSnap.id);
        } else {
            showToast("Product not found", "error");
            return null;
        }
    } catch (error) {
        console.error("Error fetching product:", error);
        showToast("Error loading product details", "error");
        return null;
    }
};

// ============================================
// LOAD FEATURED PRODUCTS (for homepage)
// ============================================
const loadFeaturedProducts = async (limitCount = 4) => {
    try {
        const products = await loadAllProducts();
        const featuredProducts = products.filter((product) => product.featured);

        if (featuredProducts.length > 0) {
            return featuredProducts.slice(0, limitCount);
        }

        return sortProductsList(products, 'createdAt_desc').slice(0, limitCount);
    } catch (error) {
        console.error("Error loading featured products:", error);
        return getFallbackProductList().filter((product) => product.featured).slice(0, limitCount);
    }
};

// ============================================
// RENDER PRODUCTS TO GRID
// ============================================
const renderProductsGrid = (products, containerId, showAddToCart = true) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    const isCatalogHome = document.body.classList.contains('catalog-home-page') && containerId === 'searchResults';
    
    if (!products || products.length === 0) {
        container.innerHTML = `
            <div class="no-products">
                <i class="fas fa-box-open"></i>
                <p>No products found</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    products.forEach(product => {
        if (isCatalogHome) {
            const stockStatus = product.stock > 0 ? `${product.stock} in stock` : 'Out of stock';
            const stockClass = product.stock > 0 ? 'in-stock' : 'out-of-stock';
            const hasDiscount = product.originalPrice && Number(product.originalPrice) > Number(product.price);
            const discountPercent = hasDiscount
                ? Math.round(((Number(product.originalPrice) - Number(product.price)) / Number(product.originalPrice)) * 100)
                : 0;
            const badgeLabel = hasDiscount
                ? `${discountPercent}% OFF`
                : product.featured
                    ? 'Featured'
                    : '';

            html += `
                <article class="product-card catalog-home-card" data-product-id="${product.id}">
                    <div class="catalog-card-top">
                        ${badgeLabel ? `<span class="catalog-badge">${badgeLabel}</span>` : '<span class="catalog-badge ghost">In Store</span>'}
                        <button class="catalog-wishlist" type="button" data-name="${escapeHtml(product.name)}" aria-label="Save ${escapeHtml(product.name)} to favorites">
                            <i class="far fa-heart"></i>
                        </button>
                    </div>
                    <a href="product-details.html?id=${product.id}" class="product-img catalog-home-image">
                        <img src="${product.imageUrl || defaultProductImage}" alt="${product.name}">
                    </a>
                    <div class="product-info catalog-home-info">
                        <p class="category">${product.category || 'Uncategorized'}</p>
                        <h3><a href="product-details.html?id=${product.id}">${escapeHtml(product.name)}</a></h3>
                        <p class="catalog-short-copy">${escapeHtml(product.description?.substring(0, 72) || '')}${product.description?.length > 72 ? '...' : ''}</p>
                        <div class="catalog-price-row">
                            <p class="price">M ${formatPrice(product.price)}</p>
                            ${hasDiscount ? `<p class="catalog-old-price">M ${formatPrice(product.originalPrice)}</p>` : ''}
                        </div>
                        <div class="catalog-meta-row">
                            <span class="stock-status ${stockClass}">${stockStatus}</span>
                            <a href="product-details.html?id=${product.id}" class="catalog-view-link">View details</a>
                        </div>
                        <div class="product-actions">
                            ${showAddToCart && product.stock > 0 ? 
                                `<button class="btn-add-cart" data-id="${product.id}" data-name="${escapeHtml(product.name)}" data-price="${product.price}" data-image="${product.imageUrl || defaultProductImage}">
                                    <i class="fas fa-cart-plus"></i> Add to Cart
                                </button>` :
                                `<button class="btn-add-cart disabled" disabled><i class="fas fa-times"></i> Out of Stock</button>`
                            }
                        </div>
                    </div>
                </article>
            `;
            return;
        }

        const stockStatus = product.stock > 0 ? 'In Stock' : 'Out of Stock';
        const stockClass = product.stock > 0 ? 'in-stock' : 'out-of-stock';
        
        html += `
            <div class="product-card" data-product-id="${product.id}">
                <div class="product-img">
                    <img src="${product.imageUrl || defaultProductImage}" alt="${product.name}">
                    ${product.stock <= 5 && product.stock > 0 ? '<span class="stock-badge low-stock">Low Stock</span>' : ''}
                </div>
                <div class="product-info">
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="category">${product.category || 'Uncategorized'}</p>
                    <p class="price">M ${formatPrice(product.price)}</p>
                    <p class="product-description">${escapeHtml(product.description?.substring(0, 80) || '')}${product.description?.length > 80 ? '...' : ''}</p>
                    <div class="stock-status ${stockClass}">${stockStatus}</div>
                    <div class="product-actions">
                        <a href="product-details.html?id=${product.id}" class="btn-small">View Details</a>
                        ${showAddToCart && product.stock > 0 ? 
                            `<button class="btn-add-cart" data-id="${product.id}" data-name="${escapeHtml(product.name)}" data-price="${product.price}" data-image="${product.imageUrl || defaultProductImage}">
                                <i class="fas fa-cart-plus"></i> Add to Cart
                            </button>` : 
                            product.stock <= 0 ? 
                            `<button class="btn-add-cart disabled" disabled><i class="fas fa-times"></i> Out of Stock</button>` : ''
                        }
                    </div>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
    
    // Attach add to cart event listeners
    if (showAddToCart) {
        document.querySelectorAll('.btn-add-cart[data-id]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const productId = btn.dataset.id;
                const productName = btn.dataset.name;
                const productPrice = parseFloat(btn.dataset.price);
                const productImage = btn.dataset.image;
                await addToCart(productId, productName, productPrice, 1, productImage);
            });
        });
    }

    if (isCatalogHome) {
        document.querySelectorAll('.catalog-wishlist').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                showToast(`${btn.dataset.name} saved for later is coming soon.`, 'info');
            });
        });
    }
};

// ============================================
// RENDER HOSTING PLANS
// ============================================
const loadHostingPlans = async () => {
    try {
        const hostingRef = collection(db, collections.hostingPlans);
        const q = query(hostingRef, orderBy("price", "asc"));
        const querySnapshot = await getDocs(q);
        
        const plans = [];
        querySnapshot.forEach((docSnap) => {
            plans.push(normalizeHostingPlan({
                id: docSnap.id,
                ...docSnap.data()
            }, docSnap.id));
        });

        if (plans.length === 0) {
            const fallbackPlans = getFallbackHostingList();
            setDataSourceStatus('hosting', {
                connected: true,
                source: 'fallback',
                message: 'Connected to Firebase Firestore, but no hosting plans were found yet. Showing demo hosting plans.'
            });
            return fallbackPlans;
        }

        setDataSourceStatus('hosting', {
            connected: true,
            source: 'firestore',
            message: `Connected to Firebase Firestore. Loaded ${plans.length} hosting plan${plans.length === 1 ? '' : 's'} from the database.`
        });

        return plans;
    } catch (error) {
        console.error('Error loading hosting plans:', error);
        setDataSourceStatus('hosting', {
            connected: false,
            source: 'fallback',
            message: 'Firestore could not be reached right now. Showing demo hosting plans instead.'
        });
        return getFallbackHostingList();
    }
};

const renderHostingPlans = (plans, containerId) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    if (!plans || plans.length === 0) {
        container.innerHTML = `
            <div class="no-plans">
                <i class="fas fa-cloud"></i>
                <p>Hosting plans coming soon</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    plans.forEach(plan => {
        const highlights = [
            plan.storage || extractFeature(plan.features, ['storage', 'ssd']),
            plan.bandwidth || extractFeature(plan.features, ['bandwidth']),
            plan.domains || extractFeature(plan.features, ['website', 'domain']),
            plan.emails || extractFeature(plan.features, ['email'])
        ];

        html += `
            <div class="hosting-card glass">
                <h3><i class="fas fa-server"></i> ${escapeHtml(plan.name)}</h3>
                <p class="product-description">${escapeHtml(plan.description || '')}</p>
                <ul>
                    <li><i class="fas fa-database"></i> ${escapeHtml(formatPlanLine(highlights[0], 'Storage'))}</li>
                    <li><i class="fas fa-tachometer-alt"></i> ${escapeHtml(formatPlanLine(highlights[1], 'Bandwidth'))}</li>
                    <li><i class="fas fa-globe"></i> ${escapeHtml(formatPlanLine(highlights[2], 'Included'))}</li>
                    <li><i class="fas fa-envelope"></i> ${escapeHtml(highlights[3])}</li>
                    <li><i class="fas fa-shield-alt"></i> SSL Certificate Included</li>
                </ul>
                <div class="price-tag">M ${formatPrice(plan.price)}<span>/${escapeHtml(plan.period || 'month')}</span></div>
                <a href="checkout.html?plan=${plan.id}" class="btn-primary" style="width:100%; justify-content:center;">
                    <i class="fas fa-shopping-cart"></i> Order Now
                </a>
            </div>
        `;
    });
    
    container.innerHTML = html;
};

// ============================================
// GET CATEGORIES (distinct from products)
// ============================================
const getCategories = async () => {
    const products = await loadAllProducts();
    const categories = new Set();
    categories.add('All');
    products.forEach(product => {
        if (product.category) {
            categories.add(product.category);
        }
    });
    return Array.from(categories);
};

// ============================================
// INITIALIZE PRODUCTS PAGE (with filters)
// ============================================
const initProductsPage = async () => {
    const productsGrid = document.getElementById('productsGrid');
    const categoryFilter = document.getElementById('categoryFilter');
    const sortSelect = document.getElementById('sortSelect');
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    
    if (!productsGrid) return;
    
    let currentProducts = [];
    let currentFilters = {};
    let currentSort = 'createdAt_desc';
    
    const loadAndRender = async () => {
        showLoader('productsGrid', 'Loading products...');
        
        let products = await loadAllProducts(currentFilters, currentSort);
        
        // Apply search if search input exists
        const searchTerm = searchInput ? searchInput.value : '';
        if (searchTerm) {
            products = await searchProducts(searchTerm, products);
        }
        
        currentProducts = products;
        renderProductsGrid(products, 'productsGrid', true);
    };
    
    // Load categories for filter dropdown
    if (categoryFilter) {
        const categories = await getCategories();
        categoryFilter.innerHTML = categories.map(cat => 
            `<option value="${cat}">${cat}</option>`
        ).join('');
        
        categoryFilter.addEventListener('change', (e) => {
            currentFilters.category = e.target.value === 'All' ? null : e.target.value;
            loadAndRender();
        });
    }
    
    // Sort functionality
    if (sortSelect) {
        sortSelect.addEventListener('change', (e) => {
            currentSort = e.target.value;
            loadAndRender();
        });
    }
    
    // Search functionality
    if (searchBtn && searchInput) {
        searchBtn.addEventListener('click', loadAndRender);
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') loadAndRender();
        });
    }
    
    await loadAndRender();
};

// ============================================
// INITIALIZE PRODUCT DETAILS PAGE
// ============================================
const initProductDetailsPage = async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const productId = urlParams.get('id');
    
    if (!productId) {
        showToast("Product not specified", "error");
        window.location.href = 'products.html';
        return;
    }
    
    showGlobalLoader();
    const product = await getProductById(productId);
    hideGlobalLoader();
    
    if (!product) {
        window.location.href = 'products.html';
        return;
    }
    
    // Populate product details
    const detailsContainer = document.getElementById('productDetailsContainer');
    if (detailsContainer) {
        const specsMarkup = product.specs && Object.keys(product.specs).length > 0
            ? `
                <div class="product-specs-card">
                    <h3><i class="fas fa-list-check"></i> Specifications</h3>
                    <div class="product-specs-grid">
                        ${Object.entries(product.specs).map(([key, value]) => `
                            <div class="spec-row">
                                <span>${escapeHtml(key)}</span>
                                <strong>${escapeHtml(value)}</strong>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `
            : '';

        detailsContainer.innerHTML = `
            <div class="product-details-grid">
                <div class="product-details-image">
                    <img src="${product.imageUrl || defaultProductDetailsImage}" alt="${product.name}">
                </div>
                <div class="product-details-info">
                    <h1>${escapeHtml(product.name)}</h1>
                    <p class="category-badge">${product.category || 'Uncategorized'}</p>
                    <div class="product-price-stack">
                        <p class="product-price-large">M ${formatPrice(product.price)}</p>
                        ${product.originalPrice ? `<p class="product-price-old">M ${formatPrice(product.originalPrice)}</p>` : ''}
                    </div>
                    <div class="stock-info ${product.stock > 0 ? 'in-stock' : 'out-of-stock'}">
                        <i class="fas ${product.stock > 0 ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                        ${product.stock > 0 ? `${product.stock} units in stock` : 'Out of Stock'}
                    </div>
                    <p class="product-description-full">${escapeHtml(product.description || 'No description available.')}</p>
                    ${product.stock > 0 ? `
                        <div class="quantity-selector">
                            <label>Quantity:</label>
                            <button class="qty-btn" id="qtyMinus">-</button>
                            <input type="number" id="productQty" value="1" min="1" max="${product.stock}">
                            <button class="qty-btn" id="qtyPlus">+</button>
                        </div>
                        <button id="addToCartBtn" class="btn-primary btn-large">
                            <i class="fas fa-cart-plus"></i> Add to Cart
                        </button>
                    ` : `
                        <button class="btn-secondary btn-large disabled" disabled>
                            <i class="fas fa-times"></i> Out of Stock
                        </button>
                    `}
                </div>
            </div>
            ${specsMarkup}
        `;
        
        if (product.stock > 0) {
            const qtyInput = document.getElementById('productQty');
            const minusBtn = document.getElementById('qtyMinus');
            const plusBtn = document.getElementById('qtyPlus');
            const addToCartBtn = document.getElementById('addToCartBtn');
            
            if (minusBtn) {
                minusBtn.addEventListener('click', () => {
                    let val = parseInt(qtyInput.value);
                    if (val > 1) qtyInput.value = val - 1;
                });
            }
            
            if (plusBtn) {
                plusBtn.addEventListener('click', () => {
                    let val = parseInt(qtyInput.value);
                    if (val < product.stock) qtyInput.value = val + 1;
                });
            }
            
            if (addToCartBtn) {
                addToCartBtn.addEventListener('click', async () => {
                    const quantity = parseInt(qtyInput.value);
                    await addToCart(product.id, product.name, product.price, quantity, product.imageUrl);
                });
            }
        }
    }
};

// ============================================
// HELPER FUNCTIONS
// ============================================
const escapeHtml = (str) => {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const formatPrice = (price) => {
    return parseFloat(price).toLocaleString('en-LS', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

// ============================================
// EXPORT FUNCTIONS
// ============================================
export {
    PRODUCT_CATEGORIES,
    loadAllProducts,
    searchProducts,
    getProductById,
    loadFeaturedProducts,
    loadHostingPlans,
    renderProductsGrid,
    renderHostingPlans,
    renderDataSourceStatus,
    getDataSourceStatus,
    getCategories,
    initProductsPage,
    initProductDetailsPage,
    formatPrice,
    escapeHtml
};
