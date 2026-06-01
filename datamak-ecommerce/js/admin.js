// ============================================
// DataMak Technologies | Admin Module
// Handles: Dashboard Stats, Product Management, User Management, Order Management, Hosting Plans
// ============================================

import {
    db,
    collections,
    collection,
    doc,
    getDoc,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    Timestamp
} from './firebase-config.js';

import { getCurrentUser, isAdmin } from './auth.js';
import { showToast, showGlobalLoader, hideGlobalLoader } from './ui.js';
import {
    getAllNotifications,
    sendCustomerNotification,
    setNotificationActiveState
} from './notifications.js';

const CATEGORY_OPTIONS = [
    'Computers',
    'Laptops',
    'Printers',
    'Networking Equipment',
    'ICT Accessories',
    'Hosting Packages',
    'VPS Hosting',
    'Domains'
];

const ORDER_STATUS_LABELS = {
    pending: 'Pending',
    processing: 'Processing',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled'
};

const ORDER_STATUS_FLOW = {
    pending: ['pending', 'processing', 'cancelled'],
    processing: ['processing', 'shipped', 'cancelled'],
    shipped: ['shipped', 'out_for_delivery', 'cancelled'],
    out_for_delivery: ['out_for_delivery', 'delivered', 'cancelled'],
    delivered: ['delivered', 'cancelled'],
    cancelled: ['cancelled']
};

const adminState = {
    products: [],
    users: [],
    orders: [],
    hostingPlans: [],
    notifications: []
};

const sortRecordsByNewest = (records) => {
    return [...records].sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
        return dateB - dateA;
    });
};

// ============================================
// ADMIN AUTH CHECK
// ============================================
const checkAdminAccess = async () => {
    const admin = await isAdmin();
    if (!admin) {
        showToast('Unauthorized access. Admin privileges required.', 'error');
        window.location.href = 'index.html';
        return false;
    }
    return true;
};

// ============================================
// DASHBOARD STATISTICS
// ============================================
const getDashboardStats = async () => {
    try {
        const usersSnapshot = await getDocs(collection(db, collections.users));
        const productsSnapshot = await getDocs(collection(db, collections.products));
        const ordersSnapshot = await getDocs(collection(db, collections.orders));

        let totalRevenue = 0;
        ordersSnapshot.forEach((docSnap) => {
            const order = docSnap.data();
            if (order.orderStatus !== 'cancelled') {
                totalRevenue += Number(order.total || 0);
            }
        });

        const pendingQuery = query(collection(db, collections.orders), where('orderStatus', '==', 'pending'));
        const pendingSnapshot = await getDocs(pendingQuery);

        const lowStockQuery = query(collection(db, collections.products), where('stock', '<', 10));
        const lowStockSnapshot = await getDocs(lowStockQuery);

        return {
            totalUsers: usersSnapshot.size,
            totalProducts: productsSnapshot.size,
            totalOrders: ordersSnapshot.size,
            totalRevenue: totalRevenue.toFixed(2),
            pendingOrders: pendingSnapshot.size,
            lowStockProducts: lowStockSnapshot.size
        };
    } catch (error) {
        console.error('Error getting dashboard stats:', error);
        return {
            totalUsers: 0,
            totalProducts: 0,
            totalOrders: 0,
            totalRevenue: 0,
            pendingOrders: 0,
            lowStockProducts: 0
        };
    }
};

const renderDashboardStats = async () => {
    const stats = await getDashboardStats();
    const statElements = {
        totalUsers: document.getElementById('statTotalUsers'),
        totalProducts: document.getElementById('statTotalProducts'),
        totalOrders: document.getElementById('statTotalOrders'),
        totalRevenue: document.getElementById('statTotalRevenue'),
        pendingOrders: document.getElementById('statPendingOrders'),
        lowStock: document.getElementById('statLowStock')
    };

    if (statElements.totalUsers) statElements.totalUsers.textContent = stats.totalUsers;
    if (statElements.totalProducts) statElements.totalProducts.textContent = stats.totalProducts;
    if (statElements.totalOrders) statElements.totalOrders.textContent = stats.totalOrders;
    if (statElements.totalRevenue) statElements.totalRevenue.textContent = `M ${formatPrice(stats.totalRevenue)}`;
    if (statElements.pendingOrders) statElements.pendingOrders.textContent = stats.pendingOrders;
    if (statElements.lowStock) statElements.lowStock.textContent = stats.lowStockProducts;
};

// ============================================
// PRODUCT MANAGEMENT
// ============================================
const getAllProducts = async () => {
    try {
        const productsRef = collection(db, collections.products);
        const snapshot = await getDocs(query(productsRef, orderBy('createdAt', 'desc')));

        const products = [];
        snapshot.forEach((docSnap) => {
            products.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });

        adminState.products = products;
        return products;
    } catch (error) {
        console.error('Error getting products:', error);
        return [];
    }
};

