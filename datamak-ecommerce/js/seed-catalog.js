// ============================================
// DataMak Technologies | Seed Catalog
// Real catalog records backed by local images
// ============================================

const products = [
    {
        id: 'acer-aspire-5-slim',
        name: 'Acer Aspire 5 Slim',
        category: 'Laptops',
        price: 9490,
        stock: 14,
        featured: true,
        imageUrl: 'images/computers/Acer Aspire 5 Slim.jpg',
        description: 'Slim everyday laptop for school, office work, browsing, and light business productivity.',
        specs: {
            processor: 'AMD Ryzen 5',
            ram: '8GB DDR4',
            storage: '512GB SSD',
            display: '15.6-inch Full HD',
            graphics: 'Radeon Graphics'
        }
    },
    {
        id: 'hp-pavilion-15-laptop',
        name: 'HP Pavilion 15 Laptop',
        category: 'Laptops',
        price: 11990,
        stock: 10,
        featured: true,
        imageUrl: 'images/computers/HP Pavilion 15 Laptop.jpg',
        description: 'Reliable mid-range laptop with fast SSD storage and a comfortable display for daily computing.',
        specs: {
            processor: 'Intel Core i5',
            ram: '8GB DDR4',
            storage: '512GB SSD',
            display: '15.6-inch Full HD',
            graphics: 'Intel UHD Graphics'
        }
    },
    {
        id: 'dell-xps-15-oled',
        name: 'Dell XPS 15 OLED',
        category: 'Laptops',
        price: 22990,
        stock: 5,
        featured: true,
        imageUrl: 'images/computers/Dell XPS 15 OLED.jpg',
        description: 'Premium performance laptop with OLED display for creatives, engineers, and power users.',
        specs: {
            processor: 'Intel Core i7',
            ram: '16GB DDR5',
            storage: '1TB SSD',
            display: '15.6-inch OLED',
            graphics: 'NVIDIA GeForce RTX'
        }
    },
    {
        id: 'lenovo-thinkpad-x1-carbon',
        name: 'Lenovo ThinkPad X1 Carbon',
        category: 'Laptops',
        price: 20990,
        stock: 7,
        featured: false,
        imageUrl: 'images/computers/Lenovo ThinkPad X1 Carbon.jpg',
        description: 'Business-class ultrabook built for executives and professionals who need portability and durability.',
        specs: {
            processor: 'Intel Core i7',
            ram: '16GB LPDDR5',
            storage: '1TB SSD',
            display: '14-inch Full HD+',
            graphics: 'Intel Iris Xe'
        }
    },
    {
        id: 'macbook-pro-14-m3',
        name: 'MacBook Pro 14 M3',
        category: 'Laptops',
        price: 28990,
        stock: 4,
        featured: true,
        imageUrl: 'images/computers/MacBook Pro 14 M3.jpg',
        description: 'High-end Apple laptop for design, development, and demanding professional workloads.',
        specs: {
            processor: 'Apple M3',
            ram: '16GB Unified Memory',
            storage: '1TB SSD',
            display: '14-inch Liquid Retina XDR',
            graphics: 'Integrated 10-core GPU'
        }
    },
    {
        id: 'microsoft-surface-pro-9',
        name: 'Microsoft Surface Pro 9',
        category: 'Laptops',
        price: 17990,
        stock: 6,
        featured: false,
        imageUrl: 'images/computers/Microsoft Surface Pro 9.jpg',
        description: 'Flexible 2-in-1 touchscreen device for meetings, travel, note-taking, and mobile productivity.',
        specs: {
            processor: 'Intel Core i7',
            ram: '16GB LPDDR5',
            storage: '512GB SSD',
            display: '13-inch PixelSense',
            graphics: 'Intel Iris Xe'
        }
    },
    {
        id: 'msi-creator-15-studio',
        name: 'MSI Creator 15 Studio',
        category: 'Laptops',
        price: 23990,
        stock: 3,
        featured: false,
        imageUrl: 'images/computers/MSI Creator 15 Studio.jpg',
        description: 'Studio-focused performance laptop optimized for editing, 3D work, and creative production.',
        specs: {
            processor: 'Intel Core i7',
            ram: '32GB DDR5',
            storage: '1TB NVMe SSD',
            display: '15.6-inch QHD',
            graphics: 'NVIDIA RTX Studio GPU'
        }
    },
    {
        id: 'hp-elitedesk-800-g9-mini',
        name: 'HP EliteDesk 800 G9 Mini',
        category: 'Computers',
        price: 15990,
        stock: 9,
        featured: true,
        imageUrl: 'images/computers/HP EliteDesk 800 G9 Mini.png',
        description: 'Compact desktop workstation for business counters, admin offices, and professional desks.',
        specs: {
            processor: 'Intel Core i7',
            ram: '16GB DDR5',
            storage: '512GB SSD',
            formFactor: 'Mini Desktop',
            connectivity: 'Wi-Fi 6, Bluetooth, Gigabit LAN'
        }
    },
    {
        id: 'asus-rog-gaming-desktop',
        name: 'ASUS ROG Gaming Desktop',
        category: 'Computers',
        price: 24990,
        stock: 4,
        featured: false,
        imageUrl: 'images/computers/ASUS ROG Gaming Desktop.jpg',
        description: 'High-power desktop for gaming, streaming, rendering, and other demanding workloads.',
        specs: {
            processor: 'Intel Core i9',
            ram: '32GB DDR5',
            storage: '1TB SSD',
            graphics: 'NVIDIA GeForce RTX',
            cooling: 'Advanced airflow chassis'
        }
    },
    {
        id: 'raspberry-pi-5-8gb',
        name: 'Raspberry Pi 5 (8GB)',
        category: 'Computers',
        price: 2490,
        stock: 20,
        featured: false,
        imageUrl: 'images/computers/Raspberry Pi 5 (8GB).jpg',
        description: 'Compact single-board computer for labs, automation, digital signage, and development projects.',
        specs: {
            processor: 'Quad-core ARM',
            ram: '8GB LPDDR4X',
            storage: 'microSD / NVMe support',
            ports: 'USB 3.0, HDMI, GPIO',
            networking: 'Gigabit Ethernet, Wi-Fi, Bluetooth'
        }
    },
    {
        id: 'epson-ecotank-l3250-printer',
        name: 'Epson EcoTank L3250 Printer',
        category: 'Printers',
        price: 5990,
        stock: 11,
        featured: true,
        imageUrl: 'images/ICT Products/Epson EcoTank L3250 Printer.png',
        description: 'Refillable ink tank printer designed for low-cost printing in homes, schools, and small offices.',
        specs: {
            type: 'All-in-one ink tank',
            printSpeed: 'Up to 10 ppm',
            connectivity: 'Wi-Fi, USB',
            functions: 'Print, Scan, Copy',
            paperHandling: 'A4 support'
        }
    },
    {
        id: 'cisco-catalyst-2960x-switch',
        name: 'Cisco Catalyst 2960-X Switch',
        category: 'Networking Equipment',
        price: 8490,
        stock: 8,
        featured: true,
        imageUrl: 'images/ICT Products/Cisco Catalyst 2960-X Switch.jpg',
        description: 'Managed enterprise switch for structured business networks with strong reliability and control.',
        specs: {
            ports: '24 Gigabit Ethernet',
            uplink: '4 SFP',
            management: 'Managed Layer 2',
            security: 'ACL and network segmentation',
            useCase: 'Office and campus networks'
        }
    },
    {
        id: 'tp-link-archer-ax6000-router',
        name: 'TP-Link Archer AX6000 Router',
        category: 'Networking Equipment',
        price: 4390,
        stock: 12,
        featured: false,
        imageUrl: 'images/ICT Products/TP-Link Archer AX6000 Router.jpg',
        description: 'High-speed Wi-Fi 6 router for large homes, SMEs, and bandwidth-heavy connected environments.',
        specs: {
            standard: 'Wi-Fi 6',
            speed: 'Up to 5952 Mbps',
            ports: '8 Gigabit LAN',
            coverage: 'Large home / office coverage',
            security: 'Advanced WPA3 support'
        }
    },
    {
        id: 'ubiquiti-unifi-ap-6-pro',
        name: 'Ubiquiti UniFi AP 6 Pro',
        category: 'Networking Equipment',
        price: 3890,
        stock: 10,
        featured: false,
        imageUrl: 'images/ICT Products/Ubiquiti UniFi AP 6 Pro.jpg',
        description: 'Professional Wi-Fi 6 access point for clean, scalable wireless deployments in modern offices.',
        specs: {
            standard: 'Wi-Fi 6',
            throughput: 'High-density wireless',
            management: 'UniFi Controller',
            mounting: 'Ceiling or wall mount',
            useCase: 'Business Wi-Fi'
        }
    },
    {
        id: 'logitech-mx-master-3s-mouse',
        name: 'Logitech MX Master 3S Mouse',
        category: 'ICT Accessories',
        price: 1290,
        stock: 18,
        featured: true,
        imageUrl: 'images/ICT Products/Logitech MX Master 3S Mouse.jpg',
        description: 'Premium ergonomic wireless mouse built for fast office workflows and all-day productivity.',
        specs: {
            connectivity: 'Bluetooth and USB receiver',
            battery: 'USB-C rechargeable',
            tracking: 'High precision sensor',
            controls: 'Customizable buttons',
            useCase: 'Professional productivity'
        }
    },
    {
        id: 'corsair-k70-rgb-pro-keyboard',
        name: 'Corsair K70 RGB Pro Keyboard',
        category: 'ICT Accessories',
        price: 1590,
        stock: 13,
        featured: false,
        imageUrl: 'images/ICT Products/Corsair K70 RGB Pro Keyboard.png',
        description: 'Mechanical keyboard with fast switches and RGB lighting for gaming setups and fast typists.',
        specs: {
            switchType: 'Mechanical',
            connectivity: 'USB wired',
            lighting: 'Per-key RGB',
            build: 'Aluminum frame',
            useCase: 'Gaming and office power users'
        }
    },
    {
        id: 'dell-ultrasharp-27-4k-monitor',
        name: 'Dell UltraSharp 27 4K Monitor',
        category: 'ICT Accessories',
        price: 6890,
        stock: 9,
        featured: false,
        imageUrl: 'images/ICT Products/Dell UltraSharp 27 4K Monitor.jpg',
        description: 'Sharp 27-inch 4K monitor for professional workspaces, editing stations, and executive desks.',
        specs: {
            panel: '27-inch IPS',
            resolution: '3840 x 2160',
            ports: 'HDMI, DisplayPort, USB-C',
            color: 'Wide color accuracy',
            stand: 'Adjustable ergonomic stand'
        }
    },
    {
        id: 'samsung-t7-portable-ssd-1tb',
        name: 'Samsung T7 Portable SSD 1TB',
        category: 'ICT Accessories',
        price: 1890,
        stock: 22,
        featured: false,
        imageUrl: 'images/ICT Products/Samsung T7 Portable SSD 1TB.jpg',
        description: 'Fast portable SSD for backups, project files, media libraries, and field work.',
        specs: {
            capacity: '1TB',
            interface: 'USB 3.2 Type-C',
            speed: 'Up to 1050 MB/s',
            build: 'Compact metal enclosure',
            useCase: 'Portable storage and backup'
        }
    }
];

