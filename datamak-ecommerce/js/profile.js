// ============================================
// DataMak Technologies | Profile Module
// Handles: View/Update Profile, Change Password, Address Management, Account Deletion
// ============================================

import { 
    auth, 
    db, 
    collections, 
    doc, 
    getDoc, 
    updateDoc,
    getFirebaseErrorMessage
} from './firebase-config.js';

import { 
    updatePassword, 
    reauthenticateWithCredential, 
    EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import { resendVerificationEmail, getCurrentUser } from './auth.js';
import { showToast, showGlobalLoader, hideGlobalLoader } from './ui.js';
import { getDistrictPostcode } from './lesotho.js';

// ============================================
// LOAD USER PROFILE DATA
// ============================================
const loadUserProfile = async () => {
    const user = await getCurrentUser();
    if (!user) {
        window.location.href = 'login.html?redirect=profile.html';
        return null;
    }
    
    showGlobalLoader();
    
    try {
        const userDoc = await getDoc(doc(db, collections.users, user.uid));
        
        if (!userDoc.exists()) {
            showToast("User profile not found", "error");
            window.location.href = 'index.html';
            return null;
        }
        
        const userData = userDoc.data();
        
        // Populate profile form
        const firstNameInput = document.getElementById('firstName');
        const lastNameInput = document.getElementById('lastName');
        const emailInput = document.getElementById('email');
        const phoneInput = document.getElementById('phone');
        const addressInput = document.getElementById('address');
        const emailVerifiedSpan = document.getElementById('emailVerifiedStatus');
        const memberSinceSpan = document.getElementById('memberSince');
        const addressLineInput = document.getElementById('addressLine');
        const cityInput = document.getElementById('city');
        const districtInput = document.getElementById('district');
        const postalCodeInput = document.getElementById('postalCode');
        
        if (firstNameInput) firstNameInput.value = userData.firstName || '';
        if (lastNameInput) lastNameInput.value = userData.lastName || '';
        if (emailInput) emailInput.value = user.email || '';
        if (phoneInput) phoneInput.value = userData.phone || '';
        if (addressInput) addressInput.value = userData.address || '';
        if (addressLineInput) addressLineInput.value = userData.address || userData.addressLine || '';
        if (cityInput) cityInput.value = userData.city || '';
        if (districtInput) districtInput.value = userData.district || '';
        if (postalCodeInput) postalCodeInput.value = userData.postalCode || userData.postcode || '';
        
        if (emailVerifiedSpan) {
            if (user.emailVerified) {
                emailVerifiedSpan.innerHTML = '<span class="verified-badge"><i class="fas fa-check-circle"></i> Verified</span>';
            } else {
                emailVerifiedSpan.innerHTML = `
                    <span class="unverified-badge"><i class="fas fa-exclamation-circle"></i> Unverified</span>
                    <button id="resendVerificationBtn" class="btn-small">Resend Email</button>
                `;
                
                const resendBtn = document.getElementById('resendVerificationBtn');
                if (resendBtn) {
                    resendBtn.addEventListener('click', async () => {
                        const result = await resendVerificationEmail();
                        showToast(result.message, result.success ? 'success' : 'error');
                    });
                }
            }
        }
        
        if (memberSinceSpan && userData.createdAt) {
            const date = userData.createdAt.toDate ? userData.createdAt.toDate() : new Date(userData.createdAt);
            memberSinceSpan.textContent = date.toLocaleDateString('en-LS', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        }
        
        // Display user name in profile header
        const profileNameSpan = document.getElementById('profileName');
        if (profileNameSpan) {
            profileNameSpan.textContent = `${userData.firstName || ''} ${userData.lastName || ''}`.trim() || user.email;
        }
        
        const profileEmailSpan = document.getElementById('profileEmail');
        if (profileEmailSpan) {
            profileEmailSpan.textContent = user.email;
        }
        
        // Display role badge
        const roleBadgeSpan = document.getElementById('roleBadge');
        if (roleBadgeSpan) {
            const role = userData.role || 'customer';
            roleBadgeSpan.innerHTML = `<span class="role-badge ${role}">${role === 'admin' ? 'Administrator' : 'Customer'}</span>`;
        }
        
        hideGlobalLoader();
        return userData;
        
    } catch (error) {
        hideGlobalLoader();
        console.error("Error loading profile:", error);
        showToast("Error loading profile data", "error");
        return null;
    }
};

// ============================================
// UPDATE PROFILE INFORMATION
// ============================================
const updateProfile = async (profileData) => {
    const user = auth.currentUser;
    if (!user) {
        showToast("Please login to update profile", "error");
        return false;
    }
    
    showGlobalLoader();
    
    try {
        const userRef = doc(db, collections.users, user.uid);
        
        await updateDoc(userRef, {
            firstName: profileData.firstName,
            lastName: profileData.lastName,
            phone: profileData.phone,
            address: profileData.address,
            updatedAt: new Date()
        });
        
        hideGlobalLoader();
        showToast("Profile updated successfully!", "success");
        
        // Reload profile data
        await loadUserProfile();
        return true;
        
    } catch (error) {
        hideGlobalLoader();
        console.error("Error updating profile:", error);
        showToast("Error updating profile", "error");
        return false;
    }
};

// ============================================
// CHANGE PASSWORD
// ============================================
const changePassword = async (currentPassword, newPassword, confirmPassword) => {
    const user = auth.currentUser;
    if (!user) {
        showToast("Please login to change password", "error");
        return false;
    }
    
    // Validate passwords
    if (newPassword !== confirmPassword) {
        showToast("New passwords do not match", "error");
        return false;
    }
    
    if (newPassword.length < 6) {
        showToast("Password must be at least 6 characters", "error");
        return false;
    }
    
    showGlobalLoader();
    
    try {
        // Re-authenticate user
        const credential = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, credential);
        
        // Update password
        await updatePassword(user, newPassword);
        
        hideGlobalLoader();
        showToast("Password changed successfully!", "success");
        
        // Clear password fields
        document.getElementById('currentPassword').value = '';
        document.getElementById('newPassword').value = '';
        document.getElementById('confirmPassword').value = '';
        
        return true;
        
    } catch (error) {
        hideGlobalLoader();
        console.error("Error changing password:", error);
        
        if (error.code === 'auth/wrong-password') {
            showToast("Current password is incorrect", "error");
        } else if (error.code === 'auth/requires-recent-login') {
            showToast("Please login again to change password", "error");
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        } else {
            showToast(getFirebaseErrorMessage(error.code), "error");
        }
        return false;
    }
};

// ============================================
// DELETE ACCOUNT
// ============================================
const deleteAccount = async () => {
    const user = auth.currentUser;
    if (!user) {
        showToast("Please login to delete account", "error");
        return false;
    }
    
    const confirmed = confirm(
        "WARNING: This action is permanent!\n\n" +
        "Deleting your account will:\n" +
        "- Remove all your personal data\n" +
        "- Cancel any pending orders\n" +
        "- You will lose access to order history\n\n" +
        "Are you absolutely sure you want to delete your account?"
    );
    
    if (!confirmed) return false;
    
    // Second confirmation
    const finalConfirm = prompt("Type DELETE to confirm account deletion:");
    if (finalConfirm !== 'DELETE') {
        showToast("Account deletion cancelled", "info");
        return false;
    }
    
    showGlobalLoader();
    
    try {
        // Delete user document from Firestore
        const userRef = doc(db, collections.users, user.uid);
        await updateDoc(userRef, {
            isActive: false,
            deletedAt: new Date(),
            deletedReason: 'user_requested'
        });
        
        // Delete user authentication account
        await user.delete();
        
        hideGlobalLoader();
        showToast("Account deleted successfully", "success");
        
        // Redirect to homepage
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 2000);
        
        return true;
        
    } catch (error) {
        hideGlobalLoader();
        console.error("Error deleting account:", error);
        
        if (error.code === 'auth/requires-recent-login') {
            showToast("Please login again to delete account", "error");
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        } else {
            showToast("Error deleting account. Please contact support.", "error");
        }
        return false;
    }
};

