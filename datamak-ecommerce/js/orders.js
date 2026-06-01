// ============================================
// DataMak Technologies | Orders Module
// Handles: Order History, Order Tracking, Status Updates, Order Details
// ============================================

import { 
    auth, 
    db, 
    collections, 
    collection, 
    doc, 
    getDoc, 
    getDocs, 
    updateDoc,
    query, 
    where, 
    orderBy, 
    Timestamp
} from './firebase-config.js';

import { getCurrentUser, isAdmin } from './auth.js';
import { showToast, showGlobalLoader, hideGlobalLoader } from './ui.js';
import { formatPrice as cartFormatPrice } from './cart.js';

// ============================================
// ORDER STATUS CONSTANTS
// ============================================
const ORDER_STATUS = {
    PENDING: 'pending',
    PROCESSING: 'processing',
    SHIPPED: 'shipped',
    OUT_FOR_DELIVERY: 'out_for_delivery',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled'
};

const ORDER_STATUS_LABELS = {
    [ORDER_STATUS.PENDING]: 'Pending',
    [ORDER_STATUS.PROCESSING]: 'Processing',
    [ORDER_STATUS.SHIPPED]: 'Shipped',
    [ORDER_STATUS.OUT_FOR_DELIVERY]: 'Out for Delivery',
    [ORDER_STATUS.DELIVERED]: 'Delivered',
    [ORDER_STATUS.CANCELLED]: 'Cancelled'
};

const ORDER_STATUS_COLORS = {
    [ORDER_STATUS.PENDING]: '#F59E0B',
    [ORDER_STATUS.PROCESSING]: '#3B82F6',
    [ORDER_STATUS.SHIPPED]: '#8B5CF6',
    [ORDER_STATUS.OUT_FOR_DELIVERY]: '#0EA5E9',
    [ORDER_STATUS.DELIVERED]: '#22C55E',
    [ORDER_STATUS.CANCELLED]: '#EF4444'
};

const ORDER_STATUS_STEPS = [
    { status: ORDER_STATUS.PENDING, label: 'Order Placed', icon: 'fa-receipt' },
    { status: ORDER_STATUS.PROCESSING, label: 'Processing', icon: 'fa-cogs' },
    { status: ORDER_STATUS.SHIPPED, label: 'Shipped', icon: 'fa-truck' },
    { status: ORDER_STATUS.OUT_FOR_DELIVERY, label: 'Out for Delivery', icon: 'fa-truck-fast' },
    { status: ORDER_STATUS.DELIVERED, label: 'Delivered', icon: 'fa-check-circle' }
];

const sortOrdersByNewest = (orders) => {
    return [...orders].sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
        return dateB - dateA;
    });
};

// ============================================
// GET USER ORDERS
// ============================================
const getUserOrders = async (userId = null) => {
    try {
        const targetUserId = userId || auth.currentUser?.uid;
        
        if (!targetUserId) {
            return [];
        }
        
        const ordersRef = collection(db, collections.orders);
        const q = query(ordersRef, where("userId", "==", targetUserId));
        const querySnapshot = await getDocs(q);
        
        const orders = [];
        querySnapshot.forEach((docSnap) => {
            orders.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });
        
        return sortOrdersByNewest(orders);
    } catch (error) {
        console.error("Error loading user orders:", error);
        showToast("Error loading orders", "error");
        return [];
    }
};

// ============================================
// GET ALL ORDERS (Admin only)
// ============================================
const getAllOrders = async () => {
    try {
        const admin = await isAdmin();
        if (!admin) {
            showToast("Unauthorized access", "error");
            return [];
        }
        
        const ordersRef = collection(db, collections.orders);
        const q = query(ordersRef, orderBy("createdAt", "desc"));
        const querySnapshot = await getDocs(q);
        
        const orders = [];
        querySnapshot.forEach((docSnap) => {
            orders.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });
        
        return orders;
    } catch (error) {
        console.error("Error loading all orders:", error);
        showToast("Error loading orders", "error");
        return [];
    }
};

// ============================================
// GET ORDER BY ID
// ============================================
const getOrderById = async (orderId) => {
    try {
        const orderRef = doc(db, collections.orders, orderId);
        const orderSnap = await getDoc(orderRef);
        
        if (orderSnap.exists()) {
            return {
                id: orderSnap.id,
                ...orderSnap.data()
            };
        } else {
            showToast("Order not found", "error");
            return null;
        }
    } catch (error) {
        console.error("Error fetching order:", error);
        showToast("Error loading order details", "error");
        return null;
    }
};

