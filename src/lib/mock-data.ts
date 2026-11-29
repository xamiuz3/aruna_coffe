import { MenuItem, MenuCategory, TableItem, RawMaterial, RecipeItem, Order, PaymentSettings } from './types';

export const INITIAL_PAYMENT_SETTINGS: PaymentSettings = {
  qris_image_url: 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=00020101021226670016ID.CO.BRI.WWW0118936000020112345678021500000000000000051020002030035802ID5913ARUNA COFFEE6007JAKARTA5405880005802ID6304ABCD',
  qris_merchant_name: 'ARUNA COFFEE & KITCHEN',
  bank_name: 'Bank BRI',
  bank_account_number: '0123-01-000456-53-8',
  bank_account_holder: 'ARUNA COFFEE INDONESIA',
  payment_instructions: 'Silakan scan QRIS BRI Merchant atau transfer bank sesuai total pesanan. Upload bukti transfer atau langsung konfirmasi ke kasir saat pesanan diproses.',
};

export const INITIAL_TABLES: TableItem[] = [
  // Lantai 1 (Area Dekat Bar & Kasir)
  { id: 'tbl-01', table_number: 'Meja 01', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-02', table_number: 'Meja 02', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-03', table_number: 'Meja 03', capacity: 2, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-04', table_number: 'Meja 04', capacity: 6, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-05', table_number: 'Meja 05', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-06', table_number: 'Meja 06', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-07', table_number: 'Meja 07', capacity: 8, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-08', table_number: 'Meja 08', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-09', table_number: 'Meja 09', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-10', table_number: 'Meja 10', capacity: 6, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-11', table_number: 'Meja 11', capacity: 2, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-12', table_number: 'Meja 12', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-13', table_number: 'Meja 13', capacity: 4, status: 'available', floor: 'Lantai 1' },
  { id: 'tbl-14', table_number: 'Meja 14', capacity: 4, status: 'available', floor: 'Lantai 1' },

  // Lantai 2 (Area Tenang & Spacious)
  { id: 'tbl-15', table_number: 'Meja 15', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-16', table_number: 'Meja 16', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-17', table_number: 'Meja 17', capacity: 2, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-18', table_number: 'Meja 18', capacity: 6, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-19', table_number: 'Meja 19', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-20', table_number: 'Meja 20', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-21', table_number: 'Meja 21', capacity: 8, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-22', table_number: 'Meja 22', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-23', table_number: 'Meja 23', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-24', table_number: 'Meja 24', capacity: 6, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-25', table_number: 'Meja 25', capacity: 2, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-26', table_number: 'Meja 26', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-27', table_number: 'Meja 27', capacity: 4, status: 'available', floor: 'Lantai 2' },
  { id: 'tbl-28', table_number: 'Meja 28', capacity: 4, status: 'available', floor: 'Lantai 2' },
];

export const INITIAL_CATEGORIES: MenuCategory[] = [
  { id: 'cat-all', name: 'Semua menu', slug: 'semua', display_order: 0 },
  { id: 'cat-coffee', name: 'Coffee', slug: 'coffee', display_order: 1 },
  { id: 'cat-noncoffee', name: 'Non-coffee', slug: 'non-coffee', display_order: 2 },
  { id: 'cat-main', name: 'Main course', slug: 'main-course', display_order: 3 },
  { id: 'cat-dessert', name: 'Dessert', slug: 'dessert', display_order: 4 },
];

export const INITIAL_RAW_MATERIALS: RawMaterial[] = [
  { id: 'rm-espresso', name: 'Biji Kopi Arabika House Blend', unit: 'gram', current_stock: 3000, minimum_stock: 500 },
  { id: 'rm-freshmilk', name: 'Fresh Milk Pasteurisasi', unit: 'ml', current_stock: 8000, minimum_stock: 1500 },
  { id: 'rm-caramel', name: 'Sirup Salted Caramel', unit: 'ml', current_stock: 2000, minimum_stock: 300 },
  { id: 'rm-matcha', name: 'Matcha Ceremonial Powder', unit: 'gram', current_stock: 150, minimum_stock: 200 },
  { id: 'rm-beras', name: 'Beras Jasmine Organik', unit: 'gram', current_stock: 10000, minimum_stock: 2000 },
  { id: 'rm-telur', name: 'Telur Ayam Omega', unit: 'pcs', current_stock: 18, minimum_stock: 24 },
  { id: 'rm-croissant', name: 'Adonan Croissant Butter', unit: 'pcs', current_stock: 0, minimum_stock: 10 },
  { id: 'rm-mie', name: 'Porsi Mie Basah Homemade', unit: 'porsi', current_stock: 15, minimum_stock: 20 },
  { id: 'rm-cabai', name: 'Cabai Rawit Giling', unit: 'gram', current_stock: 2500, minimum_stock: 500 },
];

