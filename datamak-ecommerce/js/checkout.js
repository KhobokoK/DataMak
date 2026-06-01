// ============================================
// DataMak Technologies | Checkout Module
// Handles: Shipping Details, Order Creation, Payment Simulation, Receipt Generation
// ============================================

import {
    auth,
    db,
    collections,
    collection,
    doc,
    addDoc,
    getDoc,
    updateDoc,
    serverTimestamp
} from './firebase-config.js';

import { getCartWithTotals, clearCart } from './cart.js';
import { showToast, showGlobalLoader, hideGlobalLoader } from './ui.js';
import { getCurrentUser } from './auth.js';
import { getDistrictPostcode, isValidDistrictPostcode } from './lesotho.js';

// ============================================
// ORDER STATUS CONSTANTS
// ============================================
const ORDER_STATUS = {
    PENDING: 'pending',
    PROCESSING: 'processing',
    SHIPPED: 'shipped',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled'
};

const ORDER_STATUS_LABELS = {
    [ORDER_STATUS.PENDING]: 'Pending',
    [ORDER_STATUS.PROCESSING]: 'Processing',
    [ORDER_STATUS.SHIPPED]: 'Shipped',
    [ORDER_STATUS.DELIVERED]: 'Delivered',
    [ORDER_STATUS.CANCELLED]: 'Cancelled'
};

// ============================================
// PAYMENT & PROMO CONFIG
// ============================================
const PAYMENT_METHODS = {
    MPESA: 'mpesa',
    ECOCASH: 'ecocash',
    CARD: 'card',
    BANK_TRANSFER: 'bank'
};

const PAYMENT_METHOD_LABELS = {
    [PAYMENT_METHODS.MPESA]: 'M-Pesa',
    [PAYMENT_METHODS.ECOCASH]: 'EcoCash',
    [PAYMENT_METHODS.CARD]: 'Credit / Debit Card',
    [PAYMENT_METHODS.BANK_TRANSFER]: 'Bank Transfer'
};

const PROMO_CODES = {
    TECHSHOP10: 0.10,
    LESOTHO15: 0.15,
    DATAMAK20: 0.20
};

let appliedPromoCode = null;
let appliedPromoDiscount = 0;

