// ============================================
// DataMak Technologies | Authentication Module
// Handles: Register, Login, Logout, Password Reset, User Roles
// ============================================

import { 
    auth, 
    db, 
    collections, 
    doc, 
    setDoc, 
    getDoc, 
    updateDoc,
    sendPasswordResetEmail,
    getFirebaseErrorMessage,
    getCurrentTimestamp
} from './firebase-config.js';

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    sendEmailVerification,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// ============================================
// USER ROLES
// ============================================
const USER_ROLES = {
    CUSTOMER: 'customer',
    ADMIN: 'admin'
};

const ADMIN_DASHBOARD_ROUTE = 'admin-dashboard.html';
const DEFAULT_CUSTOMER_BALANCE = 20000;

// ============================================
// REGISTER NEW USER
// ============================================
const registerUser = async (userData) => {
    const {
        email,
        password,
        firstName,
        lastName,
        phone,
        address,
        district,
        postalCode
    } = userData;
    
    try {
        // Create user in Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        // Send email verification
        await sendEmailVerification(user);
        
        // Create user document in Firestore
        const userDoc = {
            userId: user.uid,
            email: email,
            firstName: firstName,
            lastName: lastName,
            phone: phone || '',
            address: address || '',
            district: district || '',
            postalCode: postalCode || '',
            postcode: postalCode || '',
            role: USER_ROLES.CUSTOMER,
            emailVerified: false,
            balance: DEFAULT_CUSTOMER_BALANCE,
            createdAt: getCurrentTimestamp(),
            updatedAt: getCurrentTimestamp(),
            isActive: true
        };
        
        await setDoc(doc(db, collections.users, user.uid), userDoc);
        
        return {
            success: true,
            message: "Registration successful! Please verify your email before logging in.",
            user: userDoc
        };
    } catch (error) {
        console.error("Registration error:", error);
        return {
            success: false,
            message: getFirebaseErrorMessage(error.code),
            error: error
        };
    }
};

// ============================================
// LOGIN USER
// ============================================
const loginUser = async (email, password) => {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        // Check if email is verified
        if (!user.emailVerified) {
            await signOut(auth);
            return {
                success: false,
                message: "Please verify your email address before logging in. Check your inbox for verification link."
            };
        }
        
        // Get user role from Firestore
        const userDoc = await getDoc(doc(db, collections.users, user.uid));
        
        if (!userDoc.exists()) {
            await signOut(auth);
            return {
                success: false,
                message: "User profile not found. Please contact support."
            };
        }
        
        const userData = userDoc.data();
        
        // Check if user is active
        if (!userData.isActive) {
            await signOut(auth);
            return {
                success: false,
                message: "Your account has been deactivated. Please contact support."
            };
        }
        
        // Update last login timestamp
        await updateDoc(doc(db, collections.users, user.uid), {
            lastLogin: getCurrentTimestamp()
        });
        
        return {
            success: true,
            message: "Login successful!",
            user: {
                uid: user.uid,
                email: user.email,
                role: userData.role,
                firstName: userData.firstName,
                lastName: userData.lastName
            }
        };
    } catch (error) {
        console.error("Login error:", error);
        return {
            success: false,
            message: getFirebaseErrorMessage(error.code),
            error: error
        };
    }
};

// ============================================
// LOGOUT USER
// ============================================
const logoutUser = async () => {
    try {
        await signOut(auth);
        return {
            success: true,
            message: "Logged out successfully"
        };
    } catch (error) {
        console.error("Logout error:", error);
        return {
            success: false,
            message: "Error logging out. Please try again."
        };
    }
};

// ============================================
// PASSWORD RESET
// ============================================
const resetPassword = async (email) => {
    try {
        await sendPasswordResetEmail(auth, email, {
            url: window.location.origin + '/login.html',
            handleCodeInApp: false
        });
        return {
            success: true,
            message: "Password reset email sent! Check your inbox."
        };
    } catch (error) {
        console.error("Password reset error:", error);
        return {
            success: false,
            message: getFirebaseErrorMessage(error.code),
            error: error
        };
    }
};

// ============================================
// GET CURRENT USER (with role)
// ============================================
let currentUserData = null;

const getCurrentUser = () => {
    return new Promise((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            unsubscribe();
            if (user) {
                try {
                    const userDoc = await getDoc(doc(db, collections.users, user.uid));
                    if (userDoc.exists()) {
                        currentUserData = {
                            uid: user.uid,
                            email: user.email,
                            emailVerified: user.emailVerified,
                            ...userDoc.data()
                        };
                        resolve(currentUserData);
                    } else {
                        resolve(null);
                    }
                } catch (error) {
                    console.error("Error fetching user data:", error);
                    resolve(null);
                }
            } else {
                currentUserData = null;
                resolve(null);
            }
        });
    });
};

