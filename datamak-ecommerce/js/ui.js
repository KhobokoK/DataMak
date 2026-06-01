// ============================================
// DataMak Technologies | UI Utilities Module
// Handles: Mobile Menu, Back to Top, Cart Badge, Navbar Auth, Toasts, Loaders
// ============================================

import { auth, db, collections, collection, doc, getDoc, getDocs, query, where } from './firebase-config.js';
import { onAuthStateChange, logoutUser } from './auth.js';
import { getUnreadNotificationsForUser, markNotificationsSeen } from './notifications.js';

// ============================================
// MOBILE MENU TOGGLE
// ============================================
const initMobileMenu = () => {
    const mobileToggle = document.getElementById('mobileToggle');
    const navMenu = document.getElementById('navMenu');
    
    if (mobileToggle && navMenu) {
        mobileToggle.addEventListener('click', () => {
            navMenu.classList.toggle('active');
            const icon = mobileToggle.querySelector('i');
            if (icon) {
                if (navMenu.classList.contains('active')) {
                    icon.classList.remove('fa-bars');
                    icon.classList.add('fa-times');
                } else {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }
            }
        });
        
        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (navMenu.classList.contains('active') && 
                !navMenu.contains(e.target) && 
                !mobileToggle.contains(e.target)) {
                navMenu.classList.remove('active');
                const icon = mobileToggle.querySelector('i');
                if (icon) {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }
            }
        });
    }
};

// ============================================
// BACK TO TOP BUTTON
// ============================================
const initBackToTop = () => {
    const backToTopBtn = document.getElementById('backToTop');
    
    if (backToTopBtn) {
        window.addEventListener('scroll', () => {
            if (window.scrollY > 300) {
                backToTopBtn.style.display = 'flex';
                backToTopBtn.style.opacity = '1';
            } else {
                backToTopBtn.style.opacity = '0';
                setTimeout(() => {
                    if (window.scrollY <= 300) {
                        backToTopBtn.style.display = 'none';
                    }
                }, 300);
            }
        });
        
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }
};

// ============================================
// CART BADGE UPDATE (Real-time from Firestore)
// ============================================
let cartBadgeInterval = null;
let customerNotificationInterval = null;
const notificationUiState = {
    user: null,
    latestUnreadId: null
};