const normalizeProductPayload = (productData) => {
    const basePrice = Number(productData.basePrice);
    const discountPrice = Number(productData.discountPrice);
    const stock = Math.max(0, Number(productData.stock));
    const hasDiscount = Number.isFinite(discountPrice) && discountPrice > 0 && discountPrice < basePrice;

    return {
        name: productData.name.trim(),
        category: productData.category.trim(),
        description: productData.description.trim(),
        imageUrl: productData.imageUrl.trim(),
        stock,
        featured: !!productData.featured,
        inStock: stock > 0,
        specs: productData.specs,
        price: hasDiscount ? discountPrice : basePrice,
        originalPrice: hasDiscount ? basePrice : null,
        discountPrice: hasDiscount ? discountPrice : null
    };
};

const validateProductData = (productData) => {
    if (!productData.name.trim()) return 'Product name is required.';
    if (!productData.category.trim()) return 'Product category is required.';
    if (!productData.description.trim()) return 'Product description is required.';
    if (!productData.imageUrl.trim()) return 'Product image URL/path is required.';

    const basePrice = Number(productData.basePrice);
    if (!Number.isFinite(basePrice) || basePrice <= 0) return 'Base price must be greater than zero.';

    const stock = Number(productData.stock);
    if (!Number.isFinite(stock) || stock < 0) return 'Stock must be zero or greater.';

    if (productData.discountPrice !== '') {
        const discountPrice = Number(productData.discountPrice);
        if (!Number.isFinite(discountPrice) || discountPrice <= 0) {
            return 'Discount price must be greater than zero.';
        }
        if (discountPrice >= basePrice) {
            return 'Discount price must be lower than the base price.';
        }
    }

    return null;
};

const addProduct = async (productData) => {
    try {
        const productsRef = collection(db, collections.products);
        const payload = normalizeProductPayload(productData);

        const docRef = await addDoc(productsRef, {
            ...payload,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        });

        showToast('Product added successfully!', 'success');
        return { success: true, id: docRef.id };
    } catch (error) {
        console.error('Error adding product:', error);
        showToast('Error adding product', 'error');
        return { success: false };
    }
};

const updateProduct = async (productId, productData) => {
    try {
        const productRef = doc(db, collections.products, productId);
        const payload = normalizeProductPayload(productData);

        await updateDoc(productRef, {
            ...payload,
            updatedAt: Timestamp.now()
        });

        showToast('Product updated successfully!', 'success');
        return { success: true };
    } catch (error) {
        console.error('Error updating product:', error);
        showToast('Error updating product', 'error');
        return { success: false };
    }
};

const deleteProduct = async (productId) => {
    if (!confirm('Are you sure you want to delete this product? This action cannot be undone.')) {
        return false;
    }

    try {
        await deleteDoc(doc(db, collections.products, productId));
        showToast('Product deleted successfully!', 'success');
        return true;
    } catch (error) {
        console.error('Error deleting product:', error);
        showToast('Error deleting product', 'error');
        return false;
    }
};

const toggleProductFeatured = async (productId, featured) => {
    try {
        await updateDoc(doc(db, collections.products, productId), {
            featured,
            updatedAt: Timestamp.now()
        });

        showToast(`Product ${featured ? 'marked as featured' : 'removed from featured'} successfully!`, 'success');
        return true;
    } catch (error) {
        console.error('Error updating featured state:', error);
        showToast('Error updating featured state', 'error');
        return false;
    }
};

// ============================================
// USER MANAGEMENT
// ============================================
const getAllUsers = async () => {
    try {
        const usersRef = collection(db, collections.users);
        const snapshot = await getDocs(query(usersRef, orderBy('createdAt', 'desc')));

        const users = [];
        snapshot.forEach((docSnap) => {
            users.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });

        adminState.users = users;
        return users;
    } catch (error) {
        console.error('Error getting users:', error);
        return [];
    }
};

const updateUserRole = async (userId, newRole) => {
    try {
        await updateDoc(doc(db, collections.users, userId), {
            role: newRole,
            updatedAt: Timestamp.now()
        });

        showToast(`User role updated to ${newRole}`, 'success');
        return true;
    } catch (error) {
        console.error('Error updating user role:', error);
        showToast('Error updating user role', 'error');
        return false;
    }
};

const toggleUserStatus = async (userId, isActive) => {
    try {
        await updateDoc(doc(db, collections.users, userId), {
            isActive,
            updatedAt: Timestamp.now()
        });

        showToast(`User ${isActive ? 'activated' : 'deactivated'} successfully`, 'success');
        return true;
    } catch (error) {
        console.error('Error toggling user status:', error);
        showToast('Error updating user status', 'error');
        return false;
    }
};

const getOrdersForUser = async (userId) => {
    try {
        const ordersRef = collection(db, collections.orders);
        const snapshot = await getDocs(query(ordersRef, where('userId', '==', userId)));
        const orders = [];
        snapshot.forEach((docSnap) => {
            orders.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });
        return sortRecordsByNewest(orders);
    } catch (error) {
        console.error('Error getting user order history:', error);
        return [];
    }
};

