// ============================================
// DataMak Technologies | Shopping Cart Module
// Handles: Add to Cart, Remove, Update Quantity, Save to Firestore, Calculate Totals
// ============================================

import {
    auth,
    db,
    collections,
    doc,
    getDoc,
    setDoc,
    Timestamp
} from './firebase-config.js';

import { showToast, updateCartBadge } from './ui.js';
import { getCurrentUser } from './auth.js';
import { getFallbackProducts } from './catalog-data.js';

// ============================================
// CART CONSTANTS
// ============================================
const TAX_RATE = 0.15; // 15% VAT in Lesotho
const SHIPPING_COST = 50; // M 50 flat rate
const FREE_SHIPPING_THRESHOLD = 500; // Free shipping for orders over M 500

// ============================================
// INTERNAL HELPERS
// ============================================
const defaultCartImage = 'https://placehold.co/80x80/0F172A/FFFFFF?text=Product';

const getFallbackProductById = (productId) => {
    const product = getFallbackProducts().find((entry) => entry.id === productId);
    return product || null;
};

const getProductSnapshot = async (productId) => {
    const fallbackProduct = getFallbackProductById(productId);

    try {
        const productSnap = await getDoc(doc(db, collections.products, productId));
        if (productSnap.exists()) {
            return {
                id: productSnap.id,
                ...fallbackProduct,
                ...productSnap.data()
            };
        }
    } catch (error) {
        console.warn(`Unable to fetch product ${productId} from Firestore:`, error);
    }

    return fallbackProduct;
};

const getCartQuantityForProduct = (cart, productId) => {
    const existingItem = cart.items.find((item) => item.productId === productId);
    return existingItem ? Number(existingItem.quantity || 0) : 0;
};

const getMaxAllowedQuantity = (product, requestedQuantity) => {
    const stock = Number(product?.stock);
    if (!Number.isFinite(stock) || stock <= 0) return 0;
    return Math.min(requestedQuantity, stock);
};

const ensureCartPermission = async (actionDescription = 'modify the cart') => {
    const authUser = auth.currentUser;
    if (!authUser) {
        return { allowed: true, mode: 'guest', user: null };
    }

    const user = await getCurrentUser();
    if (user?.role === 'admin') {
        showToast(`Admin accounts cannot ${actionDescription}.`, 'error');
        return { allowed: false, mode: 'admin', user };
    }

    return { allowed: true, mode: 'user', user };
};