const getSessionCartItemCount = () => {
    try {
        const localCart = sessionStorage.getItem('cart');
        if (!localCart) return 0;

        const parsedCart = JSON.parse(localCart);
        if (!parsedCart?.items || !Array.isArray(parsedCart.items)) return 0;

        return parsedCart.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
    } catch (error) {
        console.warn('Could not read session cart count:', error);
        return 0;
    }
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

const getSafeNotificationUrl = (url) => {
    const trimmed = String(url || '').trim();
    if (!trimmed) return 'products.html';
    if (/^(https?:\/\/|[A-Za-z0-9._-]+\.html([?#].*)?$|[#/])/.test(trimmed)) {
        return trimmed;
    }
    return 'products.html';
};

const updateCartBadge = async () => {
    const cartBadge = document.getElementById('cartCountBadge');
    if (!cartBadge) return;
    
    const user = auth.currentUser;
    if (!user) {
        cartBadge.textContent = String(getSessionCartItemCount());
        return;
    }
    
    try {
        let totalItems = 0;
        const cartSnap = await getDoc(doc(db, collections.carts, user.uid));

        if (cartSnap.exists()) {
            const cartData = cartSnap.data();
            if (cartData.items && Array.isArray(cartData.items)) {
                totalItems = cartData.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
            }
        }
        
        cartBadge.textContent = totalItems;
        
        // Add bounce animation when updated
        if (totalItems > 0) {
            cartBadge.style.animation = 'none';
            cartBadge.offsetHeight; // Trigger reflow
            cartBadge.style.animation = 'bounce 0.3s ease';
            setTimeout(() => {
                cartBadge.style.animation = '';
            }, 300);
        }
    } catch (error) {
        console.error("Error updating cart badge:", error);
    }
};

// Add bounce animation to CSS
const addCartBadgeAnimation = () => {
    if (!document.querySelector('#cartBadgeStyle')) {
        const style = document.createElement('style');
        style.id = 'cartBadgeStyle';
        style.textContent = `
            @keyframes bounce {
                0%, 100% { transform: scale(1); }
                50% { transform: scale(1.3); }
            }
        `;
        document.head.appendChild(style);
    }
};

// Initialize cart badge with interval
const initCartBadge = () => {
    addCartBadgeAnimation();
    updateCartBadge();
    
    // Update cart badge every 5 seconds (or when auth state changes)
    if (cartBadgeInterval) clearInterval(cartBadgeInterval);
    cartBadgeInterval = setInterval(updateCartBadge, 5000);
    
    // Also update when page becomes visible
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            updateCartBadge();
        }
    });
};

// ============================================
// NAVBAR AUTH STATE (Show user name or login buttons)
// ============================================
const getLogoutRedirect = () => {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';

    if (currentPage === 'admin-dashboard.html') {
        return 'login.html?redirect=admin-dashboard.html';
    }

    if (currentPage === 'profile.html' || currentPage === 'orders.html' || currentPage === 'checkout.html') {
        return `login.html?redirect=${currentPage}`;
    }

    return 'index.html';
};

const initLogoutButton = () => {
    const logoutBtn = document.getElementById('logoutBtnNav');
    if (!logoutBtn || logoutBtn.dataset.bound === 'true') return;

    logoutBtn.dataset.bound = 'true';
    logoutBtn.addEventListener('click', async (event) => {
        event.preventDefault();

        const result = await logoutUser();
        if (!result.success) {
            showToast(result.message, 'error');
            return;
        }

        window.location.href = getLogoutRedirect();
    });
};

const formatNotificationDate = (timestamp) => {
    if (!timestamp) return 'Just now';
    const date = typeof timestamp.toDate === 'function' ? timestamp.toDate() : new Date(timestamp);
    if (Number.isNaN(date.getTime())) return 'Just now';

    return date.toLocaleDateString('en-LS', {
        month: 'short',
        day: 'numeric'
    });
};

const ensureNotificationBell = () => {
    const userDropdown = document.getElementById('userDropdown');
    if (!userDropdown || document.getElementById('navNotifications')) {
        return document.getElementById('navNotifications');
    }

    const notificationItem = document.createElement('li');
    notificationItem.className = 'nav-notifications';
    notificationItem.id = 'navNotifications';
    notificationItem.style.display = 'none';
    notificationItem.innerHTML = `
        <button type="button" class="notification-bell" id="notificationBellBtn" aria-label="Open notifications">
            <i class="fas fa-bell"></i>
            <span class="notification-badge" id="notificationBellBadge" style="display: none;">0</span>
        </button>
        <div class="notification-panel" id="notificationPanel">
            <div class="notification-panel-header">
                <strong>Notifications</strong>
                <span>Latest store updates</span>
            </div>
            <div class="notification-list" id="notificationList">
                <p class="notification-empty-state">No notifications yet.</p>
            </div>
        </div>
    `;

    userDropdown.parentNode.insertBefore(notificationItem, userDropdown);
    return notificationItem;
};

const hideNotificationBell = () => {
    const notificationItem = document.getElementById('navNotifications');
    if (!notificationItem) return;

    notificationItem.style.display = 'none';
    notificationItem.classList.remove('open');

    const badge = document.getElementById('notificationBellBadge');
    if (badge) {
        badge.textContent = '0';
        badge.style.display = 'none';
    }
};

const renderCustomerNotifications = (allNotifications = [], unreadNotifications = []) => {
    const notificationItem = ensureNotificationBell();
    const notificationList = document.getElementById('notificationList');
    const badge = document.getElementById('notificationBellBadge');

    if (!notificationItem || !notificationList || !badge) return;

    notificationItem.style.display = 'block';

    const unreadCount = unreadNotifications.length;
    badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
    badge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';

    if (allNotifications.length === 0) {
        notificationList.innerHTML = '<p class="notification-empty-state">No notifications yet.</p>';
        return;
    }

    const unreadIds = new Set(unreadNotifications.map((notification) => notification.id));
    notificationList.innerHTML = allNotifications.slice(0, 6).map((notification) => `
        <article class="notification-item ${unreadIds.has(notification.id) ? 'unread' : ''}">
            <div class="notification-item-top">
                <strong>${escapeHtml(notification.title)}</strong>
                <span>${formatNotificationDate(notification.createdAt)}</span>
            </div>
            <p>${escapeHtml(notification.message)}</p>
            <a class="notification-link" href="${getSafeNotificationUrl(notification.ctaUrl)}">
                ${escapeHtml(notification.ctaLabel || 'Shop now')}
                <i class="fas fa-arrow-right"></i>
            </a>
        </article>
    `).join('');
};

const loadCustomerNotifications = async (user, options = {}) => {
    if (!user || user.role === 'admin') {
        hideNotificationBell();
        return;
    }

    const { all, unread } = await getUnreadNotificationsForUser(user);
    renderCustomerNotifications(all, unread);

    if (!options.silent && unread.length > 0) {
        const latestUnread = unread[0];
        if (latestUnread?.id && notificationUiState.latestUnreadId !== latestUnread.id) {
            notificationUiState.latestUnreadId = latestUnread.id;
            showToast(latestUnread.title, 'success');
        }
    }
};

const initCustomerNotifications = () => {
    const notificationItem = ensureNotificationBell();
    if (!notificationItem) return;

    const bellButton = document.getElementById('notificationBellBtn');
    const panel = document.getElementById('notificationPanel');

    if (bellButton && bellButton.dataset.bound !== 'true') {
        bellButton.dataset.bound = 'true';
        bellButton.addEventListener('click', async (event) => {
            event.preventDefault();
            event.stopPropagation();

            notificationItem.classList.toggle('open');
            if (!notificationItem.classList.contains('open')) return;

            if (notificationUiState.user?.uid) {
                const result = await markNotificationsSeen(notificationUiState.user.uid);
                if (result.success) {
                    notificationUiState.user = {
                        ...notificationUiState.user,
                        lastNotificationSeenAt: new Date().toISOString()
                    };
                    await loadCustomerNotifications(notificationUiState.user, { silent: true });
                }
            }
        });
    }

    if (panel && panel.dataset.bound !== 'true') {
        panel.dataset.bound = 'true';
        panel.addEventListener('click', (event) => {
            event.stopPropagation();
        });
    }

    if (!document.body.dataset.notificationCloseBound) {
        document.body.dataset.notificationCloseBound = 'true';
        document.addEventListener('click', () => {
            const notificationShell = document.getElementById('navNotifications');
            if (notificationShell) {
                notificationShell.classList.remove('open');
            }
        });
    }
};

const initNavbarAuth = () => {
    const authLinks = document.getElementById('authLinks');
    const userDropdown = document.getElementById('userDropdown');
    const userNameDisplay = document.getElementById('userNameDisplay');
    const dropdownContent = userDropdown ? userDropdown.querySelector('.dropdown-content') : null;
    
    if (!authLinks || !userDropdown) return;

    initLogoutButton();
    initCustomerNotifications();
    
    onAuthStateChange(async (state) => {
        notificationUiState.user = state.user || null;

        if (state.isAuthenticated && state.user) {
            // User is logged in
            authLinks.style.display = 'none';
            userDropdown.style.display = 'block';
            
            if (userNameDisplay) {
                const displayName = state.user.firstName || state.user.email.split('@')[0];
                userNameDisplay.textContent = displayName;
            }

            if (dropdownContent) {
                const existingAdminLink = dropdownContent.querySelector('[data-admin-link]');
                if (state.user.role === 'admin' && !existingAdminLink) {
                    const adminLink = document.createElement('a');
                    adminLink.href = 'admin-dashboard.html';
                    adminLink.dataset.adminLink = 'true';
                    adminLink.innerHTML = '<i class="fas fa-user-shield"></i> Admin Dashboard';
                    dropdownContent.insertBefore(adminLink, dropdownContent.firstChild);
                } else if (state.user.role !== 'admin' && existingAdminLink) {
                    existingAdminLink.remove();
                }
            }
            
            // Update cart badge
            updateCartBadge();

            if (state.user.role === 'admin') {
                hideNotificationBell();
                if (customerNotificationInterval) {
                    clearInterval(customerNotificationInterval);
                    customerNotificationInterval = null;
                }
            } else {
                await loadCustomerNotifications(state.user);
                if (customerNotificationInterval) {
                    clearInterval(customerNotificationInterval);
                }
                customerNotificationInterval = setInterval(() => {
                    if (notificationUiState.user) {
                        loadCustomerNotifications(notificationUiState.user, { silent: true });
                    }
                }, 30000);
            }
        } else {
            // User is logged out
            authLinks.style.display = 'flex';
            userDropdown.style.display = 'none';
            hideNotificationBell();

            if (dropdownContent) {
                const existingAdminLink = dropdownContent.querySelector('[data-admin-link]');
                if (existingAdminLink) {
                    existingAdminLink.remove();
                }
            }

            if (customerNotificationInterval) {
                clearInterval(customerNotificationInterval);
                customerNotificationInterval = null;
            }
            
            // Reset cart badge
            const cartBadge = document.getElementById('cartCountBadge');
            if (cartBadge) cartBadge.textContent = String(getSessionCartItemCount());
        }
    });
};

// ============================================
// TOAST NOTIFICATION SYSTEM
// ============================================
const showToast = (message, type = 'success') => {
    // Remove existing toast
    const existingToast = document.querySelector('.toast-notification');
    if (existingToast) {
        existingToast.remove();
    }
    
    // Create toast element
    const toast = document.createElement('div');
    toast.className = `toast-notification ${type}`;
    
    const icon = type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle';
    
    toast.innerHTML = `
        <i class="fas ${icon}"></i>
        <span>${message}</span>
        <button class="toast-close"><i class="fas fa-times"></i></button>
    `;
    
    document.body.appendChild(toast);
    
    // Add close button functionality
    const closeBtn = toast.querySelector('.toast-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            toast.remove();
        });
    }
    
    // Auto-remove after 4 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => {
                if (toast.parentNode) toast.remove();
            }, 300);
        }
    }, 4000);
};