// ============================================
// ORDER MANAGEMENT
// ============================================
const getAllOrdersAdmin = async () => {
    try {
        const ordersRef = collection(db, collections.orders);
        const snapshot = await getDocs(query(ordersRef, orderBy('createdAt', 'desc')));

        const orders = [];
        snapshot.forEach((docSnap) => {
            orders.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });

        adminState.orders = orders;
        return orders;
    } catch (error) {
        console.error('Error getting orders:', error);
        return [];
    }
};

const canTransitionOrderStatus = (currentStatus, nextStatus) => {
    const allowedStatuses = ORDER_STATUS_FLOW[currentStatus] || [currentStatus];
    return allowedStatuses.includes(nextStatus);
};

const updateOrderStatusAdmin = async (orderId, newStatus) => {
    try {
        const orderRef = doc(db, collections.orders, orderId);
        const orderSnap = await getDoc(orderRef);

        if (!orderSnap.exists()) {
            showToast('Order not found', 'error');
            return false;
        }

        const currentStatus = orderSnap.data().orderStatus || 'pending';
        if (!canTransitionOrderStatus(currentStatus, newStatus)) {
            showToast(`Invalid order status change from ${ORDER_STATUS_LABELS[currentStatus] || currentStatus}`, 'error');
            return false;
        }

        await updateDoc(orderRef, {
            orderStatus: newStatus,
            updatedAt: Timestamp.now()
        });

        showToast(`Order status updated to ${ORDER_STATUS_LABELS[newStatus] || newStatus}`, 'success');
        return true;
    } catch (error) {
        console.error('Error updating order status:', error);
        if (error?.code === 'permission-denied') {
            showToast('Order updates are blocked by Firestore rules. Publish the latest rules first.', 'error');
            return false;
        }

        showToast('Error updating order status', 'error');
        return false;
    }
};

// ============================================
// HOSTING PLAN MANAGEMENT
// ============================================
const getAllHostingPlans = async () => {
    try {
        const hostingRef = collection(db, collections.hostingPlans);
        const snapshot = await getDocs(query(hostingRef, orderBy('price', 'asc')));

        const plans = [];
        snapshot.forEach((docSnap) => {
            plans.push({
                id: docSnap.id,
                ...docSnap.data()
            });
        });

        adminState.hostingPlans = plans;
        return plans;
    } catch (error) {
        console.error('Error getting hosting plans:', error);
        return [];
    }
};

const addHostingPlan = async (planData) => {
    try {
        const docRef = await addDoc(collection(db, collections.hostingPlans), {
            ...planData,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        });

        showToast('Hosting plan added successfully!', 'success');
        return { success: true, id: docRef.id };
    } catch (error) {
        console.error('Error adding hosting plan:', error);
        showToast('Error adding hosting plan', 'error');
        return { success: false };
    }
};

const updateHostingPlan = async (planId, planData) => {
    try {
        await updateDoc(doc(db, collections.hostingPlans, planId), {
            ...planData,
            updatedAt: Timestamp.now()
        });

        showToast('Hosting plan updated successfully!', 'success');
        return { success: true };
    } catch (error) {
        console.error('Error updating hosting plan:', error);
        showToast('Error updating hosting plan', 'error');
        return { success: false };
    }
};

const deleteHostingPlan = async (planId) => {
    if (!confirm('Are you sure you want to delete this hosting plan?')) {
        return false;
    }

    try {
        await deleteDoc(doc(db, collections.hostingPlans, planId));
        showToast('Hosting plan deleted successfully!', 'success');
        return true;
    } catch (error) {
        console.error('Error deleting hosting plan:', error);
        showToast('Error deleting hosting plan', 'error');
        return false;
    }
};

// ============================================
// ADMIN UI RENDERERS
// ============================================
const renderAdminNotificationsList = async () => {
    const container = document.getElementById('adminNotificationsList');
    if (!container) return;

    const notifications = await getAllNotifications();
    const customerNotifications = notifications
        .filter((notification) => notification.targetRole === 'customer' || notification.targetRole === 'all')
        .slice(0, 8);

    adminState.notifications = customerNotifications;

    if (customerNotifications.length === 0) {
        container.innerHTML = '<p class="admin-empty-state">No customer broadcasts have been sent yet.</p>';
        return;
    }

    container.innerHTML = customerNotifications.map((notification) => {
        const typeLabel = notification.type === 'sale' ? 'Sale' : 'General';
        const stateLabel = notification.isActive ? 'Active' : 'Inactive';

        return `
            <article class="admin-notification-item">
                <div class="admin-notification-top">
                    <div>
                        <strong>${escapeHtml(notification.title)}</strong>
                        <div class="admin-notification-meta">
                            <span class="badge ${notification.isActive ? 'success' : ''}">${stateLabel}</span>
                            <span class="badge">${escapeHtml(typeLabel)}</span>
                            <span>${formatDate(notification.createdAt)}</span>
                        </div>
                    </div>
                    <button
                        class="btn-small toggle-notification-state"
                        data-id="${notification.id}"
                        data-active="${notification.isActive ? 'true' : 'false'}"
                    >
                        ${notification.isActive ? 'Disable' : 'Enable'}
                    </button>
                </div>
                <p>${escapeHtml(notification.message)}</p>
                <div class="admin-notification-meta">
                    <span>CTA: ${escapeHtml(notification.ctaLabel || 'Shop now')}</span>
                    <span>${escapeHtml(notification.ctaUrl || 'products.html')}</span>
                </div>
            </article>
        `;
    }).join('');

    document.querySelectorAll('.toggle-notification-state').forEach((button) => {
        button.addEventListener('click', async () => {
            const nextState = button.dataset.active !== 'true';
            const result = await setNotificationActiveState(button.dataset.id, nextState);
            showToast(result.message, result.success ? 'success' : 'error');

            if (result.success) {
                await renderAdminNotificationsList();
            }
        });
    });
};