// ============================================
// HELPERS
// ============================================
const buildTrackingNumber = () => `TRK-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

const getPaymentStatus = (paymentMethod) => (
    paymentMethod === PAYMENT_METHODS.BANK_TRANSFER ? 'awaiting_transfer' : 'paid'
);

const getDiscountAmount = (subtotal) => parseFloat((subtotal * appliedPromoDiscount).toFixed(2));

const getAdjustedTotals = (totals) => {
    const discountAmount = getDiscountAmount(totals.subtotal);
    return {
        ...totals,
        discountAmount,
        total: parseFloat(Math.max(0, totals.total - discountAmount).toFixed(2))
    };
};

const updateCheckoutSummary = (cartWithTotals) => {
    const orderSummaryContainer = document.getElementById('orderSummary');
    if (!orderSummaryContainer) return;

    const adjustedTotals = getAdjustedTotals(cartWithTotals.totals);

    orderSummaryContainer.innerHTML = `
        <div class="checkout-summary">
            <h3>Order Summary</h3>
            ${cartWithTotals.items.map((item) => `
                <div class="summary-item">
                    <span>${escapeHtml(item.name)} x ${item.quantity}</span>
                    <span>M ${formatPrice(item.price * item.quantity)}</span>
                </div>
            `).join('')}
            <div class="summary-divider"></div>
            <div class="summary-row">
                <span>Subtotal:</span>
                <span>M ${formatPrice(cartWithTotals.totals.subtotal)}</span>
            </div>
            <div class="summary-row">
                <span>Tax (15%):</span>
                <span>M ${formatPrice(cartWithTotals.totals.tax)}</span>
            </div>
            <div class="summary-row">
                <span>Shipping:</span>
                <span>${cartWithTotals.totals.eligibleForFreeShipping ? 'Free' : `M ${formatPrice(cartWithTotals.totals.shipping)}`}</span>
            </div>
            ${appliedPromoCode ? `
                <div class="summary-row discount-row">
                    <span>Promo (${escapeHtml(appliedPromoCode)}):</span>
                    <span>-M ${formatPrice(adjustedTotals.discountAmount)}</span>
                </div>
            ` : ''}
            <div class="summary-row total-row">
                <span>Total:</span>
                <span>M ${formatPrice(adjustedTotals.total)}</span>
            </div>
        </div>
    `;
};

const updatePromoFeedback = (message = '', type = '') => {
    const promoStatus = document.getElementById('promoStatus');
    if (!promoStatus) return;

    promoStatus.textContent = message;
    promoStatus.className = `promo-status ${type}`.trim();
};

const bindDistrictAutoFill = () => {
    const districtSelect = document.getElementById('district');
    const postalCodeInput = document.getElementById('postalCode');

    if (!districtSelect || !postalCodeInput) return;

    districtSelect.addEventListener('change', () => {
        const expectedPostcode = getDistrictPostcode(districtSelect.value);
        if (expectedPostcode && !postalCodeInput.value.trim()) {
            postalCodeInput.value = expectedPostcode;
        }
    });
};

const validateCartStock = async (items) => {
    for (const item of items) {
        try {
            const productSnap = await getDoc(doc(db, collections.products, item.productId));
            if (productSnap.exists()) {
                const product = productSnap.data();
                const availableStock = Number(product.stock || 0);
                if (availableStock < item.quantity) {
                    return {
                        valid: false,
                        message: `Only ${availableStock} unit(s) of ${item.name} are left in stock.`
                    };
                }
            }
        } catch (error) {
            console.warn(`Could not verify stock for ${item.productId}:`, error);
        }
    }

    return { valid: true };
};

// ============================================
// CREATE ORDER
// ============================================
const createOrder = async (orderData) => {
    try {
        const user = auth.currentUser;
        if (!user) {
            throw new Error('User not authenticated');
        }

        const order = {
            orderId: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
            userId: user.uid,
            customerEmail: user.email,
            customerName: `${orderData.firstName} ${orderData.lastName}`.trim(),
            customerPhone: orderData.phone,
            shippingAddress: {
                street: orderData.street,
                city: orderData.city,
                district: orderData.district,
                postalCode: orderData.postalCode || '',
                country: 'Lesotho'
            },
            items: orderData.items,
            subtotal: orderData.subtotal,
            tax: orderData.tax,
            shipping: orderData.shipping,
            discount: orderData.discount || 0,
            promoCode: orderData.promoCode || null,
            total: orderData.total,
            paymentMethod: orderData.paymentMethod,
            paymentStatus: getPaymentStatus(orderData.paymentMethod),
            orderStatus: ORDER_STATUS.PENDING,
            trackingNumber: buildTrackingNumber(),
            estimatedDelivery: new Date(Date.now() + (5 * 24 * 60 * 60 * 1000)).toISOString(),
            notes: orderData.notes || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };

        const docRef = await addDoc(collection(db, collections.orders), order);
        order.id = docRef.id;

        return {
            success: true,
            order,
            orderId: order.orderId,
            docId: docRef.id
        };
    } catch (error) {
        console.error('Error creating order:', error);
        return {
            success: false,
            message: error.message
        };
    }
};

// ============================================
// SIMULATED PAYMENT PROCESSING
// ============================================
const processPayment = async (paymentMethod, amount) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));

    if (paymentMethod === PAYMENT_METHODS.BANK_TRANSFER) {
        return {
            success: true,
            transactionId: `BANK-${Date.now()}`,
            message: 'Bank transfer instructions generated successfully'
        };
    }

    const success = Math.random() > 0.03;

    if (success) {
        return {
            success: true,
            transactionId: `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            message: `Payment of M ${formatPrice(amount)} processed successfully`
        };
    }

    return {
        success: false,
        message: 'Payment failed. Please try again or switch payment methods.'
    };
};

