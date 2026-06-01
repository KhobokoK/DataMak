// ============================================
// DataMak Technologies | Firebase Configuration
// Firebase Services: Auth, Firestore, Storage
// ============================================

// Import Firebase modules (v9+ modular SDK)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getAuth, 
    setPersistence, 
    browserLocalPersistence,
    sendPasswordResetEmail,
    verifyPasswordResetCode,
    confirmPasswordReset
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
    getFirestore, 
    collection, 
    doc, 
    getDoc, 
    getDocs, 
    setDoc, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    query, 
    where, 
    orderBy, 
    limit,
    Timestamp,
    serverTimestamp,
    enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { 
    getStorage, 
    ref, 
    uploadBytes, 
    getDownloadURL, 
    deleteObject,
    listAll
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

// ============================================
// FIREBASE CONFIGURATION
// Connected to: datamak-ecommerce
// ============================================
const firebaseConfig = {
    apiKey: "AIzaSyAFDDpWmZYeYl9hSfBTY1KpsBHrcHOWpQ0",
    authDomain: "datamak-ecommerce.firebaseapp.com",
    projectId: "datamak-ecommerce",
    storageBucket: "datamak-ecommerce.firebasestorage.app",
    messagingSenderId: "839988340008",
    appId: "1:839988340008:web:62a77b2b6097bff5149c1d",
    measurementId: "G-5GKQHJBBEQ"
};

// ============================================
// INITIALIZE FIREBASE
// ============================================
let app;
let auth;
let db;
let storage;

try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    
    // Set persistence to LOCAL (keeps user logged in)
    setPersistence(auth, browserLocalPersistence)
        .then(() => {
            console.log("Firebase persistence set to LOCAL");
        })
        .catch((error) => {
            console.error("Persistence error:", error);
        });
    
    // Enable offline persistence for Firestore (optional but recommended)
    enableIndexedDbPersistence(db)
        .then(() => {
            console.log("Firestore offline persistence enabled");
        })
        .catch((err) => {
            if (err.code === 'failed-precondition') {
                console.warn("Multiple tabs open, persistence can only be enabled in one tab at a time.");
            } else if (err.code === 'unimplemented') {
                console.warn("Browser doesn't support persistence");
            }
        });
    
    console.log("Firebase initialized successfully");
} catch (error) {
    console.error("Firebase initialization error:", error);
}

// ============================================
// COLLECTION REFERENCES (for easy access)
// ============================================
const collections = {
    users: "users",
    products: "products",
    orders: "orders",
    carts: "carts",
    notifications: "notifications",
    hostingPlans: "hostingPlans",
    testimonials: "testimonials",
    subscribers: "subscribers",
    categories: "categories"
};

// Helper function to get collection reference
const getCollection = (collectionName) => collection(db, collectionName);

// Helper function to get document reference
const getDocument = (collectionName, docId) => doc(db, collectionName, docId);

// ============================================
// ERROR MESSAGES MAPPING (User-friendly)
// ============================================
const authErrorMessages = {
    "auth/email-already-in-use": "This email is already registered. Please login or use a different email.",
    "auth/invalid-email": "Invalid email address format.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/user-not-found": "No account found with this email. Please register first.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/too-many-requests": "Too many failed attempts. Please try again later.",
    "auth/network-request-failed": "Network error. Please check your internet connection.",
    "auth/popup-closed-by-user": "Sign-in popup was closed. Please try again.",
    "auth/operation-not-allowed": "This sign-in method is not enabled. Contact support.",
    "auth/user-disabled": "This account has been disabled. Contact support.",
    "auth/requires-recent-login": "Please login again to perform this action.",
    "auth/invalid-verification-code": "Invalid verification code.",
    "auth/invalid-verification-id": "Invalid verification ID."
};

// Helper function to get user-friendly error message
const getFirebaseErrorMessage = (errorCode) => {
    return authErrorMessages[errorCode] || "An unexpected error occurred. Please try again.";
};

// ============================================
// FIREBASE STORAGE HELPERS
// ============================================
// Upload product image
const uploadProductImage = async (productId, file) => {
    try {
        const storageRef = ref(storage, `products/${productId}/${Date.now()}_${file.name}`);
        const snapshot = await uploadBytes(storageRef, file);
        const downloadURL = await getDownloadURL(snapshot.ref);
        return downloadURL;
    } catch (error) {
        console.error("Image upload error:", error);
        throw error;
    }
};

// Delete product image
const deleteProductImage = async (imageUrl) => {
    try {
        const imageRef = ref(storage, imageUrl);
        await deleteObject(imageRef);
        return true;
    } catch (error) {
        console.error("Image deletion error:", error);
        return false;
    }
};

// ============================================
// TIMESTAMP HELPERS
// ============================================
const getCurrentTimestamp = () => serverTimestamp();
const getCurrentDate = () => new Date().toISOString();

// Format date for display
const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString("en-LS", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

// ============================================
// EXPORT ALL SERVICES
// ============================================
export {
    // Firebase instances
    app,
    auth,
    db,
    storage,
    
    // Auth functions
    sendPasswordResetEmail,
    verifyPasswordResetCode,
    confirmPasswordReset,
    
    // Firestore functions
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    limit,
    Timestamp,
    serverTimestamp,
    
    // Collections
    collections,
    getCollection,
    getDocument,
    
    // Storage functions
    uploadProductImage,
    deleteProductImage,
    
    // Helpers
    getFirebaseErrorMessage,
    getCurrentTimestamp,
    getCurrentDate,
    formatDate
};