const renderAdminProductsTable = async () => {
    const container = document.getElementById('adminProductsTable');
    if (!container) return;

    showGlobalLoader();
    const products = await getAllProducts();
    hideGlobalLoader();

    if (products.length === 0) {
        container.innerHTML = '<tr><td colspan="7" class="text-center">No products found</td></tr>';
        return;
    }

    container.innerHTML = products.map((product) => {
        const basePrice = Number(product.originalPrice || product.price || 0);
        const livePrice = Number(product.price || 0);
        const discountPrice = Number(product.discountPrice || 0);
        const hasDiscount = Number.isFinite(discountPrice) && discountPrice > 0 && discountPrice < basePrice;

        return `
            <tr>
                <td>${escapeHtml(product.name)}</td>
                <td>${escapeHtml(product.category || 'Uncategorized')}</td>
                <td>
                    <div class="price-stack">
                        <strong>M ${formatPrice(livePrice)}</strong>
                        ${hasDiscount ? `<small>M ${formatPrice(basePrice)}</small>` : ''}
                    </div>
                </td>
                <td>${hasDiscount ? `M ${formatPrice(discountPrice)}` : '<span class="badge">None</span>'}</td>
                <td>${product.stock || 0}</td>
                <td>${product.featured ? '<span class="badge success">Yes</span>' : '<span class="badge">No</span>'}</td>
                <td>
                    <div class="admin-table-actions">
                        <button class="btn-small admin-icon-btn edit-product" data-id="${product.id}" title="Edit product" aria-label="Edit product">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button class="btn-small admin-icon-btn toggle-featured" data-id="${product.id}" data-featured="${product.featured ? 'true' : 'false'}" title="${product.featured ? 'Unfeature product' : 'Feature product'}" aria-label="${product.featured ? 'Unfeature product' : 'Feature product'}">
                            <i class="fas ${product.featured ? 'fa-star-half-alt' : 'fa-star'}"></i>
                        </button>
                        <button class="btn-small btn-danger admin-icon-btn delete-product" data-id="${product.id}" title="Delete product" aria-label="Delete product">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    document.querySelectorAll('.edit-product').forEach((button) => {
        button.addEventListener('click', () => openProductModal(button.dataset.id));
    });

    document.querySelectorAll('.toggle-featured').forEach((button) => {
        button.addEventListener('click', async () => {
            const featured = button.dataset.featured === 'true';
            const success = await toggleProductFeatured(button.dataset.id, !featured);
            if (success) {
                await Promise.all([renderAdminProductsTable(), renderDashboardStats()]);
            }
        });
    });

    document.querySelectorAll('.delete-product').forEach((button) => {
        button.addEventListener('click', async () => {
            const success = await deleteProduct(button.dataset.id);
            if (success) {
                await Promise.all([renderAdminProductsTable(), renderDashboardStats()]);
            }
        });
    });
};

const renderAdminUsersTable = async () => {
    const container = document.getElementById('adminUsersTable');
    if (!container) return;

    showGlobalLoader();
    const users = await getAllUsers();
    hideGlobalLoader();

    if (users.length === 0) {
        container.innerHTML = '<tr><td colspan="8" class="text-center">No users found</td></tr>';
        return;
    }

    container.innerHTML = users.map((user) => `
        <tr>
            <td>${escapeHtml(formatUserName(user))}</td>
            <td>${escapeHtml(user.email || 'N/A')}</td>
            <td>${escapeHtml(user.phone || 'N/A')}</td>
            <td>${escapeHtml(user.district || 'N/A')}</td>
            <td>M ${formatPrice(user.balance || 0)}</td>
            <td><span class="role-badge ${user.role || 'customer'}">${escapeHtml(user.role || 'customer')}</span></td>
            <td>${user.isActive !== false ? '<span class="badge success">Active</span>' : '<span class="badge danger">Disabled</span>'}</td>
            <td>
                <button class="btn-small view-user" data-id="${user.id}">View</button>
                <select class="role-select" data-id="${user.id}">
                    <option value="customer" ${user.role === 'customer' ? 'selected' : ''}>Customer</option>
                    <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
                </select>
                <button class="btn-small toggle-status" data-id="${user.id}" data-status="${user.isActive !== false ? 'true' : 'false'}">
                    ${user.isActive !== false ? 'Disable' : 'Enable'}
                </button>
            </td>
        </tr>
    `).join('');

    document.querySelectorAll('.view-user').forEach((button) => {
        button.addEventListener('click', () => openUserDetailsModal(button.dataset.id));
    });

    document.querySelectorAll('.role-select').forEach((select) => {
        select.addEventListener('change', async () => {
            const success = await updateUserRole(select.dataset.id, select.value);
            if (success) {
                await renderAdminUsersTable();
            }
        });
    });

    document.querySelectorAll('.toggle-status').forEach((button) => {
        button.addEventListener('click', async () => {
            const currentStatus = button.dataset.status === 'true';
            const success = await toggleUserStatus(button.dataset.id, !currentStatus);
            if (success) {
                await renderAdminUsersTable();
            }
        });
    });
};

const renderAdminOrdersTable = async () => {
    const container = document.getElementById('adminOrdersTable');
    if (!container) return;

    showGlobalLoader();
    const orders = await getAllOrdersAdmin();
    hideGlobalLoader();

    if (orders.length === 0) {
        container.innerHTML = '<tr><td colspan="6" class="text-center">No orders found</td></tr>';
        return;
    }

    container.innerHTML = orders.map((order) => {
        const allowedStatuses = ORDER_STATUS_FLOW[order.orderStatus] || [order.orderStatus];
        return `
            <tr>
                <td>${escapeHtml(order.orderId || order.id)}</td>
                <td>
                    <strong>${escapeHtml(order.customerName || 'Unknown Customer')}</strong><br>
                    <small>${escapeHtml(order.customerEmail || 'No email')}</small>
                </td>
                <td>M ${formatPrice(order.total || 0)}</td>
                <td>${formatDate(order.createdAt)}</td>
                <td><span class="status-badge ${escapeHtml(order.orderStatus || 'pending')}">${escapeHtml(ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus || 'Pending')}</span></td>
                <td>
                    <select class="order-status-select" data-id="${order.id}" data-current="${order.orderStatus || 'pending'}">
                        ${allowedStatuses.map((status) => `
                            <option value="${status}" ${status === order.orderStatus ? 'selected' : ''}>${ORDER_STATUS_LABELS[status] || status}</option>
                        `).join('')}
                    </select>
                    <button class="btn-small view-order" data-id="${order.id}">View</button>
                </td>
            </tr>
        `;
    }).join('');

    document.querySelectorAll('.order-status-select').forEach((select) => {
        select.addEventListener('change', async () => {
            const success = await updateOrderStatusAdmin(select.dataset.id, select.value);
            if (success) {
                await Promise.all([renderAdminOrdersTable(), renderDashboardStats()]);
            } else {
                await renderAdminOrdersTable();
            }
        });
    });

    document.querySelectorAll('.view-order').forEach((button) => {
        button.addEventListener('click', () => openOrderDetailsModal(button.dataset.id));
    });
};

const renderAdminHostingTable = async () => {
    const container = document.getElementById('adminHostingTable');
    if (!container) return;

    showGlobalLoader();
    const plans = await getAllHostingPlans();
    hideGlobalLoader();

    if (plans.length === 0) {
        container.innerHTML = '<tr><td colspan="6" class="text-center">No hosting plans found</td></tr>';
        return;
    }

    container.innerHTML = plans.map((plan) => `
        <tr>
            <td>${escapeHtml(plan.name)}</td>
            <td>${escapeHtml(plan.storage || 'Included')}</td>
            <td>${escapeHtml(plan.bandwidth || 'Included')}</td>
            <td>${escapeHtml(plan.domains || 'Included')}</td>
            <td>M ${formatPrice(plan.price)}/mo</td>
            <td>
                <div class="admin-table-actions">
                    <button class="btn-small admin-icon-btn edit-hosting" data-id="${plan.id}" title="Edit hosting plan" aria-label="Edit hosting plan">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button class="btn-small btn-danger admin-icon-btn delete-hosting" data-id="${plan.id}" title="Delete hosting plan" aria-label="Delete hosting plan">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    document.querySelectorAll('.edit-hosting').forEach((button) => {
        button.addEventListener('click', () => {
            showToast('Hosting plan editing is still pending.', 'error');
        });
    });

    document.querySelectorAll('.delete-hosting').forEach((button) => {
        button.addEventListener('click', async () => {
            const success = await deleteHostingPlan(button.dataset.id);
            if (success) {
                await renderAdminHostingTable();
            }
        });
    });
};

// ============================================
// MODAL WORKFLOWS
// ============================================
const ensureAdminModalStyles = () => {
    if (document.getElementById('adminModalStyles')) return;

    const style = document.createElement('style');
    style.id = 'adminModalStyles';
    style.textContent = `
        .admin-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.6);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            z-index: 10000;
        }

        .admin-modal {
            width: min(920px, 100%);
            max-height: 90vh;
            overflow-y: auto;
            background: #fff;
            color: #020817;
            border-radius: 20px;
            box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
        }

        .admin-modal-header,
        .admin-modal-body {
            padding: 20px 24px;
        }

        .admin-modal-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            border-bottom: 1px solid #e2e8f0;
        }

        .admin-modal-header h3 {
            margin: 0 0 6px;
            color: #020817;
        }

        .admin-modal-header p {
            margin: 0;
            color: #64748b;
        }

        .admin-modal-body,
        .admin-modal-body h4,
        .admin-modal-body p,
        .admin-modal-body strong,
        .admin-modal-body span,
        .admin-modal-body li {
            color: #020817;
        }

        .admin-modal-body h4 {
            margin: 0 0 12px;
        }

        .admin-modal-close {
            border: none;
            background: transparent;
            font-size: 1.4rem;
            cursor: pointer;
            color: #0f172a;
        }

        .admin-modal-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px;
        }

        .admin-modal-grid .full-width {
            grid-column: 1 / -1;
        }

        .admin-modal-field {
            display: grid;
            gap: 8px;
        }

        .admin-modal-field label {
            font-weight: 600;
            color: #0f172a;
        }

        .admin-modal-field input,
        .admin-modal-field textarea,
        .admin-modal-field select {
            width: 100%;
            padding: 12px 14px;
            border: 1px solid #cbd5e1;
            border-radius: 12px;
            font: inherit;
            color: #020817;
            background: #ffffff;
        }

        .admin-modal-field input::placeholder,
        .admin-modal-field textarea::placeholder {
            color: #64748b;
        }

        .admin-modal-field textarea {
            min-height: 110px;
            resize: vertical;
        }

        .admin-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 12px;
            margin-top: 20px;
            flex-wrap: wrap;
        }

        .admin-modal-summary {
            display: grid;
            gap: 12px;
            margin-bottom: 18px;
        }

        .admin-modal-summary-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            padding: 14px 16px;
            color: #020817;
        }

        .admin-modal-order-list {
            display: grid;
            gap: 12px;
        }

        .admin-modal-order-item {
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            padding: 14px 16px;
            background: #fff;
            color: #020817;
        }

        .admin-modal-order-item strong,
        .admin-modal-order-item p {
            display: block;
            margin-bottom: 4px;
            color: #020817;
        }

        .admin-checkbox-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding-top: 30px;
        }

        .admin-checkbox-row input {
            width: auto;
        }

        @media (max-width: 720px) {
            .admin-modal-grid {
                grid-template-columns: 1fr;
            }
        }
    `;
    document.head.appendChild(style);
};

const openModal = ({ title, subtitle = '', content, onMount = null }) => {
    ensureAdminModalStyles();

    const existing = document.getElementById('adminModalOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'adminModalOverlay';
    overlay.className = 'admin-modal-overlay';
    overlay.innerHTML = `
        <div class="admin-modal">
            <div class="admin-modal-header">
                <div>
                    <h3>${escapeHtml(title)}</h3>
                    ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
                </div>
                <button class="admin-modal-close" type="button" aria-label="Close">&times;</button>
            </div>
            <div class="admin-modal-body">${content}</div>
        </div>
    `;

    const close = () => overlay.remove();
    overlay.querySelector('.admin-modal-close').addEventListener('click', close);
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) close();
    });

    document.body.appendChild(overlay);
    if (typeof onMount === 'function') onMount(overlay, close);
};