export const INITIAL_MENU_ITEMS: MenuItem[] = [
  {
    id: 'menu-aruna-palm-latte',
    category_id: 'cat-coffee',
    name: 'Aruna Palm Latte',
    badge: 'BEST SELLER',
    description: 'Espresso, fresh milk, gula aren',
    price: 28000,
    image_url: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?w=600&auto=format&fit=crop&q=80',
    is_available: true,
    variants: [
      {
        id: 'var-temp-latte',
        menu_item_id: 'menu-aruna-palm-latte',
        group_name: 'Pilihan Suhu',
        is_required: true,
        options: [
          { name: 'Iced (Dingin)', extra_price: 0 },
          { name: 'Hot (Panas)', extra_price: 0 },
        ],
      },
      {
        id: 'var-sweet-latte',
        menu_item_id: 'menu-aruna-palm-latte',
        group_name: 'Level Gula',
        is_required: true,
        options: [
          { name: 'Normal Aren', extra_price: 0 },
          { name: 'Less Sugar (50%)', extra_price: 0 },
        ],
      },
    ],
  },
  {
    id: 'menu-sea-salt-caramel',
    category_id: 'cat-coffee',
    name: 'Sea Salt Caramel',
    badge: 'SIGNATURE',
    description: 'Cold brew, caramel, sea salt cream',
    price: 32000,
    image_url: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?w=600&auto=format&fit=crop&q=80',
    is_available: true,
    variants: [
      {
        id: 'var-temp-caramel',
        menu_item_id: 'menu-sea-salt-caramel',
        group_name: 'Pilihan Suhu',
        is_required: true,
        options: [
          { name: 'Iced (Dingin)', extra_price: 0 },
        ],
      },
    ],
  },
  {
    id: 'menu-matcha-cloud',
    category_id: 'cat-noncoffee',
    name: 'Matcha Cloud',
    badge: 'NEW',
    description: 'Ceremonial matcha, vanilla cloud',
    price: 34000,
    image_url: 'https://images.unsplash.com/photo-1536256263959-770b48d82b0a?w=600&auto=format&fit=crop&q=80',
    is_available: true,
    variants: [
      {
        id: 'var-temp-matcha',
        menu_item_id: 'menu-matcha-cloud',
        group_name: 'Pilihan Suhu',
        is_required: true,
        options: [
          { name: 'Iced (Dingin)', extra_price: 0 },
          { name: 'Hot (Panas)', extra_price: 0 },
        ],
      },
    ],
  },
  {
    id: 'menu-berry-tea',
    category_id: 'cat-noncoffee',
    name: 'Berry Blossom Tea',
    description: 'Seduhan teh artisan bunga rosella, strawberry & mint',
    price: 25000,
    image_url: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-nasgor-aruna',
    category_id: 'cat-main',
    name: 'Nasi Goreng Aruna',
    badge: 'BEST SELLER',
    description: 'Nasi goreng racikan rempah istimewa, telur & kerupuk',
    price: 35000,
    image_url: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-mie-asin',
    category_id: 'cat-main',
    name: 'Mie Aruna Gurih (Asin)',
    description: 'Mie kenyal pedas asin khas dengan taburan ayam cincang dan 2 pangsit goreng renyah.',
    price: 12500,
    image_url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-mie-manis',
    category_id: 'cat-main',
    name: 'Mie Aruna Manis (Kecap)',
    description: 'Mie kenyal bumbu pedas manis kecap istimewa, ayam tabur, dan pangsit renyah.',
    price: 12500,
    image_url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-dimsum-aruna',
    category_id: 'cat-main',
    name: 'Siomay Dimsum Ayam (4 pcs)',
    description: 'Siomay kukus daging ayam gurih lembut disajikan dengan chili oil.',
    price: 18000,
    image_url: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-croissant',
    category_id: 'cat-dessert',
    name: 'Butter Croissant',
    description: 'French butter pastry renyah di luar, lembut berlapis di dalam.',
    price: 24000,
    image_url: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
  {
    id: 'menu-croffle-crunch',
    category_id: 'cat-dessert',
    name: 'Croffle Salted Caramel',
    description: 'Croissant press renyah wangi butter disiram salted caramel & taburan biskuit lotus.',
    price: 26000,
    image_url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600&auto=format&fit=crop&q=80',
    is_available: true,
  },
];

export const INITIAL_RECIPES: RecipeItem[] = [
  // Caramel Cloud
  { id: 'rec-1', menu_item_id: 'menu-caramel-cloud', raw_material_id: 'rm-espresso', quantity_required: 18 }, // 18g kopi
  { id: 'rec-2', menu_item_id: 'menu-caramel-cloud', raw_material_id: 'rm-freshmilk', quantity_required: 150 }, // 150ml susu
  { id: 'rec-3', menu_item_id: 'menu-caramel-cloud', raw_material_id: 'rm-caramel', quantity_required: 20 }, // 20ml sirup
  // Matcha Kyoto
  { id: 'rec-4', menu_item_id: 'menu-matcha-kyoto', raw_material_id: 'rm-matcha', quantity_required: 12 }, // 12g matcha
  { id: 'rec-5', menu_item_id: 'menu-matcha-kyoto', raw_material_id: 'rm-freshmilk', quantity_required: 180 }, // 180ml susu
  // Nasi Goreng Aruna
  { id: 'rec-6', menu_item_id: 'menu-nasgor-aruna', raw_material_id: 'rm-beras', quantity_required: 150 }, // 150g beras
  { id: 'rec-7', menu_item_id: 'menu-nasgor-aruna', raw_material_id: 'rm-telur', quantity_required: 1 }, // 1 butir telur
  // Croissant
  { id: 'rec-8', menu_item_id: 'menu-croissant', raw_material_id: 'rm-croissant', quantity_required: 1 },
  // Mie Pedas Aruna
  { id: 'rec-9', menu_item_id: 'menu-mie-aruna', raw_material_id: 'rm-mie', quantity_required: 1 },
  { id: 'rec-10', menu_item_id: 'menu-mie-aruna', raw_material_id: 'rm-cabai', quantity_required: 15 },
];

export const INITIAL_ORDERS: Order[] = [];
