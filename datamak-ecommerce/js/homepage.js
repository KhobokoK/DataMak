import { loadAllProducts, formatPrice, escapeHtml } from './products.js';

const DEFAULT_SHOWCASE_IMAGE = 'https://placehold.co/520x360/0F172A/FFFFFF?text=DataMak';
const SHOWCASE_INTERVAL_MS = 5500;

let showcaseSlides = [];
let showcaseIndex = 0;
let showcaseTimer = null;

const sortByNewest = (products) => {
    return [...products].sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
        return dateB - dateA;
    });
};

const getDiscountPercent = (product) => {
    const originalPrice = Number(product.originalPrice);
    const currentPrice = Number(product.price);

    if (!Number.isFinite(originalPrice) || !Number.isFinite(currentPrice) || originalPrice <= currentPrice) {
        return 0;
    }

    return Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
};

const dedupeSlides = (products) => {
    const seen = new Set();
    return products.filter((product) => {
        if (!product?.id || seen.has(product.id)) return false;
        seen.add(product.id);
        return true;
    });
};

const buildShowcaseSlides = (products) => {
    const newestProducts = sortByNewest(products);
    const discountedProducts = newestProducts
        .filter((product) => getDiscountPercent(product) > 0)
        .sort((a, b) => getDiscountPercent(b) - getDiscountPercent(a));
    const featuredProducts = newestProducts.filter((product) => product.featured);

    const slides = dedupeSlides([
        discountedProducts[0],
        featuredProducts[0],
        newestProducts[0],
        discountedProducts[1],
        featuredProducts[1],
        newestProducts[1],
        ...newestProducts
    ]).slice(0, 5);

    return slides.map((product, index) => {
        const discountPercent = getDiscountPercent(product);
        const spotlightLabel = discountPercent > 0
            ? `${discountPercent}% off`
            : product.featured
                ? 'Featured pick'
                : 'New arrival';
        const kicker = discountPercent > 0
            ? 'Discount spotlight'
            : product.featured
                ? 'Customer favorite'
                : 'Just added';
        const statusFlag = discountPercent > 0
            ? 'On discount'
            : product.featured
                ? 'Featured'
                : 'Just added';

        return {
            ...product,
            discountPercent,
            spotlightLabel,
            kicker,
            statusFlag,
            order: index + 1
        };
    });
};

const renderShowcaseSlide = (product) => {
    const container = document.getElementById('homepageShowcase');
    if (!container || !product) return;

    const stockLabel = product.stock > 0 ? `${product.stock} in stock` : 'Out of stock';
    const shortDescription = product.description?.length > 140
        ? `${product.description.substring(0, 140)}...`
        : (product.description || 'Explore this latest product in the DataMak catalog.');

    container.innerHTML = `
        <article class="catalog-showcase-slide">
            <div class="catalog-showcase-visual">
                <img src="${product.imageUrl || DEFAULT_SHOWCASE_IMAGE}" alt="${escapeHtml(product.name)}">
            </div>
            <div class="catalog-showcase-copy">
                <div class="catalog-showcase-copy-top">
                    <span class="catalog-showcase-flag">${escapeHtml(product.statusFlag)}</span>
                </div>
                <div class="catalog-showcase-badges">
                    <span class="catalog-showcase-chip primary">${escapeHtml(product.kicker)}</span>
                    <span class="catalog-showcase-chip soft">${escapeHtml(product.spotlightLabel)}</span>
                </div>
                <h3>${escapeHtml(product.name)}</h3>
                <p class="catalog-showcase-category">${escapeHtml(product.category || 'Storefront pick')}</p>
                <p>${escapeHtml(shortDescription)}</p>
                <div class="catalog-showcase-pricing">
                    <span class="catalog-showcase-price">M ${formatPrice(product.price)}</span>
                    ${product.discountPercent > 0 ? `<span class="catalog-showcase-old-price">M ${formatPrice(product.originalPrice)}</span>` : ''}
                </div>
                <div class="catalog-showcase-meta">
                    <span><i class="fas fa-box-open"></i> ${escapeHtml(stockLabel)}</span>
                    <span><i class="fas fa-star"></i> Slide ${product.order} of ${showcaseSlides.length}</span>
                </div>
                <div class="catalog-showcase-actions">
                    <a href="product-details.html?id=${product.id}" class="btn-primary">
                        <i class="fas fa-eye"></i> View Product
                    </a>
                    <a href="products.html" class="btn-secondary">
                        <i class="fas fa-tags"></i> Browse All Products
                    </a>
                </div>
            </div>
        </article>
    `;
};