const buildCategoryOptions = () => {
    const categories = new Set([...CATEGORY_OPTIONS, ...adminState.products.map((product) => product.category).filter(Boolean)]);
    return Array.from(categories).sort((a, b) => a.localeCompare(b)).map((category) => `
        <option value="${escapeHtml(category)}"></option>
    `).join('');
};

const stringifySpecs = (specs) => {
    if (!specs || typeof specs !== 'object') return '';
    return Object.entries(specs).map(([key, value]) => `${key}: ${value}`).join('\n');
};

const parseSpecs = (specsString) => {
    const lines = specsString
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    if (lines.length === 0) return {};

    const specs = {};
    lines.forEach((line) => {
        const parts = line.split(':');
        if (parts.length >= 2) {
            const key = parts.shift().trim();
            const value = parts.join(':').trim();
            if (key && value) {
                specs[key] = value;
            }
        }
    });

    return specs;
};

const openProductModal = async (productId = null) => {
    const product = productId ? adminState.products.find((item) => item.id === productId) : null;
    const basePrice = product ? Number(product.originalPrice || product.price || 0) : '';
    const discountPrice = product && product.originalPrice ? Number(product.discountPrice || product.price || 0) : '';

    openModal({
        title: product ? 'Edit Product' : 'Add Product',
        subtitle: product ? 'Update product details, stock, featured state, and pricing.' : 'Create a new storefront product.',
        content: `
            <form id="adminProductForm">
                <div class="admin-modal-grid">
                    <div class="admin-modal-field">
                        <label for="productName">Product Name</label>
                        <input id="productName" name="productName" type="text" value="${escapeHtml(product?.name || '')}" required>
                    </div>
                    <div class="admin-modal-field">
                        <label for="productCategory">Category</label>
                        <input id="productCategory" name="productCategory" list="adminCategoryList" value="${escapeHtml(product?.category || '')}" required>
                        <datalist id="adminCategoryList">
                            ${buildCategoryOptions()}
                        </datalist>
                    </div>
                    <div class="admin-modal-field">
                        <label for="productBasePrice">Base Price</label>
                        <input id="productBasePrice" name="productBasePrice" type="number" min="0" step="0.01" value="${basePrice}" required>
                    </div>
                    <div class="admin-modal-field">
                        <label for="productDiscountPrice">Discount Price</label>
                        <input id="productDiscountPrice" name="productDiscountPrice" type="number" min="0" step="0.01" value="${discountPrice}">
                    </div>
                    <div class="admin-modal-field">
                        <label for="productStock">Stock</label>
                        <input id="productStock" name="productStock" type="number" min="0" step="1" value="${escapeHtml(String(product?.stock ?? 0))}" required>
                    </div>
                    <div class="admin-modal-field">
                        <label for="productImageUrl">Image Path / URL</label>
                        <input id="productImageUrl" name="productImageUrl" type="text" value="${escapeHtml(product?.imageUrl || '')}" required>
                    </div>
                    <div class="admin-modal-field full-width">
                        <label for="productDescription">Description</label>
                        <textarea id="productDescription" name="productDescription" required>${escapeHtml(product?.description || '')}</textarea>
                    </div>
                    <div class="admin-modal-field full-width">
                        <label for="productSpecs">Specifications</label>
                        <textarea id="productSpecs" name="productSpecs" placeholder="Processor: Intel Core i7&#10;RAM: 16GB&#10;Storage: 512GB SSD">${escapeHtml(stringifySpecs(product?.specs))}</textarea>
                    </div>
                    <label class="admin-checkbox-row full-width">
                        <input id="productFeatured" name="productFeatured" type="checkbox" ${product?.featured ? 'checked' : ''}>
                        <span>Mark this product as featured</span>
                    </label>
                </div>
                <div class="admin-modal-actions">
                    <button type="button" class="btn-small admin-cancel-btn">Cancel</button>
                    <button type="submit" class="btn-primary">${product ? 'Save Changes' : 'Add Product'}</button>
                </div>
            </form>
        `,
        onMount: (overlay, close) => {
            const form = overlay.querySelector('#adminProductForm');
            const cancelButton = overlay.querySelector('.admin-cancel-btn');

            cancelButton.addEventListener('click', close);
            form.addEventListener('submit', async (event) => {
                event.preventDefault();

                const productData = {
                    name: form.productName.value,
                    category: form.productCategory.value,
                    basePrice: form.productBasePrice.value,
                    discountPrice: form.productDiscountPrice.value,
                    stock: form.productStock.value,
                    imageUrl: form.productImageUrl.value,
                    description: form.productDescription.value,
                    featured: form.productFeatured.checked,
                    specs: parseSpecs(form.productSpecs.value)
                };

                const validationError = validateProductData(productData);
                if (validationError) {
                    showToast(validationError, 'error');
                    return;
                }

                const result = product
                    ? await updateProduct(product.id, productData)
                    : await addProduct(productData);

                if (result.success) {
                    close();
                    await Promise.all([renderAdminProductsTable(), renderDashboardStats()]);
                }
            });
        }
    });
};