// ============================================
// ADD/UPDATE ADDRESS
// ============================================
const saveAddress = async (addressData) => {
    const user = auth.currentUser;
    if (!user) {
        showToast("Please login to save address", "error");
        return false;
    }
    
    showGlobalLoader();
    
    try {
        const userRef = doc(db, collections.users, user.uid);
        
        await updateDoc(userRef, {
            address: addressData.address,
            addressLine: addressData.address,
            city: addressData.city,
            district: addressData.district,
            postalCode: addressData.postalCode,
            postcode: addressData.postalCode,
            updatedAt: new Date()
        });
        
        hideGlobalLoader();
        showToast("Address saved successfully!", "success");
        return true;
        
    } catch (error) {
        hideGlobalLoader();
        console.error("Error saving address:", error);
        showToast("Error saving address", "error");
        return false;
    }
};

// ============================================
// INITIALIZE PROFILE PAGE
// ============================================
const initProfilePage = async () => {
    const user = await getCurrentUser();
    if (!user) {
        window.location.href = 'login.html?redirect=profile.html';
        return;
    }
    
    // Load profile data
    await loadUserProfile();
    
    // Profile form submission
    const profileForm = document.getElementById('profileForm');
    if (profileForm) {
        profileForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const profileData = {
                firstName: document.getElementById('firstName').value,
                lastName: document.getElementById('lastName').value,
                phone: document.getElementById('phone').value,
                address: document.getElementById('address').value
            };
            
            await updateProfile(profileData);
        });
    }
    
    // Password change form
    const passwordForm = document.getElementById('passwordForm');
    if (passwordForm) {
        passwordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const currentPassword = document.getElementById('currentPassword').value;
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            
            await changePassword(currentPassword, newPassword, confirmPassword);
        });
    }
    
    // Delete account button
    const deleteAccountBtn = document.getElementById('deleteAccountBtn');
    if (deleteAccountBtn) {
        deleteAccountBtn.addEventListener('click', async () => {
            await deleteAccount();
        });
    }
    
    // Address form (if exists)
    const addressForm = document.getElementById('addressForm');
    if (addressForm) {
        const districtSelect = document.getElementById('district');
        const postalCodeInput = document.getElementById('postalCode');

        if (districtSelect && postalCodeInput) {
            districtSelect.addEventListener('change', () => {
                const expectedPostcode = getDistrictPostcode(districtSelect.value);
                if (expectedPostcode && !postalCodeInput.value.trim()) {
                    postalCodeInput.value = expectedPostcode;
                }
            });
        }

        addressForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const addressData = {
                address: document.getElementById('addressLine').value,
                city: document.getElementById('city').value,
                district: document.getElementById('district').value,
                postalCode: document.getElementById('postalCode').value
            };
            
            await saveAddress(addressData);
        });
    }
    
    // Tab switching functionality
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    if (tabBtns.length > 0) {
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.dataset.tab;
                
                // Remove active class from all tabs
                tabBtns.forEach(b => b.classList.remove('active'));
                tabContents.forEach(c => c.classList.remove('active'));
                
                // Add active class to current tab
                btn.classList.add('active');
                const activeContent = document.getElementById(tabId);
                if (activeContent) activeContent.classList.add('active');
            });
        });
    }
    
    // Order history link
    const viewOrdersLink = document.getElementById('viewOrdersLink');
    if (viewOrdersLink) {
        viewOrdersLink.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'orders.html';
        });
    }
};