// Add slideOut animation
const addToastAnimations = () => {
    if (!document.querySelector('#toastAnimationStyle')) {
        const style = document.createElement('style');
        style.id = 'toastAnimationStyle';
        style.textContent = `
            @keyframes slideOutRight {
                from {
                    opacity: 1;
                    transform: translateX(0);
                }
                to {
                    opacity: 0;
                    transform: translateX(100px);
                }
            }
            .toast-notification {
                position: fixed;
                top: 88px;
                right: 20px;
                z-index: 2000;
                display: inline-flex;
                align-items: center;
                gap: 12px;
                max-width: min(420px, calc(100vw - 32px));
                padding: 14px 18px;
                border-radius: 14px;
                border: 1px solid rgba(2, 8, 23, 0.08);
                background: #ffffff;
                color: #020817;
                box-shadow: 0 18px 38px rgba(2, 8, 23, 0.18);
                font-weight: 600;
                line-height: 1.4;
            }
            .toast-notification.success {
                border-left: 4px solid #16a34a;
            }
            .toast-notification.error {
                border-left: 4px solid #dc2626;
            }
            .toast-notification.info {
                border-left: 4px solid #0A4DFF;
            }
            .toast-notification > i {
                color: inherit;
                font-size: 1rem;
                flex-shrink: 0;
            }
            .toast-notification span {
                color: inherit;
            }
            .toast-close {
                background: none;
                border: none;
                cursor: pointer;
                margin-left: 12px;
                color: inherit;
                opacity: 0.7;
            }
            .toast-close:hover {
                opacity: 1;
            }
        `;
        document.head.appendChild(style);
    }
};