const openUserDetailsModal = async (userId) => {
    const user = adminState.users.find((item) => item.id === userId);
    if (!user) {
        showToast('User not found', 'error');
        return;
    }

    showGlobalLoader();
    const orders = await getOrdersForUser(userId);
    hideGlobalLoader();

    openModal({
        title: formatUserName(user),
        subtitle: 'User details, account status, order history, and balance.',
        content: `
            <div class="admin-modal-summary">
                <div class="admin-modal-summary-card">
                    <strong>Email:</strong> ${escapeHtml(user.email || 'N/A')}<br>
                    <strong>Phone:</strong> ${escapeHtml(user.phone || 'N/A')}<br>
                    <strong>District:</strong> ${escapeHtml(user.district || 'N/A')}<br>
                    <strong>Address:</strong> ${escapeHtml(user.address || user.addressLine || 'N/A')}
                </div>
                <div class="admin-modal-summary-card">
                    <strong>Role:</strong> ${escapeHtml(user.role || 'customer')}<br>
                    <strong>Status:</strong> ${user.isActive !== false ? 'Active' : 'Disabled'}<br>
                    <strong>Balance:</strong> M ${formatPrice(user.balance || 0)}<br>
                    <strong>Registered:</strong> ${formatDate(user.createdAt)}
                </div>
            </div>
            <h4>Order History</h4>
            <div class="admin-modal-order-list">
                ${orders.length > 0 ? orders.map((order) => `
                    <div class="admin-modal-order-item">
                        <strong>${escapeHtml(order.orderId || order.id)}</strong>
                        <p>Status: ${escapeHtml(ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus || 'Pending')}</p>
                        <p>Total: M ${formatPrice(order.total || 0)}</p>
                        <p>Date: ${formatDate(order.createdAt)}</p>
                    </div>
                `).join('') : '<div class="admin-modal-summary-card">This user has not placed any orders yet.</div>'}
            </div>
        `
    });
};