// ============================================
// GET CART FROM FIRESTORE / SESSION
// ============================================
const getCart = async () => {
    const user = auth.currentUser;
    if (!user) {
        const localCart = sessionStorage.getItem('cart');
        return localCart
            ? JSON.parse(localCart)
            : { items: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    }

    try {
        const cartRef = doc(db, collections.carts, user.uid);
        const cartSnap = await getDoc(cartRef);

        if (cartSnap.exists()) {
            return cartSnap.data();
        }

        return { items: [], createdAt: Timestamp.now(), updatedAt: Timestamp.now() };
    } catch (error) {
        console.error('Error getting cart:', error);
        return { items: [] };
    }
};

// ============================================
// SAVE CART TO FIRESTORE / SESSION
// ============================================
const saveCart = async (cart) => {
    const user = auth.currentUser;

    if (!user) {
        sessionStorage.setItem(
            'cart',
            JSON.stringify({
                ...cart,
                updatedAt: new Date().toISOString()
            })
        );
        updateCartBadge();
        return true;
    }

    try {
        const cartRef = doc(db, collections.carts, user.uid);
        await setDoc(
            cartRef,
            {
                ...cart,
                userId: user.uid,
                updatedAt: Timestamp.now()
            },
            { merge: true }
        );

        updateCartBadge();
        return true;
    } catch (error) {
        console.error('Error saving cart:', error);
        showToast('Error saving cart', 'error');
        return false;
    }
};

// ============================================
// ADD ITEM TO CART
// ============================================
const addToCart = async (productId, name, price, quantity = 1, imageUrl = null) => {
    const permission = await ensureCartPermission('add products to the cart');
    if (!permission.allowed) return false;

    try {
        const cart = await getCart();
        const product = await getProductSnapshot(productId);

        if (!product) {
            showToast('Product not found', 'error');
            return false;
        }

        const currentQuantity = getCartQuantityForProduct(cart, productId);
        const requestedQuantity = currentQuantity + Number(quantity || 1);
        const maxAllowedQuantity = getMaxAllowedQuantity(product, requestedQuantity);

        if (maxAllowedQuantity <= 0) {
            showToast(`${product.name || name} is currently out of stock`, 'error');
            return false;
        }

        if (maxAllowedQuantity < requestedQuantity) {
            showToast(`Only ${product.stock} unit(s) of ${product.name || name} are available.`, 'error');
        }

        const safeQuantityToAdd = Math.max(0, maxAllowedQuantity - currentQuantity);
        if (safeQuantityToAdd <= 0) {
            showToast(`${product.name || name} is already at the maximum available quantity in your cart.`, 'info');
            return false;
        }

        const existingItemIndex = cart.items.findIndex((item) => item.productId === productId);
        const nextItem = {
            productId,
            name: product.name || name,
            price: Number(product.price ?? price ?? 0),
            quantity: safeQuantityToAdd,
            imageUrl: product.imageUrl || imageUrl || defaultCartImage,
            stock: Number(product.stock || 0)
        };

        if (existingItemIndex !== -1) {
            cart.items[existingItemIndex] = {
                ...cart.items[existingItemIndex],
                quantity: currentQuantity + safeQuantityToAdd,
                price: nextItem.price,
                imageUrl: nextItem.imageUrl,
                stock: nextItem.stock
            };
        } else {
            cart.items.push(nextItem);
        }

        await saveCart(cart);
        showToast(`${nextItem.name} added to cart!`, 'success');
        return true;
    } catch (error) {
        console.error('Error adding to cart:', error);
        showToast('Error adding item to cart', 'error');
        return false;
    }
};

// ============================================
// REMOVE ITEM FROM CART
// ============================================
const removeFromCart = async (productId) => {
    try {
        const cart = await getCart();
        const removedItem = cart.items.find((item) => item.productId === productId);
        cart.items = cart.items.filter((item) => item.productId !== productId);

        await saveCart(cart);

        if (removedItem) {
            showToast(`${removedItem.name} removed from cart`, 'success');
        }

        return true;
    } catch (error) {
        console.error('Error removing from cart:', error);
        showToast('Error removing item', 'error');
        return false;
    }
};

// ============================================
// UPDATE ITEM QUANTITY
// ============================================
const updateCartItemQuantity = async (productId, newQuantity) => {
    const permission = await ensureCartPermission('update cart quantities');
    if (!permission.allowed && permission.mode !== 'guest') {
        return false;
    }

    if (newQuantity <= 0) {
        return removeFromCart(productId);
    }

    try {
        const cart = await getCart();
        const itemIndex = cart.items.findIndex((item) => item.productId === productId);

        if (itemIndex === -1) {
            return false;
        }

        const product = await getProductSnapshot(productId);
        const availableStock = Number(product?.stock ?? cart.items[itemIndex].stock ?? newQuantity);
        const safeQuantity = Math.max(1, Math.min(Number(newQuantity), availableStock || Number(newQuantity)));

        if (availableStock > 0 && Number(newQuantity) > availableStock) {
            showToast(`Only ${availableStock} unit(s) are available for this item.`, 'error');
        }

        cart.items[itemIndex] = {
            ...cart.items[itemIndex],
            quantity: safeQuantity,
            stock: Number.isFinite(availableStock) ? availableStock : cart.items[itemIndex].stock,
            price: Number(product?.price ?? cart.items[itemIndex].price),
            imageUrl: product?.imageUrl || cart.items[itemIndex].imageUrl || defaultCartImage
        };

        await saveCart(cart);
        return true;
    } catch (error) {
        console.error('Error updating quantity:', error);
        showToast('Error updating quantity', 'error');
        return false;
    }
};

// ============================================
// CALCULATE CART TOTALS
// ============================================
const calculateTotals = (cart) => {
    if (!cart || !cart.items || cart.items.length === 0) {
        return {
            subtotal: 0,
            tax: 0,
            shipping: 0,
            total: 0,
            itemCount: 0,
            eligibleForFreeShipping: false
        };
    }

    const subtotal = cart.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const tax = subtotal * TAX_RATE;
    const eligibleForFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
    const shipping = eligibleForFreeShipping ? 0 : SHIPPING_COST;
    const total = subtotal + tax + shipping;
    const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

    return {
        subtotal: parseFloat(subtotal.toFixed(2)),
        tax: parseFloat(tax.toFixed(2)),
        shipping: parseFloat(shipping.toFixed(2)),
        total: parseFloat(total.toFixed(2)),
        itemCount,
        eligibleForFreeShipping
    };
};

// ============================================
// GET CART WITH TOTALS
// ============================================
const getCartWithTotals = async () => {
    const cart = await getCart();
    const totals = calculateTotals(cart);
    return {
        ...cart,
        totals
    };
};

// ============================================
// CLEAR CART
// ============================================
const clearCart = async () => {
    const user = auth.currentUser;

    if (!user) {
        sessionStorage.removeItem('cart');
        updateCartBadge();
        return true;
    }

    try {
        const cartRef = doc(db, collections.carts, user.uid);
        await setDoc(cartRef, {
            userId: user.uid,
            items: [],
            updatedAt: Timestamp.now()
        });

        updateCartBadge();
        return true;
    } catch (error) {
        console.error('Error clearing cart:', error);
        return false;
    }
};

// ============================================
// RENDER CART PAGE
// ============================================
const renderCartPage = async () => {
    const cartContainer = document.getElementById('cartContainer');
    const cartSummary = document.getElementById('cartSummary');

    if (!cartContainer) return;

    const cartWithTotals = await getCartWithTotals();
    const { items, totals } = cartWithTotals;
    const user = await getCurrentUser();
    const isAdmin = user?.role === 'admin';
    const checkoutHref = auth.currentUser ? 'checkout.html' : 'login.html?redirect=checkout.html';
    const checkoutLabel = auth.currentUser ? 'Proceed to Checkout' : 'Login to Checkout';

    if (!items || items.length === 0) {
        cartContainer.innerHTML = `
            <div class="empty-cart">
                <i class="fas fa-shopping-cart"></i>
                <h3>Your cart is empty</h3>
                <p>Browse our products and add items to your cart</p>
                <a href="products.html" class="btn-primary">Continue Shopping</a>
            </div>
        `;
        if (cartSummary) cartSummary.innerHTML = '';
        return;
    }

    let cartHtml = `
        ${!auth.currentUser ? `
            <div class="cart-notice guest-notice">
                <i class="fas fa-user-clock"></i>
                <div>
                    <strong>Guest cart active.</strong>
                    <span>Your items are saved in this browser until you sign in.</span>
                </div>
            </div>
        ` : ''}
        ${isAdmin ? `
            <div class="cart-notice admin-notice">
                <i class="fas fa-user-shield"></i>
                <div>
                    <strong>Admin cart restriction.</strong>
                    <span>Administrator accounts can review the catalog but cannot checkout.</span>
                </div>
            </div>
        ` : ''}
        <div class="cart-items">
            <div class="cart-header">
                <span>Product</span>
                <span>Price</span>
                <span>Quantity</span>
                <span>Total</span>
                <span></span>
            </div>
    `;

    for (const item of items) {
        const itemTotal = item.price * item.quantity;
        cartHtml += `
            <div class="cart-item" data-product-id="${item.productId}">
                <div class="cart-item-product">
                    <img src="${item.imageUrl || defaultCartImage}" alt="${item.name}">
                    <div>
                        <h4>${escapeHtml(item.name)}</h4>
                        ${Number(item.stock) > 0 ? `<p class="cart-stock-note">${item.stock} unit(s) available</p>` : '<p class="cart-stock-note out">Stock unavailable</p>'}
                    </div>
                </div>
                <div class="cart-item-price">M ${formatPrice(item.price)}</div>
                <div class="cart-item-quantity">
                    <button class="qty-decrease" data-id="${item.productId}" ${isAdmin ? 'disabled' : ''}>-</button>
                    <input type="number" class="qty-input" data-id="${item.productId}" value="${item.quantity}" min="1" max="${Math.max(1, Number(item.stock) || 99)}" ${isAdmin ? 'disabled' : ''}>
                    <button class="qty-increase" data-id="${item.productId}" ${isAdmin ? 'disabled' : ''}>+</button>
                </div>
                <div class="cart-item-total">M ${formatPrice(itemTotal)}</div>
                <div class="cart-item-remove">
                    <button class="remove-btn" data-id="${item.productId}"><i class="fas fa-trash-alt"></i></button>
                </div>
            </div>
        `;
    }

    cartHtml += `</div>`;
    cartContainer.innerHTML = cartHtml;

    if (cartSummary) {
        cartSummary.innerHTML = `
            <div class="summary-card">
                <h3>Order Summary</h3>
                <div class="summary-row">
                    <span>Subtotal:</span>
                    <span>M ${formatPrice(totals.subtotal)}</span>
                </div>
                <div class="summary-row">
                    <span>Tax (15% VAT):</span>
                    <span>M ${formatPrice(totals.tax)}</span>
                </div>
                <div class="summary-row">
                    <span>Shipping:</span>
                    <span>${totals.eligibleForFreeShipping ? 'Free' : `M ${formatPrice(totals.shipping)}`}</span>
                </div>
                ${totals.eligibleForFreeShipping ? '<div class="free-shipping-badge"><i class="fas fa-truck"></i> Free Shipping Applied!</div>' : ''}
                <div class="summary-row total-row">
                    <span>Total:</span>
                    <span>M ${formatPrice(totals.total)}</span>
                </div>
                <a href="${isAdmin ? 'admin-dashboard.html' : checkoutHref}" class="btn-primary checkout-btn ${isAdmin ? 'disabled-link' : ''}">
                    ${isAdmin ? 'Admin Checkout Disabled' : checkoutLabel}
                </a>
                <a href="products.html" class="btn-outline continue-shopping">Continue Shopping</a>
            </div>
        `;
    }

    document.querySelectorAll('.qty-decrease').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const productId = btn.dataset.id;
            const input = document.querySelector(`.qty-input[data-id="${productId}"]`);
            const value = parseInt(input.value, 10);
            if (value > 1) {
                await updateCartItemQuantity(productId, value - 1);
                renderCartPage();
            }
        });
    });

    document.querySelectorAll('.qty-increase').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const productId = btn.dataset.id;
            const input = document.querySelector(`.qty-input[data-id="${productId}"]`);
            const value = parseInt(input.value, 10);
            const maxValue = parseInt(input.max || '99', 10);
            if (value < maxValue) {
                await updateCartItemQuantity(productId, value + 1);
                renderCartPage();
            }
        });
    });

    document.querySelectorAll('.qty-input').forEach((input) => {
        input.addEventListener('change', async () => {
            const productId = input.dataset.id;
            const maxValue = parseInt(input.max || '99', 10);
            let value = parseInt(input.value, 10);
            if (Number.isNaN(value) || value < 1) value = 1;
            if (value > maxValue) value = maxValue;
            await updateCartItemQuantity(productId, value);
            renderCartPage();
        });
    });

    document.querySelectorAll('.remove-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const productId = btn.dataset.id;
            await removeFromCart(productId);
            renderCartPage();
        });
    });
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
// SYNC LOCAL CART TO FIRESTORE
// ============================================
const syncLocalCartToFirestore = async () => {
    const localCart = sessionStorage.getItem('cart');
    if (!localCart || !auth.currentUser) return;

    const currentUser = await getCurrentUser();
    if (currentUser?.role === 'admin') {
        sessionStorage.removeItem('cart');
        updateCartBadge();
        return;
    }

    const localCartData = JSON.parse(localCart);
    if (!localCartData.items || localCartData.items.length === 0) return;

    const firestoreCart = await getCart();

    for (const localItem of localCartData.items) {
        const existingIndex = firestoreCart.items.findIndex((item) => item.productId === localItem.productId);
        if (existingIndex !== -1) {
            firestoreCart.items[existingIndex].quantity += localItem.quantity;
        } else {
            firestoreCart.items.push(localItem);
        }
    }

    await saveCart(firestoreCart);
    sessionStorage.removeItem('cart');
    showToast('Cart synchronized!', 'success');
    updateCartBadge();
};

export {
    getCart,
    addToCart,
    removeFromCart,
    updateCartItemQuantity,
    calculateTotals,
    getCartWithTotals,
    clearCart,
    renderCartPage,
    syncLocalCartToFirestore,
    TAX_RATE,
    SHIPPING_COST,
    FREE_SHIPPING_THRESHOLD,
    formatPrice
};