// ============================================
// COMPLETE CHECKOUT
// ============================================
const completeCheckout = async (checkoutData) => {
    showGlobalLoader();

    try {
        const signedInUser = await getCurrentUser();
        if (signedInUser?.role === 'admin') {
            hideGlobalLoader();
            showToast('Administrators cannot place orders or make payments.', 'error');
            return { success: false, message: 'Admin checkout restricted' };
        }

        const cartWithTotals = await getCartWithTotals();
        if (!cartWithTotals.items || cartWithTotals.items.length === 0) {
            hideGlobalLoader();
            showToast('Your cart is empty', 'error');
            return { success: false, message: 'Cart is empty' };
        }

        const stockValidation = await validateCartStock(cartWithTotals.items);
        if (!stockValidation.valid) {
            hideGlobalLoader();
            showToast(stockValidation.message, 'error');
            return { success: false, message: stockValidation.message };
        }

        const adjustedTotals = getAdjustedTotals(cartWithTotals.totals);
        const orderItems = cartWithTotals.items.map((item) => ({
            productId: item.productId,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            total: item.price * item.quantity
        }));

        const orderData = {
            firstName: checkoutData.firstName,
            lastName: checkoutData.lastName,
            phone: checkoutData.phone,
            street: checkoutData.street,
            city: checkoutData.city,
            district: checkoutData.district,
            postalCode: checkoutData.postalCode,
            items: orderItems,
            subtotal: cartWithTotals.totals.subtotal,
            tax: cartWithTotals.totals.tax,
            shipping: cartWithTotals.totals.shipping,
            discount: adjustedTotals.discountAmount,
            promoCode: appliedPromoCode,
            total: adjustedTotals.total,
            paymentMethod: checkoutData.paymentMethod,
            notes: checkoutData.notes
        };

        const paymentResult = await processPayment(checkoutData.paymentMethod, orderData.total);
        if (!paymentResult.success) {
            hideGlobalLoader();
            showToast(paymentResult.message, 'error');
            return { success: false, message: paymentResult.message };
        }

        const orderResult = await createOrder(orderData);
        if (!orderResult.success) {
            hideGlobalLoader();
            showToast(orderResult.message, 'error');
            return { success: false, message: orderResult.message };
        }

        await Promise.all(
            cartWithTotals.items.map(async (item) => {
                try {
                    const productRef = doc(db, collections.products, item.productId);
                    const productSnap = await getDoc(productRef);
                    if (!productSnap.exists()) return;

                    const productData = productSnap.data();
                    const nextStock = Math.max(0, Number(productData.stock || 0) - item.quantity);
                    await updateDoc(productRef, {
                        stock: nextStock,
                        updatedAt: serverTimestamp()
                    });
                } catch (error) {
                    console.warn(`Unable to update stock for ${item.productId}:`, error);
                }
            })
        );

        await clearCart();

        sessionStorage.setItem('lastOrder', JSON.stringify({
            orderId: orderResult.orderId,
            orderDocId: orderResult.docId,
            total: orderData.total,
            discount: orderData.discount,
            promoCode: orderData.promoCode,
            paymentMethod: checkoutData.paymentMethod,
            transactionId: paymentResult.transactionId,
            items: orderItems,
            customerName: `${checkoutData.firstName} ${checkoutData.lastName}`.trim(),
            shippingAddress: `${checkoutData.street}, ${checkoutData.city}, ${checkoutData.district}`,
            createdAt: new Date().toISOString()
        }));

        appliedPromoCode = null;
        appliedPromoDiscount = 0;
        hideGlobalLoader();
        showToast('Order placed successfully!', 'success');

        return {
            success: true,
            orderId: orderResult.orderId,
            transactionId: paymentResult.transactionId
        };
    } catch (error) {
        hideGlobalLoader();
        console.error('Checkout error:', error);
        showToast('An error occurred during checkout', 'error');
        return { success: false, message: error.message };
    }
};