const openOrderDetailsModal = async (orderId) => {
    let order = adminState.orders.find((item) => item.id === orderId);
    if (!order) {
        const orderSnap = await getDoc(doc(db, collections.orders, orderId));
        if (!orderSnap.exists()) {
            showToast('Order not found', 'error');
            return;
        }
        order = { id: orderSnap.id, ...orderSnap.data() };
    }

    openModal({
        title: order.orderId || order.id,
        subtitle: 'Customer, payment, shipping, and line-item details.',
        content: `
            <div class="admin-modal-summary">
                <div class="admin-modal-summary-card">
                    <strong>Customer:</strong> ${escapeHtml(order.customerName || 'Unknown')}<br>
                    <strong>Email:</strong> ${escapeHtml(order.customerEmail || 'N/A')}<br>
                    <strong>Phone:</strong> ${escapeHtml(order.customerPhone || 'N/A')}<br>
                    <strong>Status:</strong> ${escapeHtml(ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus || 'Pending')}
                </div>
                <div class="admin-modal-summary-card">
                    <strong>Total:</strong> M ${formatPrice(order.total || 0)}<br>
                    <strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod || 'N/A')}<br>
                    <strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus || 'Pending')}<br>
                    <strong>Created:</strong> ${formatDate(order.createdAt)}
                </div>
                <div class="admin-modal-summary-card">
                    <strong>Shipping Address:</strong><br>
                    ${escapeHtml(order.shippingAddress?.street || 'N/A')}<br>
                    ${escapeHtml(order.shippingAddress?.city || '')} ${order.shippingAddress?.city ? ',' : ''} ${escapeHtml(order.shippingAddress?.district || '')}<br>
                    ${escapeHtml(order.shippingAddress?.postalCode || '')}
                </div>
            </div>
            <h4>Items</h4>
            <div class="admin-modal-order-list">
                ${(order.items || []).map((item) => `
                    <div class="admin-modal-order-item">
                        <strong>${escapeHtml(item.name)}</strong>
                        <p>Quantity: ${item.quantity}</p>
                        <p>Unit Price: M ${formatPrice(item.price || 0)}</p>
                        <p>Total: M ${formatPrice((item.price || 0) * (item.quantity || 0))}</p>
                    </div>
                `).join('') || '<div class="admin-modal-summary-card">No items found for this order.</div>'}
            </div>
        `
    });
};