const renderShowcaseDots = () => {
    const dotsContainer = document.getElementById('showcaseDots');
    if (!dotsContainer) return;

    dotsContainer.innerHTML = showcaseSlides.map((slide, index) => `
        <button
            type="button"
            class="catalog-showcase-dot ${index === showcaseIndex ? 'active' : ''}"
            data-showcase-index="${index}"
            aria-label="View ${escapeHtml(slide.name)}"
        ></button>
    `).join('');

    dotsContainer.querySelectorAll('[data-showcase-index]').forEach((button) => {
        button.addEventListener('click', () => {
            showcaseIndex = Number(button.dataset.showcaseIndex) || 0;
            updateShowcase();
            restartShowcaseTimer();
        });
    });
};

const updateShowcase = () => {
    if (showcaseSlides.length === 0) return;
    renderShowcaseSlide(showcaseSlides[showcaseIndex]);
    renderShowcaseDots();
};

const showNextSlide = () => {
    if (showcaseSlides.length <= 1) return;
    showcaseIndex = (showcaseIndex + 1) % showcaseSlides.length;
    updateShowcase();
};

const showPrevSlide = () => {
    if (showcaseSlides.length <= 1) return;
    showcaseIndex = (showcaseIndex - 1 + showcaseSlides.length) % showcaseSlides.length;
    updateShowcase();
};

const clearShowcaseTimer = () => {
    if (showcaseTimer) {
        window.clearInterval(showcaseTimer);
        showcaseTimer = null;
    }
};

const restartShowcaseTimer = () => {
    clearShowcaseTimer();

    if (showcaseSlides.length <= 1) return;

    showcaseTimer = window.setInterval(() => {
        showNextSlide();
    }, SHOWCASE_INTERVAL_MS);
};

const bindShowcaseControls = () => {
    document.getElementById('showcaseNext')?.addEventListener('click', () => {
        showNextSlide();
        restartShowcaseTimer();
    });

    document.getElementById('showcasePrev')?.addEventListener('click', () => {
        showPrevSlide();
        restartShowcaseTimer();
    });

    const showcase = document.getElementById('homepageShowcase');
    showcase?.addEventListener('mouseenter', clearShowcaseTimer);
    showcase?.addEventListener('mouseleave', restartShowcaseTimer);
};

const renderShowcaseFallback = () => {
    const container = document.getElementById('homepageShowcase');
    const dotsContainer = document.getElementById('showcaseDots');
    if (!container) return;

    container.innerHTML = `
        <div class="catalog-showcase-loading">
            <i class="fas fa-box-open"></i>
            <span>Products will appear here as soon as the catalog loads.</span>
        </div>
    `;

    if (dotsContainer) {
        dotsContainer.innerHTML = '';
    }
};

const initHomepageShowcase = async () => {
    const container = document.getElementById('homepageShowcase');
    if (!container) return;

    bindShowcaseControls();

    try {
        const products = await loadAllProducts();
        showcaseSlides = buildShowcaseSlides(products);

        if (showcaseSlides.length === 0) {
            renderShowcaseFallback();
            return;
        }

        showcaseIndex = 0;
        updateShowcase();
        restartShowcaseTimer();
    } catch (error) {
        console.error('Unable to initialize homepage showcase:', error);
        renderShowcaseFallback();
    }
};

export {
    initHomepageShowcase
};