// ============================================
// VALIDATE CHECKOUT FORM
// ============================================
const validateCheckoutForm = (formData) => {
    const errors = [];

    if (!formData.firstName || formData.firstName.trim() === '') {
        errors.push('First name is required');
    }

    if (!formData.lastName || formData.lastName.trim() === '') {
        errors.push('Last name is required');
    }

    if (!formData.phone || formData.phone.trim() === '') {
        errors.push('Phone number is required');
    }

    const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
    if (formData.phone && !phoneRegex.test(formData.phone)) {
        errors.push('Please enter a valid phone number');
    }

    if (!formData.street || formData.street.trim() === '') {
        errors.push('Street address is required');
    }

    if (!formData.city || formData.city.trim() === '') {
        errors.push('City is required');
    }

    if (!formData.district || formData.district.trim() === '') {
        errors.push('District is required');
    }

    if (!formData.postalCode || formData.postalCode.trim() === '') {
        errors.push('Postal code is required');
    } else if (!isValidDistrictPostcode(formData.district, formData.postalCode)) {
        errors.push(`Selected district requires postcode ${getDistrictPostcode(formData.district)}`);
    }

    if (!formData.paymentMethod) {
        errors.push('Please select a payment method');
    }

    return errors;
};

// ============================================
// LOAD CHECKOUT PAGE
// ============================================
const loadCheckoutPage = async () => {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
        showToast('Please login to continue with checkout', 'error');
        window.location.href = 'login.html?redirect=checkout.html';
        return;
    }

    if (currentUser?.role === 'admin') {
        showToast('Administrators cannot checkout or make payments.', 'error');
        window.location.href = 'admin-dashboard.html';
        return;
    }

    const cartWithTotals = await getCartWithTotals();
    if (!cartWithTotals.items || cartWithTotals.items.length === 0) {
        showToast('Your cart is empty. Add items before checkout.', 'error');
        window.location.href = 'products.html';
        return;
    }

    updateCheckoutSummary(cartWithTotals);
    bindDistrictAutoFill();

    const promoApplyBtn = document.getElementById('applyPromoBtn');
    const promoCodeInput = document.getElementById('promoCode');
    if (promoApplyBtn && promoCodeInput) {
        promoApplyBtn.addEventListener('click', async () => {
            const enteredCode = promoCodeInput.value.trim().toUpperCase();
            if (!enteredCode) {
                appliedPromoCode = null;
                appliedPromoDiscount = 0;
                updatePromoFeedback('Enter a promo code to apply a discount.', 'info');
                updateCheckoutSummary(await getCartWithTotals());
                return;
            }

            if (!PROMO_CODES[enteredCode]) {
                appliedPromoCode = null;
                appliedPromoDiscount = 0;
                updatePromoFeedback('Promo code not recognized. Try TECHSHOP10, LESOTHO15, or DATAMAK20.', 'error');
                updateCheckoutSummary(await getCartWithTotals());
                return;
            }

            appliedPromoCode = enteredCode;
            appliedPromoDiscount = PROMO_CODES[enteredCode];
            updatePromoFeedback(`${enteredCode} applied successfully.`, 'success');
            updateCheckoutSummary(await getCartWithTotals());
        });
    }

    const userDoc = await getDoc(doc(db, collections.users, currentUser.uid));
    if (userDoc.exists()) {
        const userData = userDoc.data();
        const firstNameInput = document.getElementById('firstName');
        const lastNameInput = document.getElementById('lastName');
        const phoneInput = document.getElementById('phone');
        const emailDisplay = document.getElementById('emailDisplay');
        const streetInput = document.getElementById('street');
        const cityInput = document.getElementById('city');
        const districtInput = document.getElementById('district');
        const postalCodeInput = document.getElementById('postalCode');

        if (firstNameInput && userData.firstName) firstNameInput.value = userData.firstName;
        if (lastNameInput && userData.lastName) lastNameInput.value = userData.lastName;
        if (phoneInput && userData.phone) phoneInput.value = userData.phone;
        if (emailDisplay) emailDisplay.value = currentUser.email;
        if (streetInput) streetInput.value = userData.address || userData.addressLine || '';
        if (cityInput) cityInput.value = userData.city || 'Maseru';
        if (districtInput) {
            districtInput.value = userData.district || '';
        }

        const savedPostalCode = userData.postalCode || userData.postcode || '';
        if (postalCodeInput) {
            postalCodeInput.value = savedPostalCode || getDistrictPostcode(districtInput?.value || '') || '';
        }
    }

    const checkoutForm = document.getElementById('checkoutForm');
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const formData = {
                firstName: document.getElementById('firstName')?.value || '',
                lastName: document.getElementById('lastName')?.value || '',
                phone: document.getElementById('phone')?.value || '',
                street: document.getElementById('street')?.value || '',
                city: document.getElementById('city')?.value || '',
                district: document.getElementById('district')?.value || '',
                postalCode: document.getElementById('postalCode')?.value || '',
                paymentMethod: document.querySelector('input[name="paymentMethod"]:checked')?.value || '',
                notes: document.getElementById('notes')?.value || ''
            };

            const validationErrors = validateCheckoutForm(formData);
            if (validationErrors.length > 0) {
                validationErrors.forEach((error) => showToast(error, 'error'));
                return;
            }

            const result = await completeCheckout(formData);
            if (result.success) {
                window.location.href = 'orders.html';
            }
        });
    }
};