// ============================================
// INITIALIZATION
// ============================================
const initializeAdminDashboard = () => {
    const bindOnce = (elementId, handler) => {
        const element = document.getElementById(elementId);
        if (!element || element.dataset.bound === 'true') return;
        element.dataset.bound = 'true';
        element.addEventListener('click', handler);
    };

    bindOnce('addProductBtn', () => openProductModal());
    bindOnce('refreshProductsBtn', async () => {
        await Promise.all([renderAdminProductsTable(), renderDashboardStats()]);
    });
    bindOnce('refreshNotificationsBtn', async () => {
        await renderAdminNotificationsList();
    });
    bindOnce('refreshUsersBtn', async () => {
        await renderAdminUsersTable();
    });
    bindOnce('refreshOrdersBtn', async () => {
        await Promise.all([renderAdminOrdersTable(), renderDashboardStats()]);
    });

    const notificationForm = document.getElementById('adminNotificationForm');
    if (notificationForm && notificationForm.dataset.bound !== 'true') {
        notificationForm.dataset.bound = 'true';
        notificationForm.addEventListener('submit', async (event) => {
            event.preventDefault();

            const adminUser = await getCurrentUser();
            const payload = {
                title: notificationForm.notificationTitle.value,
                type: notificationForm.notificationType.value,
                ctaLabel: notificationForm.notificationCtaLabel.value,
                ctaUrl: notificationForm.notificationCtaUrl.value,
                message: notificationForm.notificationMessage.value,
                targetRole: 'customer',
                isActive: true
            };

            showGlobalLoader();
            const result = await sendCustomerNotification(payload, adminUser);
            hideGlobalLoader();

            showToast(result.message, result.success ? 'success' : 'error');
            if (!result.success) return;

            notificationForm.reset();
            notificationForm.notificationType.value = 'sale';
            await renderAdminNotificationsList();
        });
    }
};

// ============================================
// HELPERS
// ============================================
const formatUserName = (user) => {
    const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    return fullName || user.email || 'Unnamed User';
};

const escapeHtml = (value) => {
    const str = String(value ?? '');
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const formatPrice = (price) => {
    const parsed = Number(price || 0);
    return parsed.toLocaleString('en-LS', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleDateString('en-LS', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
};

// ============================================
// EXPORTS
// ============================================
export {
    checkAdminAccess,
    getDashboardStats,
    renderDashboardStats,
    renderAdminNotificationsList,
    getAllProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    getAllUsers,
    updateUserRole,
    toggleUserStatus,
    getAllOrdersAdmin,
    updateOrderStatusAdmin,
    getAllHostingPlans,
    addHostingPlan,
    updateHostingPlan,
    deleteHostingPlan,
    renderAdminProductsTable,
    renderAdminUsersTable,
    renderAdminOrdersTable,
    renderAdminHostingTable,
    initializeAdminDashboard,
    formatPrice
};