// ============================================
// UPDATE ORDER STATUS (Admin only)
// ============================================
const updateOrderStatus = async (orderId, newStatus) => {
    try {
        const admin = await isAdmin();
        if (!admin) {
            showToast("Unauthorized: Admin access required", "error");
            return false;
        }
        
        const orderRef = doc(db, collections.orders, orderId);
        await updateDoc(orderRef, {
            orderStatus: newStatus,
            updatedAt: Timestamp.now()
        });
        
        showToast(`Order status updated to ${ORDER_STATUS_LABELS[newStatus]}`, "success");
        return true;
    } catch (error) {
        console.error("Error updating order status:", error);
        showToast("Error updating order status", "error");
        return false;
    }
};

// ============================================
// CANCEL ORDER (Customer or Admin)
// ============================================
const cancelOrder = async (orderId) => {
    try {
        const order = await getOrderById(orderId);
        
        if (!order) {
            return false;
        }
        
        const user = auth.currentUser;
        const admin = await isAdmin();
        
        // Check if user owns the order or is admin
        if (order.userId !== user?.uid && !admin) {
            showToast("You cannot cancel this order", "error");
            return false;
        }
        
        // Only pending orders can be cancelled
        if (order.orderStatus !== ORDER_STATUS.PENDING) {
            showToast("Only pending orders can be cancelled", "error");
            return false;
        }
        
        const orderRef = doc(db, collections.orders, orderId);
        await updateDoc(orderRef, {
            orderStatus: ORDER_STATUS.CANCELLED,
            updatedAt: Timestamp.now()
        });
        
        showToast("Order cancelled successfully", "success");
        return true;
    } catch (error) {
        console.error("Error cancelling order:", error);
        showToast("Error cancelling order", "error");
        return false;
    }
};

// ============================================
// RENDER ORDER STATUS TIMELINE
// ============================================
const renderOrderTimeline = (currentStatus) => {
    let timelineHtml = '<div class="timeline-container">';
    
    ORDER_STATUS_STEPS.forEach((step, index) => {
        const isCompleted = getStepStatus(step.status, currentStatus);
        const isCurrent = step.status === currentStatus;
        
        timelineHtml += `
            <div class="timeline-step ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}">
                <div class="timeline-icon">
                    <i class="fas ${step.icon}"></i>
                </div>
                <div class="timeline-content">
                    <p class="timeline-label">${step.label}</p>
                    ${isCurrent ? '<span class="timeline-badge">Current</span>' : ''}
                </div>
                ${index < ORDER_STATUS_STEPS.length - 1 ? '<div class="timeline-line"></div>' : ''}
            </div>
        `;
    });
    
    // If cancelled, show cancelled status
    if (currentStatus === ORDER_STATUS.CANCELLED) {
        timelineHtml += `
            <div class="timeline-step cancelled">
                <div class="timeline-icon">
                    <i class="fas fa-times-circle"></i>
                </div>
                <div class="timeline-content">
                    <p class="timeline-label">Cancelled</p>
                </div>
            </div>
        `;
    }
    
    timelineHtml += '</div>';
    return timelineHtml;
};

const getStepStatus = (stepStatus, currentStatus) => {
    if (currentStatus === ORDER_STATUS.CANCELLED) return false;
    
    const stepOrder = [
        ORDER_STATUS.PENDING,
        ORDER_STATUS.PROCESSING,
        ORDER_STATUS.SHIPPED,
        ORDER_STATUS.OUT_FOR_DELIVERY,
        ORDER_STATUS.DELIVERED
    ];
    const stepIndex = stepOrder.indexOf(stepStatus);
    const currentIndex = stepOrder.indexOf(currentStatus);
    
    return stepIndex <= currentIndex;
};

// ============================================
// RENDER ORDERS PAGE
// ============================================
const renderOrdersPage = async () => {
    const ordersContainer = document.getElementById('ordersContainer');
    
    if (!ordersContainer) return;
    
    showGlobalLoader();
    const orders = await getUserOrders();
    hideGlobalLoader();
    
    if (!orders || orders.length === 0) {
        ordersContainer.innerHTML = `
            <div class="empty-orders">
                <i class="fas fa-shopping-bag"></i>
                <h3>No orders yet</h3>
                <p>Start shopping to see your orders here</p>
                <a href="products.html" class="btn-primary">Start Shopping</a>
            </div>
        `;
        return;
    }
    
    let ordersHtml = '<div class="orders-list">';
    
    for (const order of orders) {
        const orderDate = formatDate(order.createdAt);
        const statusLabel = ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus;
        const statusColor = ORDER_STATUS_COLORS[order.orderStatus] || '#64748B';
        
        ordersHtml += `
            <div class="order-card" data-order-id="${order.id}">
                <div class="order-header">
                    <div class="order-info">
                        <span class="order-number">${escapeHtml(order.orderId)}</span>
                        <span class="order-date"><i class="far fa-calendar-alt"></i> ${orderDate}</span>
                    </div>
                    <div class="order-status" style="background: ${statusColor}20; color: ${statusColor};">
                        ${statusLabel}
                    </div>
                </div>
                <div class="order-items-preview">
                    ${order.items.slice(0, 3).map(item => `
                        <div class="order-item-preview">
                            <span>${escapeHtml(item.name)} x ${item.quantity}</span>
                            <span>M ${formatPrice(item.total)}</span>
                        </div>
                    `).join('')}
                    ${order.items.length > 3 ? `<div class="order-more">+${order.items.length - 3} more items</div>` : ''}
                </div>
                <div class="order-footer">
                    <div class="order-total">Total: <strong>M ${formatPrice(order.total)}</strong></div>
                    <div class="order-actions">
                        <button class="btn-small view-order-btn" data-order-id="${order.id}">View Details</button>
                        ${order.orderStatus === ORDER_STATUS.PENDING ? 
                            `<button class="btn-small btn-danger cancel-order-btn" data-order-id="${order.id}">Cancel Order</button>` : ''}
                    </div>
                </div>
            </div>
        `;
    }
    
    ordersHtml += '</div>';
    ordersContainer.innerHTML = ordersHtml;
    
    // Attach event listeners
    document.querySelectorAll('.view-order-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const orderId = btn.dataset.orderId;
            showOrderDetailsModal(orderId);
        });
    });
    
    document.querySelectorAll('.cancel-order-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const orderId = btn.dataset.orderId;
            if (confirm('Are you sure you want to cancel this order?')) {
                await cancelOrder(orderId);
                renderOrdersPage();
            }
        });
    });
};

