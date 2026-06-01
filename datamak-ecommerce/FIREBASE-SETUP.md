# 🔥 Firebase Connection Setup Guide - DataMak Technologies

## ✅ What's Been Done
- ✅ Firebase credentials have been updated in `js/firebase-config.js`
- ✅ Sample data script created (`js/seed-data.js`)
- ✅ Security rules prepared (`firestore-rules.txt`)

---

## 📋 Step-by-Step Setup Instructions

### **Step 1: Set Up Firestore Database**
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select project **datamak-14302**
3. In left sidebar, click **Firestore Database**
4. Click **Create Database**
5. Choose **Start in production mode**
6. Select region closest to Lesotho (e.g., **europe-west1** or **us-central1**)
7. Click **Create**
8. Wait for database to initialize (2-3 minutes)

### **Step 2: Apply Security Rules**
1. In Firestore Console, click **Rules** tab
2. Delete the default rule and replace with content from `firestore-rules.txt`
3. Click **Publish**

### **Step 3: Enable Authentication Methods**
1. Go to **Authentication** in Firebase Console
2. Click **Get Started** (if not already enabled)
3. Click **Email/Password** provider
4. Enable it
5. Click **Enabled** toggle and **Save**

### **Step 4: Set Up Firebase Storage**
1. Go to **Storage** in Firebase Console
2. Click **Get Started**
3. Choose **Start in production mode**
4. Select same region as Firestore
5. Click **Done**

### **Step 5: Seed Your Database with Sample Data**

**Option A: Using Browser Console (Easiest)**
1. Open your website in browser (`index.html`)
2. Press `F12` to open Developer Console
3. Go to **Console** tab
4. Paste this code:

```javascript
import { seedDatabase } from './js/seed-data.js';
await seedDatabase();
```

5. Press Enter and wait for confirmation message
6. Check Firestore Console → you should see collections with data

**Option B: Manual Data Entry**
If Option A doesn't work, you can add data manually:
1. Go to Firebase Console → Firestore
2. Click **+ Create collection**
3. Create collection: `products`
4. Add documents manually with product data

---

## 🔐 Firebase Authentication Setup

Your app supports:
- **Email/Password Registration** ✅
- **Email/Password Login** ✅
- **Password Reset via Email** ✅

These are already enabled. Test them with:
1. Go to `register.html` and create an account
2. Go to `login.html` and sign in
3. Check Firebase Console → Authentication to see your user

---

## 📧 Enable Email Verification (Optional)

1. Firebase Console → **Authentication** → **Templates**
2. Set up **Email Verification** template
3. Set up **Password Reset** template
4. Both are used by your app automatically

---

## 🌐 CORS Setup for Storage (If Using Images)

1. Firebase Console → **Storage**
2. If you upload product images, ensure your domain is whitelisted
3. For local testing: already works
4. For production: add your domain to CORS configuration

---

## ✅ Verify Connection Works

1. Open `index.html` in browser
2. Open **DevTools** (F12) → **Console**
3. You should see:
   - ✅ "Firebase initialized successfully"
   - ✅ "Firebase persistence set to LOCAL"
   - ✅ "Firestore offline persistence enabled"

4. Navigate to **Shop** (products.html)
5. Products should load from Firestore
6. Try adding items to cart
7. Try registering/logging in

---

## 📁 Collection Structure

Your Firestore database should have these collections:

```
datamak-14302/
├── products/
│   ├── {docId}: { name, category, price, specs, imageUrl, ... }
│   ├── {docId}: { ... }
│   └── ...
├── hostingPlans/
│   ├── {docId}: { name, type, price, features, ... }
│   └── ...
├── testimonials/
│   ├── {docId}: { name, company, message, rating, ... }
│   └── ...
├── users/
│   ├── {userId}: { firstName, lastName, email, phone, address, role, ... }
│   └── ...
├── carts/
│   ├── {userId}: { items: [...], total, lastUpdated, ... }
│   └── ...
├── orders/
│   ├── {orderId}: { userId, items, total, status, createdAt, ... }
│   └── ...
└── subscribers/
    ├── {docId}: { email, subscribedAt }
    └── ...
```

---

## 🐛 Troubleshooting

### "Firebase initialization error"
- Double-check credentials in `js/firebase-config.js`
- Ensure all fields match exactly: apiKey, authDomain, projectId, etc.

### "Products not loading"
- Go to Firestore Console → Check if `products` collection exists
- Check if documents have `name`, `price`, `category` fields
- Run seed-data.js to add sample data

### "Can't sign up/login"
- Go to Firebase Console → Authentication
- Ensure **Email/Password** is enabled
- Check security rules in Firestore

### "No persistence enabled"
- This is a warning, not an error
- It means the app won't work offline (optional feature)
- To fix: enable IndexedDB in browser or check browser permissions

---

## 🚀 Next Steps

1. **✅ Verify connection** - Test all features work
2. **Add Payment Gateway** - Integrate Stripe or similar for checkout
3. **Set up Email** - Add SendGrid for order emails
4. **Deploy** - Host on Firebase Hosting or Netlify
5. **Add Admin Panel** - Create admin dashboard for managing products

---

## 📞 Support

If you encounter issues:
1. Check Firebase Console for errors
2. Check browser console (F12) for error messages
3. Verify credentials match exactly
4. Ensure Firestore Database is created
5. Check if Collections exist with correct names

---

**Your Firebase Project:**
- 🆔 Project ID: `datamak-14302`
- 🌐 Auth Domain: `datamak-14302.firebaseapp.com`
- 📦 Storage Bucket: `datamak-14302.firebasestorage.app`
- ✅ Status: Ready to use!

**Last Updated:** 2026-05-30
