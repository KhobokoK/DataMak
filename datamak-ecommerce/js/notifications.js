// ============================================
// DataMak Technologies | Notifications Module
// Handles: admin broadcasts, customer in-app notifications, seen state
// ============================================

import {
    db,
    collections,
    collection,
    addDoc,
    getDocs,
    doc,
    updateDoc,
    getCurrentTimestamp
} from './firebase-config.js';

const NOTIFICATION_TYPES = {
    SALE: 'sale',
    GENERAL: 'general'
};

const DEFAULT_NOTIFICATION_CTA = {
    label: 'Shop now',
    url: 'products.html'
};

const toDate = (value) => {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const sortByNewest = (items) => {
    return [...items].sort((a, b) => {
        const dateA = toDate(a.createdAt) || new Date(0);
        const dateB = toDate(b.createdAt) || new Date(0);
        return dateB - dateA;
    });
};

const normalizeNotification = (notification) => ({
    id: notification.id,
    title: notification.title || 'Store update',
    message: notification.message || '',
    type: notification.type || NOTIFICATION_TYPES.GENERAL,
    ctaLabel: notification.ctaLabel || DEFAULT_NOTIFICATION_CTA.label,
    ctaUrl: notification.ctaUrl || DEFAULT_NOTIFICATION_CTA.url,
    targetRole: notification.targetRole || 'customer',
    isActive: notification.isActive !== false,
    createdAt: notification.createdAt || null,
    createdBy: notification.createdBy || null
});

const getAllNotifications = async () => {
    try {
        const snapshot = await getDocs(collection(db, collections.notifications));
        const notifications = [];

        snapshot.forEach((docSnap) => {
            notifications.push(normalizeNotification({
                id: docSnap.id,
                ...docSnap.data()
            }));
        });

        return sortByNewest(notifications);
    } catch (error) {
        if (error?.code === 'permission-denied') {
            console.warn('Notifications are blocked by the current Firestore rules. Publish the latest firestore-rules.txt in Firebase Console.');
            return [];
        }

        console.error('Error loading notifications:', error);
        return [];
    }
};

const getActiveNotificationsForRole = async (role = 'customer') => {
    const notifications = await getAllNotifications();
    return notifications.filter((notification) => {
        if (!notification.isActive) return false;
        return notification.targetRole === role || notification.targetRole === 'all';
    });
};

const getUnreadNotificationsForUser = async (user) => {
    if (!user?.uid || !user?.role || user.role === 'admin') {
        return { all: [], unread: [] };
    }

    const notifications = await getActiveNotificationsForRole(user.role);
    const lastSeenAt = toDate(user.lastNotificationSeenAt);

    if (!lastSeenAt) {
        return {
            all: notifications,
            unread: notifications
        };
    }

    const unread = notifications.filter((notification) => {
        const createdAt = toDate(notification.createdAt);
        return createdAt ? createdAt > lastSeenAt : true;
    });

    return {
        all: notifications,
        unread
    };
};

const sendCustomerNotification = async (payload, adminUser = null) => {
    const title = payload.title?.trim();
    const message = payload.message?.trim();

    if (!title || !message) {
        return {
            success: false,
            message: 'Notification title and message are required.'
        };
    }

    try {
        await addDoc(collection(db, collections.notifications), {
            title,
            message,
            type: payload.type || NOTIFICATION_TYPES.SALE,
            ctaLabel: payload.ctaLabel?.trim() || DEFAULT_NOTIFICATION_CTA.label,
            ctaUrl: payload.ctaUrl?.trim() || DEFAULT_NOTIFICATION_CTA.url,
            targetRole: payload.targetRole || 'customer',
            isActive: payload.isActive !== false,
            createdAt: getCurrentTimestamp(),
            createdBy: adminUser?.uid || null
        });

        return {
            success: true,
            message: 'Notification sent to registered customers.'
        };
    } catch (error) {
        console.error('Error sending notification:', error);
        return {
            success: false,
            message: 'Could not send the notification right now.'
        };
    }
};

const setNotificationActiveState = async (notificationId, isActive) => {
    try {
        await updateDoc(doc(db, collections.notifications, notificationId), {
            isActive,
            updatedAt: getCurrentTimestamp()
        });

        return {
            success: true,
            message: `Notification ${isActive ? 'enabled' : 'disabled'}.`
        };
    } catch (error) {
        console.error('Error updating notification state:', error);
        return {
            success: false,
            message: 'Could not update the notification state.'
        };
    }
};

const markNotificationsSeen = async (userId) => {
    if (!userId) {
        return {
            success: false,
            message: 'User not found.'
        };
    }

    try {
        await updateDoc(doc(db, collections.users, userId), {
            lastNotificationSeenAt: getCurrentTimestamp(),
            updatedAt: getCurrentTimestamp()
        });

        return {
            success: true
        };
    } catch (error) {
        console.error('Error marking notifications as seen:', error);
        return {
            success: false,
            message: 'Could not mark notifications as seen.'
        };
    }
};

export {
    NOTIFICATION_TYPES,
    getAllNotifications,
    getActiveNotificationsForRole,
    getUnreadNotificationsForUser,
    sendCustomerNotification,
    setNotificationActiveState,
    markNotificationsSeen
};