const hostingPlans = [
    {
        id: 'basic-hosting-plan',
        name: 'Basic Hosting Plan',
        type: 'Shared Hosting',
        price: 149,
        period: 'month',
        storage: '50GB SSD',
        bandwidth: 'Unlimited',
        domains: '1 Website',
        emails: '5 Email Accounts',
        imageUrl: 'images/Hosting/Basic Hosting Plan.png',
        highlighted: false,
        description: 'Affordable shared hosting for startups, personal brands, and informational websites.',
        features: [
            '50GB SSD Storage',
            'Unlimited Bandwidth',
            '1 Website',
            '5 Email Accounts',
            'Free SSL Certificate',
            '24/7 Support'
        ]
    },
    {
        id: 'business-hosting-plan',
        name: 'Business Hosting Plan',
        type: 'Business Hosting',
        price: 299,
        period: 'month',
        storage: '120GB SSD',
        bandwidth: 'Unlimited',
        domains: '5 Websites',
        emails: '25 Email Accounts',
        imageUrl: 'images/Hosting/Business Hosting Plan.png',
        highlighted: true,
        description: 'Business-focused hosting package for growing companies that need stronger capacity and support.',
        features: [
            '120GB SSD Storage',
            'Unlimited Bandwidth',
            '5 Websites',
            '25 Email Accounts',
            'Daily Backups',
            'Free SSL Certificate'
        ]
    },
    {
        id: 'wordpress-hosting-pro',
        name: 'WordPress Hosting Pro',
        type: 'Shared Hosting',
        price: 249,
        period: 'month',
        storage: '80GB SSD',
        bandwidth: 'Unlimited',
        domains: '3 Websites',
        emails: '15 Email Accounts',
        imageUrl: 'images/Hosting/WordPress Hosting Pro.jpg',
        highlighted: false,
        description: 'Managed WordPress-ready hosting with performance tuning for content and business websites.',
        features: [
            '80GB SSD Storage',
            'WordPress Optimized',
            '3 Websites',
            '15 Email Accounts',
            'Free SSL Certificate',
            'Malware Scanning'
        ]
    },
    {
        id: 'ecommerce-hosting',
        name: 'E-Commerce Hosting',
        type: 'Business Hosting',
        price: 399,
        period: 'month',
        storage: '160GB SSD',
        bandwidth: 'Unlimited',
        domains: '5 Websites',
        emails: '50 Email Accounts',
        imageUrl: 'images/Hosting/E-Commerce Hosting.png',
        highlighted: true,
        description: 'Hosting package tailored for online stores, checkouts, inventory systems, and business apps.',
        features: [
            '160GB SSD Storage',
            'Unlimited Bandwidth',
            '5 Websites',
            '50 Email Accounts',
            'Daily Backups',
            'Enhanced Security'
        ]
    },
    {
        id: 'vps-pro-server',
        name: 'VPS Pro Server',
        type: 'VPS Hosting',
        price: 699,
        period: 'month',
        storage: '120GB SSD',
        bandwidth: '2TB',
        domains: 'Unlimited',
        emails: 'Custom Setup',
        imageUrl: 'images/Hosting/VPS Pro Server.png',
        highlighted: false,
        description: 'Virtual private server with dedicated resources for custom apps, portals, and client systems.',
        features: [
            '4 vCPU Cores',
            '8GB RAM',
            '120GB SSD Storage',
            '2TB Bandwidth',
            'Root Access',
            'Free SSL Certificate'
        ]
    },
    {
        id: 'dedicated-server-enterprise',
        name: 'Dedicated Server Enterprise',
        type: 'Cloud Hosting',
        price: 1899,
        period: 'month',
        storage: '2 x 1TB SSD',
        bandwidth: '10TB',
        domains: 'Unlimited',
        emails: 'Managed Setup',
        imageUrl: 'images/Hosting/Dedicated Server Enterprise.png',
        highlighted: true,
        description: 'Enterprise-grade dedicated hosting for mission-critical systems, ERPs, and large ecommerce stores.',
        features: [
            'Dedicated CPU Resources',
            '32GB RAM',
            '2 x 1TB SSD',
            '10TB Bandwidth',
            'Managed Support',
            'Daily Backups'
        ]
    },
    {
        id: 'reseller-hosting-starter',
        name: 'Reseller Hosting Starter',
        type: 'Business Hosting',
        price: 349,
        period: 'month',
        storage: '100GB SSD',
        bandwidth: 'Unlimited',
        domains: 'Client Hosting Accounts',
        emails: 'White-label Setup',
        imageUrl: 'images/Hosting/Reseller Hosting Starter.png',
        highlighted: false,
        description: 'Starter reseller package for agencies and freelancers selling hosting under their own brand.',
        features: [
            '100GB SSD Storage',
            'Unlimited Bandwidth',
            'White-label Hosting',
            'Client Account Management',
            'Free SSL Certificate',
            '24/7 Support'
        ]
    },
    {
        id: 'domain-registration-co-ls',
        name: 'Domain Registration (.co.ls)',
        type: 'Domains',
        price: 250,
        period: 'year',
        storage: 'DNS Included',
        bandwidth: 'Not Applicable',
        domains: '.co.ls Registration',
        emails: 'Email Forwarding',
        imageUrl: 'images/Hosting/Domain Registration (.co.ls).png',
        highlighted: false,
        description: 'Register and manage your Lesotho domain with DNS support, forwarding, and annual renewal.',
        features: [
            '.co.ls Registration',
            'DNS Management',
            'Email Forwarding',
            'WHOIS Guidance',
            'Annual Renewal',
            'Support Assistance'
        ]
    }
];