// ============================================
// LOADING SPINNER UTILITIES
// ============================================
const showLoader = (elementId, message = 'Loading...') => {
    const element = document.getElementById(elementId);
    if (element) {
        element.innerHTML = `
            <div class="loader-wrapper">
                <i class="fas fa-spinner fa-pulse"></i>
                <p>${message}</p>
            </div>
        `;
    }
};

const hideLoader = (elementId, content) => {
    const element = document.getElementById(elementId);
    if (element && content) {
        element.innerHTML = content;
    }
};

// Global loading overlay
const showGlobalLoader = () => {
    let overlay = document.getElementById('globalLoader');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'globalLoader';
        overlay.className = 'global-loader-overlay';
        overlay.innerHTML = `
            <div class="global-loader-content">
                <i class="fas fa-spinner fa-pulse"></i>
                <p>Loading...</p>
            </div>
        `;
        document.body.appendChild(overlay);
        
        // Add styles if not present
        if (!document.querySelector('#globalLoaderStyle')) {
            const style = document.createElement('style');
            style.id = 'globalLoaderStyle';
            style.textContent = `
                .global-loader-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: rgba(0, 0, 0, 0.5);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 9999;
                }
                .global-loader-content {
                    background: white;
                    padding: 30px;
                    border-radius: 16px;
                    text-align: center;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.2);
                }
                .global-loader-content i {
                    font-size: 2rem;
                    color: var(--secondary);
                    margin-bottom: 12px;
                }
            `;
            document.head.appendChild(style);
        }
    }
    overlay.style.display = 'flex';
};

