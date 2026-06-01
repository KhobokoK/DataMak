// ============================================
// DataMak Technologies | Search Module
// Handles: Product Search, Filtering, Sorting, Real-time Suggestions, Search History
// ============================================

import { loadAllProducts, renderProductsGrid, formatPrice, escapeHtml } from './products.js';
import { showToast } from './ui.js';

// ============================================
// SEARCH STATE
// ============================================
let searchResults = [];
let currentFilters = {
    keyword: '',
    category: 'All',
    minPrice: null,
    maxPrice: null,
    sortBy: 'relevance',
    inStock: false
};
let currentPage = 1;
const ITEMS_PER_PAGE = 12;

// ============================================
// PERFORM SEARCH
// ============================================
const performSearch = async (filters = currentFilters) => {
    try {
        let products = await loadAllProducts();
        
        // Filter by keyword
        if (filters.keyword && filters.keyword.trim() !== '') {
            const keyword = filters.keyword.toLowerCase().trim();
            products = products.filter(product => 
                product.name.toLowerCase().includes(keyword) ||
                (product.description && product.description.toLowerCase().includes(keyword)) ||
                (product.category && product.category.toLowerCase().includes(keyword))
            );
        }
        
        // Filter by category
        if (filters.category && filters.category !== 'All') {
            products = products.filter(product => product.category === filters.category);
        }
        
        // Filter by price range
        if (filters.minPrice) {
            products = products.filter(product => product.price >= parseFloat(filters.minPrice));
        }
        if (filters.maxPrice) {
            products = products.filter(product => product.price <= parseFloat(filters.maxPrice));
        }
        
        // Filter by stock availability
        if (filters.inStock) {
            products = products.filter(product => product.stock > 0);
        }
        
        // Apply sorting
        products = sortProducts(products, filters.sortBy);
        
        searchResults = products;
        currentFilters = filters;
        
        return products;
    } catch (error) {
        console.error("Search error:", error);
        showToast("Error performing search", "error");
        return [];
    }
};

// ============================================
// SORT PRODUCTS
// ============================================
const sortProducts = (products, sortBy) => {
    const sorted = [...products];
    
    switch(sortBy) {
        case 'price_asc':
            return sorted.sort((a, b) => a.price - b.price);
        case 'price_desc':
            return sorted.sort((a, b) => b.price - a.price);
        case 'name_asc':
            return sorted.sort((a, b) => a.name.localeCompare(b.name));
        case 'name_desc':
            return sorted.sort((a, b) => b.name.localeCompare(a.name));
        case 'newest':
            return sorted.sort((a, b) => {
                const dateA = a.createdAt?.toDate?.() || new Date(0);
                const dateB = b.createdAt?.toDate?.() || new Date(0);
                return dateB - dateA;
            });
        case 'relevance':
        default:
            return sorted;
    }
};

// ============================================
// GET SEARCH RESULTS WITH PAGINATION
// ============================================
const getPaginatedResults = (page = 1) => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    const end = start + ITEMS_PER_PAGE;
    return {
        results: searchResults.slice(start, end),
        totalResults: searchResults.length,
        totalPages: Math.ceil(searchResults.length / ITEMS_PER_PAGE),
        currentPage: page,
        hasNext: end < searchResults.length,
        hasPrev: page > 1
    };
};