const testimonials = [
    {
        id: 'dr-m-khaketla',
        name: 'Dr. M. Khaketla',
        company: 'National University of Lesotho (NUL)',
        message: 'DataMak equipped our entire university with high-performance laptops and networking infrastructure. Exceptional support!',
        rating: 5,
        verified: true
    },
    {
        id: 'n-letsie',
        name: 'N. Letsie',
        company: 'Creative Hub',
        message: 'Their VPS hosting is blazing fast and the domain registration took less than 5 minutes. Highly recommended.',
        rating: 5,
        verified: true
    },
    {
        id: 't-rantso',
        name: 'T. Rantso',
        company: 'Finance House',
        message: 'From printers to switches, DataMak is our one-stop ICT partner in Maseru. Professional and reliable.',
        rating: 5,
        verified: true
    }
];

const categories = [
    { id: 'computers', name: 'Computers' },
    { id: 'laptops', name: 'Laptops' },
    { id: 'printers', name: 'Printers' },
    { id: 'networking-equipment', name: 'Networking Equipment' },
    { id: 'ict-accessories', name: 'ICT Accessories' }
];

const seedCatalog = {
    products,
    hostingPlans,
    testimonials,
    categories
};

const seedCatalogSummary = {
    products: products.length,
    hostingPlans: hostingPlans.length,
    testimonials: testimonials.length,
    categories: categories.length
};

export {
    seedCatalog,
    seedCatalogSummary
};