// ============================================
// PASSWORD STRENGTH INDICATOR
// ============================================
const initPasswordStrength = () => {
    const passwordInput = document.getElementById('newPassword');
    if (!passwordInput) return;
    
    const strengthBar = document.getElementById('strengthBar');
    const strengthText = document.getElementById('strengthText');
    
    if (!strengthBar || !strengthText) return;
    
    passwordInput.addEventListener('input', () => {
        const password = passwordInput.value;
        const strength = getPasswordStrength(password);
        
        let width = '0%';
        let text = '';
        let color = '#EF4444';
        
        switch(strength) {
            case 'weak':
                width = '33%';
                text = 'Weak';
                color = '#EF4444';
                break;
            case 'medium':
                width = '66%';
                text = 'Medium';
                color = '#F59E0B';
                break;
            case 'strong':
                width = '100%';
                text = 'Strong';
                color = '#22C55E';
                break;
            default:
                width = '0%';
                text = '';
        }
        
        strengthBar.style.width = width;
        strengthBar.style.backgroundColor = color;
        strengthText.textContent = text;
        strengthText.style.color = color;
    });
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
// EXPORT FUNCTIONS
// ============================================
export {
    loadUserProfile,
    updateProfile,
    changePassword,
    deleteAccount,
    saveAddress,
    initProfilePage,
    initPasswordStrength
};