// ============================================
// RENDER SEARCH RESULTS
// ============================================
const renderSearchResults = (page = 1) => {
    const resultsContainer = document.getElementById('searchResults');
    const resultsInfo = document.getElementById('resultsInfo');
    const paginationContainer = document.getElementById('pagination');
    
    if (!resultsContainer) return;
    
    const paginated = getPaginatedResults(page);
    
    // Update results info
    if (resultsInfo) {
        const startItem = (page - 1) * ITEMS_PER_PAGE + 1;
        const endItem = Math.min(startItem + ITEMS_PER_PAGE - 1, paginated.totalResults);
        
        if (paginated.totalResults === 0) {
            resultsInfo.innerHTML = `
                <div class="no-results">
                    <i class="fas fa-search"></i>
                    <h3>No products found</h3>
                    <p>Try adjusting your search or filter criteria</p>
                </div>
            `;
        } else {
            resultsInfo.innerHTML = `
                <p>Showing ${startItem}-${endItem} of ${paginated.totalResults} results</p>
            `;
        }
    }
    
    // Render products
    renderProductsGrid(paginated.results, 'searchResults', true);
    
    // Render pagination
    if (paginationContainer && paginated.totalPages > 1) {
        let paginationHtml = '<div class="pagination">';
        
        if (paginated.hasPrev) {
            paginationHtml += `<button class="page-btn" data-page="${page - 1}"><i class="fas fa-chevron-left"></i> Previous</button>`;
        }
        
        for (let i = 1; i <= paginated.totalPages; i++) {
            if (i === page) {
                paginationHtml += `<button class="page-btn active" data-page="${i}">${i}</button>`;
            } else if (Math.abs(i - page) <= 2 || i === 1 || i === paginated.totalPages) {
                paginationHtml += `<button class="page-btn" data-page="${i}">${i}</button>`;
            } else if (Math.abs(i - page) === 3) {
                paginationHtml += `<span class="page-dots">...</span>`;
            }
        }
        
        if (paginated.hasNext) {
            paginationHtml += `<button class="page-btn" data-page="${page + 1}">Next <i class="fas fa-chevron-right"></i></button>`;
        }
        
        paginationHtml += '</div>';
        paginationContainer.innerHTML = paginationHtml;
        
        // Attach pagination event listeners
        document.querySelectorAll('.page-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const newPage = parseInt(btn.dataset.page);
                renderSearchResults(newPage);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });
    } else if (paginationContainer) {
        paginationContainer.innerHTML = '';
    }
};

// ============================================
// REAL-TIME SEARCH SUGGESTIONS
// ============================================
let debounceTimeout;
let suggestionsCache = {};

const getSearchSuggestions = async (keyword) => {
    if (!keyword || keyword.length < 2) return [];
    
    // Check cache
    if (suggestionsCache[keyword]) {
        return suggestionsCache[keyword];
    }
    
    const products = await loadAllProducts();
    const suggestions = [];
    const lowerKeyword = keyword.toLowerCase();
    
    for (const product of products) {
        if (product.name.toLowerCase().includes(lowerKeyword)) {
            suggestions.push({
                type: 'product',
                name: product.name,
                id: product.id,
                price: product.price
            });
        }
        if (suggestions.length >= 5) break;
    }
    
    // Add category suggestions
    const categories = new Set();
    for (const product of products) {
        if (product.category && product.category.toLowerCase().includes(lowerKeyword)) {
            categories.add(product.category);
        }
    }
    
    for (const category of categories) {
        suggestions.push({
            type: 'category',
            name: category,
            filter: 'category'
        });
        if (suggestions.length >= 8) break;
    }
    
    suggestionsCache[keyword] = suggestions.slice(0, 8);
    return suggestionsCache[keyword];
};

const showSuggestions = async (inputElement) => {
    const keyword = inputElement.value;
    const suggestionsContainer = document.getElementById('searchSuggestions');
    
    if (!suggestionsContainer) return;
    
    if (keyword.length < 2) {
        suggestionsContainer.style.display = 'none';
        return;
    }
    
    const suggestions = await getSearchSuggestions(keyword);
    
    if (suggestions.length === 0) {
        suggestionsContainer.style.display = 'none';
        return;
    }
    
    let suggestionsHtml = '<div class="suggestions-list">';
    
    suggestions.forEach(suggestion => {
        if (suggestion.type === 'product') {
            suggestionsHtml += `
                <div class="suggestion-item" data-type="product" data-id="${suggestion.id}" data-name="${escapeHtml(suggestion.name)}">
                    <i class="fas fa-box"></i>
                    <span>${escapeHtml(suggestion.name)}</span>
                    <span class="suggestion-price">M ${formatPrice(suggestion.price)}</span>
                </div>
            `;
        } else if (suggestion.type === 'category') {
            suggestionsHtml += `
                <div class="suggestion-item" data-type="category" data-category="${escapeHtml(suggestion.name)}">
                    <i class="fas fa-tag"></i>
                    <span>Category: ${escapeHtml(suggestion.name)}</span>
                </div>
            `;
        }
    });
    
    suggestionsHtml += '</div>';
    suggestionsContainer.innerHTML = suggestionsHtml;
    suggestionsContainer.style.display = 'block';
    
    // Attach click handlers
    document.querySelectorAll('.suggestion-item').forEach(item => {
        item.addEventListener('click', () => {
            const type = item.dataset.type;
            if (type === 'product') {
                window.location.href = `product-details.html?id=${item.dataset.id}`;
            } else if (type === 'category') {
                document.getElementById('searchInput').value = '';
                document.getElementById('categoryFilter').value = item.dataset.category;
                performSearchAndRender();
            }
            suggestionsContainer.style.display = 'none';
        });
    });
};