// ============================================
// CHECK IF USER IS ADMIN
// ============================================
const isAdmin = async () => {
    const user = await getCurrentUser();
    return user && user.role === USER_ROLES.ADMIN;
};

// ============================================
// CHECK IF USER IS AUTHENTICATED
// ============================================
const isAuthenticated = () => {
    return new Promise((resolve) => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            unsubscribe();
            resolve(!!user);
        });
    });
};

// ============================================
// UPDATE USER PROFILE
// ============================================
const updateUserProfile = async (userId, profileData) => {
    try {
        const userRef = doc(db, collections.users, userId);
        await updateDoc(userRef, {
            ...profileData,
            updatedAt: getCurrentTimestamp()
        });
        
        // Update current user data if it's the same user
        if (currentUserData && currentUserData.uid === userId) {
            currentUserData = { ...currentUserData, ...profileData };
        }
        
        return {
            success: true,
            message: "Profile updated successfully!"
        };
    } catch (error) {
        console.error("Profile update error:", error);
        return {
            success: false,
            message: "Error updating profile. Please try again."
        };
    }
};

// ============================================
// PROMOTE CURRENT USER TO ADMIN (bootstrap setup)
// ============================================
const promoteCurrentUserToAdmin = async () => {
    try {
        const user = auth.currentUser;

        if (!user) {
            return {
                success: false,
                message: "You must be logged in first."
            };
        }

        const userRef = doc(db, collections.users, user.uid);
        const userSnapshot = await getDoc(userRef);

        if (!userSnapshot.exists()) {
            return {
                success: false,
                message: "User profile not found."
            };
        }

        await updateDoc(userRef, {
            role: USER_ROLES.ADMIN,
            isActive: true,
            updatedAt: getCurrentTimestamp()
        });

        return {
            success: true,
            message: "This account is now an admin."
        };
    } catch (error) {
        console.error("Admin promotion error:", error);
        return {
            success: false,
            message: "Could not promote this account to admin."
        };
    }
};

// ============================================
// RESEND VERIFICATION EMAIL
// ============================================
const resendVerificationEmail = async () => {
    try {
        const user = auth.currentUser;
        if (user && !user.emailVerified) {
            await sendEmailVerification(user);
            return {
                success: true,
                message: "Verification email resent! Check your inbox."
            };
        }
        return {
            success: false,
            message: "No pending verification or email already verified."
        };
    } catch (error) {
        console.error("Resend verification error:", error);
        return {
            success: false,
            message: "Error sending verification email."
        };
    }
};

// ============================================
// AUTH STATE LISTENER (for UI updates)
// ============================================
const onAuthStateChange = (callback) => {
    return onAuthStateChanged(auth, async (user) => {
        if (user) {
            const userDoc = await getDoc(doc(db, collections.users, user.uid));
            if (userDoc.exists()) {
                callback({
                    isAuthenticated: true,
                    user: {
                        uid: user.uid,
                        email: user.email,
                        emailVerified: user.emailVerified,
                        ...userDoc.data()
                    }
                });
            } else {
                callback({ isAuthenticated: false, user: null });
            }
        } else {
            callback({ isAuthenticated: false, user: null });
        }
    });
};

const getPostLoginRedirect = (user, requestedRedirect = null) => {
    if (requestedRedirect) {
        return requestedRedirect;
    }

    if (user?.role === USER_ROLES.ADMIN) {
        return ADMIN_DASHBOARD_ROUTE;
    }

    return 'index.html';
};

// ============================================
// PROTECTED ROUTE HELPER
// ============================================
const requireAuth = async (redirectUrl = '/login.html') => {
    const authenticated = await isAuthenticated();
    if (!authenticated) {
        window.location.href = redirectUrl;
        return false;
    }
    return true;
};

const requireAdmin = async (redirectUrl = '/index.html') => {
    const admin = await isAdmin();
    if (!admin) {
        window.location.href = redirectUrl;
        return false;
    }
    return true;
};

// ============================================
// EXPORT ALL FUNCTIONS
// ============================================
export {
    USER_ROLES,
    ADMIN_DASHBOARD_ROUTE,
    registerUser,
    loginUser,
    logoutUser,
    resetPassword,
    getCurrentUser,
    isAdmin,
    isAuthenticated,
    updateUserProfile,
    promoteCurrentUserToAdmin,
    resendVerificationEmail,
    onAuthStateChange,
    getPostLoginRedirect,
    requireAuth,
    requireAdmin,
    currentUserData
};