// ============================================
// SHOW ORDER DETAILS MODAL
// ============================================
const showOrderDetailsModal = async (orderId) => {
    showGlobalLoader();
    const order = await getOrderById(orderId);
    hideGlobalLoader();
    
    if (!order) return;
    
    const orderDate = formatDate(order.createdAt);
    const statusLabel = ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus;
    const statusColor = ORDER_STATUS_COLORS[order.orderStatus] || '#64748B';
    
    const modalHtml = `
        <div id="orderModal" class="modal">
            <div class="modal-content modal-large">
                <div class="modal-header">
                    <h3>Order Details</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="order-details-header">
                        <div>
                            <p><strong>Order ID:</strong> ${escapeHtml(order.orderId)}</p>
                            <p><strong>Date:</strong> ${orderDate}</p>
                            <p><strong>Status:</strong> <span style="color: ${statusColor}">${statusLabel}</span></p>
                        </div>
                        <div>
                            <p><strong>Payment Method:</strong> ${order.paymentMethod?.toUpperCase() || 'N/A'}</p>
                            <p><strong>Payment Status:</strong> ${order.paymentStatus || 'Pending'}</p>
                        </div>
                    </div>
                    
                    <div class="order-timeline">
                        <h4>Order Progress</h4>
                        ${renderOrderTimeline(order.orderStatus)}
                    </div>
                    
                    <div class="order-shipping-address">
                        <h4>Shipping Address</h4>
                        <p>${escapeHtml(order.customerName)}</p>
                        <p>${escapeHtml(order.shippingAddress?.street || '')}</p>
                        <p>${escapeHtml(order.shippingAddress?.city || '')}, ${escapeHtml(order.shippingAddress?.district || '')}</p>
                        <p>Phone: ${escapeHtml(order.customerPhone || '')}</p>
                    </div>
                    
                    <div class="order-items-full">
                        <h4>Items</h4>
                        <table class="order-items-table">
                            <thead>
                                <tr><th>Product</th><th>Quantity</th><th>Price</th><th>Total</th></tr>
                            </thead>
                            <tbody>
                                ${order.items.map(item => `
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
                                <tr><td colspan="3"><strong>TOTAL</strong></td><td><strong>M ${formatPrice(order.total)}</strong></td></tr>
                            </tfoot>
                        </table>
                    </div>
                    
                    ${order.notes ? `<div class="order-notes"><h4>Notes</h4><p>${escapeHtml(order.notes)}</p></div>` : ''}
                </div>
            </div>
        </div>
    `;
    
    // Remove existing modal
    const existingModal = document.getElementById('orderModal');
    if (existingModal) existingModal.remove();
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    const modal = document.getElementById('orderModal');
    const closeBtn = modal.querySelector('.modal-close');
    
    closeBtn.addEventListener('click', () => {
        modal.remove();
    });
    
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.remove();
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

const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-LS', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
};

// ============================================
// INITIALIZE ORDERS PAGE
// ============================================
const initOrdersPage = async () => {
    const user = await getCurrentUser();
    if (!user) {
        window.location.href = 'login.html?redirect=orders.html';
        return;
    }
    
    await renderOrdersPage();
};

// ============================================
// EXPORT FUNCTIONS
// ============================================
export {
    ORDER_STATUS,
    ORDER_STATUS_LABELS,
    ORDER_STATUS_COLORS,
    getUserOrders,
    getAllOrders,
    getOrderById,
    updateOrderStatus,
    cancelOrder,
    renderOrdersPage,
    renderOrderTimeline,
    initOrdersPage,
    formatPrice
};