const hideGlobalLoader = () => {
    const overlay = document.getElementById('globalLoader');
    if (overlay) {
        overlay.style.display = 'none';
    }
};

// ============================================
// FORM VALIDATION HELPERS
// ============================================
const validateEmail = (email) => {
    const re = /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
    return re.test(String(email).toLowerCase());
};

const validatePhone = (phone) => {
    const re = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
    return re.test(phone);
};

const validatePassword = (password) => {
    return password.length >= 6;
};

const getPasswordStrength = (password) => {
    let strength = 0;
    if (password.length >= 6) strength++;
    if (password.length >= 10) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;
    
    if (strength <= 2) return 'weak';
    if (strength <= 4) return 'medium';
    return 'strong';
};

// ============================================
// SCROLL ANIMATIONS (Fade In)
// ============================================
const initScrollAnimations = () => {
    const elements = document.querySelectorAll('[data-aos]');
    
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });
    
    elements.forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        el.style.transition = 'all 0.6s ease';
        observer.observe(el);
    });
};

// ============================================
// INITIALIZE ALL UI COMPONENTS
// ============================================
const initUI = () => {
    initMobileMenu();
    initBackToTop();
    initCartBadge();
    initNavbarAuth();
    initScrollAnimations();
    addToastAnimations();
    
    console.log("UI Components initialized");
};

// ============================================
// EXPORT FUNCTIONS
// ============================================
export {
    initUI,
    updateCartBadge,
    showToast,
    showLoader,
    hideLoader,
    showGlobalLoader,
    hideGlobalLoader,
    validateEmail,
    validatePhone,
    validatePassword,
    getPasswordStrength
};