const initSearchSuggestions = () => {
    const searchInput = document.getElementById('searchInput');
    if (!searchInput) return;
    
    // Create suggestions container
    let suggestionsContainer = document.getElementById('searchSuggestions');
    if (!suggestionsContainer) {
        suggestionsContainer = document.createElement('div');
        suggestionsContainer.id = 'searchSuggestions';
        suggestionsContainer.className = 'search-suggestions';
        searchInput.parentNode.appendChild(suggestionsContainer);
    }
    
    searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(() => {
            showSuggestions(e.target);
        }, 300);
    });
    
    // Hide suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !suggestionsContainer.contains(e.target)) {
            suggestionsContainer.style.display = 'none';
        }
    });
    
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            suggestionsContainer.style.display = 'none';
            performSearchAndRender();
        }
    });
};

// ============================================
// PERFORM SEARCH AND RENDER
// ============================================
const performSearchAndRender = async (page = 1) => {
    // Get filter values from UI
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const minPriceInput = document.getElementById('minPrice');
    const maxPriceInput = document.getElementById('maxPrice');
    const sortSelect = document.getElementById('sortSelect');
    const inStockCheckbox = document.getElementById('inStockOnly');
    
    const filters = {
        keyword: searchInput ? searchInput.value : '',
        category: categoryFilter ? categoryFilter.value : 'All',
        minPrice: minPriceInput ? (minPriceInput.value ? parseFloat(minPriceInput.value) : null) : null,
        maxPrice: maxPriceInput ? (maxPriceInput.value ? parseFloat(maxPriceInput.value) : null) : null,
        sortBy: sortSelect ? sortSelect.value : 'relevance',
        inStock: inStockCheckbox ? inStockCheckbox.checked : false
    };
    
    // Save search to history
    if (filters.keyword && filters.keyword.trim() !== '') {
        saveSearchToHistory(filters.keyword);
    }
    
    await performSearch(filters);
    renderSearchResults(page);
    
    // Update URL with search params
    updateURLParams(filters);
};

// ============================================
// SEARCH HISTORY (Local Storage)
// ============================================
const getSearchHistory = () => {
    const history = localStorage.getItem('searchHistory');
    return history ? JSON.parse(history) : [];
};

const saveSearchToHistory = (keyword) => {
    if (!keyword || keyword.trim() === '') return;
    
    let history = getSearchHistory();
    // Remove duplicate
    history = history.filter(item => item !== keyword);
    // Add to beginning
    history.unshift(keyword);
    // Keep only last 10
    history = history.slice(0, 10);
    
    localStorage.setItem('searchHistory', JSON.stringify(history));
    renderSearchHistory();
};

const clearSearchHistory = () => {
    localStorage.removeItem('searchHistory');
    renderSearchHistory();
};

const renderSearchHistory = () => {
    const historyContainer = document.getElementById('searchHistory');
    if (!historyContainer) return;
    
    const history = getSearchHistory();
    
    if (history.length === 0) {
        historyContainer.innerHTML = '<p class="history-empty">No recent searches</p>';
        return;
    }
    
    let html = '<div class="history-list">';
    history.forEach(term => {
        html += `
            <div class="history-item" data-term="${escapeHtml(term)}">
                <i class="fas fa-history"></i>
                <span>${escapeHtml(term)}</span>
                <button class="history-remove" data-term="${escapeHtml(term)}"><i class="fas fa-times"></i></button>
            </div>
        `;
    });
    html += '<button id="clearHistoryBtn" class="btn-small">Clear History</button></div>';
    
    historyContainer.innerHTML = html;
    
    // Attach click handlers
    document.querySelectorAll('.history-item').forEach(item => {
        item.addEventListener('click', (e) => {
            if (!e.target.classList.contains('history-remove') && !e.target.closest('.history-remove')) {
                const term = item.dataset.term;
                const searchInput = document.getElementById('searchInput');
                if (searchInput) {
                    searchInput.value = term;
                    performSearchAndRender();
                }
            }
        });
    });
    
    document.querySelectorAll('.history-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const term = btn.dataset.term;
            let history = getSearchHistory();
            history = history.filter(item => item !== term);
            localStorage.setItem('searchHistory', JSON.stringify(history));
            renderSearchHistory();
        });
    });
    
    const clearBtn = document.getElementById('clearHistoryBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', clearSearchHistory);
    }
};