// ============================================
// GENERATE RECEIPT
// ============================================
const generateReceipt = (order) => `
    <div class="receipt">
        <div class="receipt-header">
            <h2>DataMak Technologies</h2>
            <p>Maseru, Lesotho</p>
            <p>Tel: +266 2222 1234 | Email: sales@datamak.co.ls</p>
            <h3>ORDER RECEIPT</h3>
        </div>
        <div class="receipt-body">
            <p><strong>Order ID:</strong> ${order.orderId}</p>
            <p><strong>Date:</strong> ${new Date(order.createdAt).toLocaleString()}</p>
            <p><strong>Customer:</strong> ${order.customerName}</p>
            <p><strong>Shipping Address:</strong> ${order.shippingAddress}</p>
            <hr>
            <table class="receipt-table">
                <thead>
                    <tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>
                </thead>
                <tbody>
                    ${order.items.map((item) => `
                        <tr>
                            <td>${escapeHtml(item.name)}</td>
                            <td>${item.quantity}</td>
                            <td>M ${formatPrice(item.price)}</td>
                            <td>M ${formatPrice(item.price * item.quantity)}</td>
                        </tr>
                    `).join('')}
                </tbody>
                <tfoot>
                    <tr><td colspan="3"><strong>Subtotal</strong></td><td>M ${formatPrice(order.subtotal)}</td></tr>
                    <tr><td colspan="3"><strong>Tax (15%)</strong></td><td>M ${formatPrice(order.tax)}</td></tr>
                    <tr><td colspan="3"><strong>Shipping</strong></td><td>M ${formatPrice(order.shipping)}</td></tr>
                    ${order.discount ? `<tr><td colspan="3"><strong>Discount</strong></td><td>-M ${formatPrice(order.discount)}</td></tr>` : ''}
                    <tr><td colspan="3"><strong>TOTAL</strong></td><td><strong>M ${formatPrice(order.total)}</strong></td></tr>
                </tfoot>
            </table>
            <p><strong>Payment Method:</strong> ${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod)}</p>
            <p><strong>Transaction ID:</strong> ${order.transactionId}</p>
            <hr>
            <p class="receipt-footer">Thank you for shopping with DataMak Technologies!</p>
        </div>
    </div>
`;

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

export {
    ORDER_STATUS,
    ORDER_STATUS_LABELS,
    PAYMENT_METHODS,
    PAYMENT_METHOD_LABELS,
    PROMO_CODES,
    createOrder,
    processPayment,
    completeCheckout,
    validateCheckoutForm,
    loadCheckoutPage,
    generateReceipt,
    formatPrice
};