// ============================================
// URL PARAMS HANDLING
// ============================================
const updateURLParams = (filters) => {
    const urlParams = new URLSearchParams();
    
    if (filters.keyword) urlParams.set('q', filters.keyword);
    if (filters.category && filters.category !== 'All') urlParams.set('cat', filters.category);
    if (filters.minPrice) urlParams.set('min', filters.minPrice);
    if (filters.maxPrice) urlParams.set('max', filters.maxPrice);
    if (filters.sortBy && filters.sortBy !== 'relevance') urlParams.set('sort', filters.sortBy);
    if (filters.inStock) urlParams.set('instock', '1');
    
    const newUrl = `${window.location.pathname}${urlParams.toString() ? '?' + urlParams.toString() : ''}`;
    window.history.pushState({}, '', newUrl);
};

const loadFiltersFromURL = () => {
    const urlParams = new URLSearchParams(window.location.search);
    
    const q = urlParams.get('q');
    const cat = urlParams.get('cat');
    const min = urlParams.get('min');
    const max = urlParams.get('max');
    const sort = urlParams.get('sort');
    const instock = urlParams.get('instock');
    
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const minPriceInput = document.getElementById('minPrice');
    const maxPriceInput = document.getElementById('maxPrice');
    const sortSelect = document.getElementById('sortSelect');
    const inStockCheckbox = document.getElementById('inStockOnly');
    
    if (searchInput && q) searchInput.value = q;
    if (categoryFilter && cat) categoryFilter.value = cat;
    if (minPriceInput && min) minPriceInput.value = min;
    if (maxPriceInput && max) maxPriceInput.value = max;
    if (sortSelect && sort) sortSelect.value = sort;
    if (inStockCheckbox && instock === '1') inStockCheckbox.checked = true;
};

// ============================================
// RESET FILTERS
// ============================================
const resetFilters = () => {
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const minPriceInput = document.getElementById('minPrice');
    const maxPriceInput = document.getElementById('maxPrice');
    const sortSelect = document.getElementById('sortSelect');
    const inStockCheckbox = document.getElementById('inStockOnly');
    
    if (searchInput) searchInput.value = '';
    if (categoryFilter) categoryFilter.value = 'All';
    if (minPriceInput) minPriceInput.value = '';
    if (maxPriceInput) maxPriceInput.value = '';
    if (sortSelect) sortSelect.value = 'relevance';
    if (inStockCheckbox) inStockCheckbox.checked = false;
    
    performSearchAndRender();
};

// ============================================
// INITIALIZE SEARCH PAGE
// ============================================
const initSearchPage = async () => {
    // Load filters from URL
    loadFiltersFromURL();
    
    // Initialize event listeners
    const searchBtn = document.getElementById('searchBtn');
    const resetBtn = document.getElementById('resetFiltersBtn');
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const minPrice = document.getElementById('minPrice');
    const maxPrice = document.getElementById('maxPrice');
    const sortSelect = document.getElementById('sortSelect');
    const inStockCheckbox = document.getElementById('inStockOnly');
    
    const triggerSearch = () => performSearchAndRender();
    
    if (searchBtn) searchBtn.addEventListener('click', triggerSearch);
    if (resetBtn) resetBtn.addEventListener('click', resetFilters);
    if (searchInput) searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') triggerSearch(); });
    if (categoryFilter) categoryFilter.addEventListener('change', triggerSearch);
    if (minPrice) minPrice.addEventListener('change', triggerSearch);
    if (maxPrice) maxPrice.addEventListener('change', triggerSearch);
    if (sortSelect) sortSelect.addEventListener('change', triggerSearch);
    if (inStockCheckbox) inStockCheckbox.addEventListener('change', triggerSearch);
    
    // Initialize search suggestions
    initSearchSuggestions();
    
    // Render search history
    renderSearchHistory();
    
    // Initial search
    await performSearchAndRender();
};

// ============================================
// EXPORT FUNCTIONS
// ============================================
export {
    performSearch,
    performSearchAndRender,
    renderSearchResults,
    initSearchPage,
    resetFilters,
    getSearchHistory,
    clearSearchHistory,
    renderSearchHistory,
    loadFiltersFromURL
};
