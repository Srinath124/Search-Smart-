const fs = require('node:fs');
const path = require('node:path');

/**
 * Deterministic PRNG (Mulberry32) so dataset generation is 100% reproducible
 * across runs, environments, and benchmark passes.
 */
function createRng(seed = 20261211) {
  let t = seed >>> 0;
  return function nextRandom() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES = [
  'Electronics',
  'Smartphones',
  'Laptops',
  'Fashion',
  'Home Appliances',
  'Accessories',
  'Books',
];

const CATEGORY_IMAGES = {
  Electronics: '/images/categories/electronics.svg',
  Smartphones: '/images/categories/smartphones.svg',
  Laptops: '/images/categories/laptops.svg',
  Fashion: '/images/categories/fashion.svg',
  'Home Appliances': '/images/categories/appliances.svg',
  Accessories: '/images/categories/accessories.svg',
  Books: '/images/categories/books.svg',
};

/**
 * Hand-crafted flagship products placed at the beginning of the catalog so
 * every showcase query and every benchmark dataset size (1k..50k) includes them.
 */
const FLAGSHIP_PRODUCTS = [
  {
    name: 'Apple iPhone 15',
    category: 'Smartphones',
    brand: 'Apple',
    price: 799,
    discount: 10,
    rating: 4.8,
    stock: 42,
    description: '6.1-inch Super Retina XDR display, A16 Bionic chip, 48MP main camera, and USB-C connectivity.',
  },
  {
    name: 'Apple iPhone 16',
    category: 'Smartphones',
    brand: 'Apple',
    price: 899,
    discount: 5,
    rating: 4.9,
    stock: 35,
    description: 'A18 chip with Apple Intelligence support, Camera Control button, and all-day battery life.',
  },
  {
    name: 'Apple MacBook Air',
    category: 'Laptops',
    brand: 'Apple',
    price: 1099,
    discount: 12,
    rating: 4.9,
    stock: 28,
    description: 'Ultra-thin fanless laptop with Apple M3 chip, 13.6-inch Liquid Retina display, and 18-hour battery.',
  },
  {
    name: 'Apple MacBook Pro',
    category: 'Laptops',
    brand: 'Apple',
    price: 1999,
    discount: 8,
    rating: 4.9,
    stock: 19,
    description: 'M4 Pro powerhouse built for developers and creators with Liquid Retina XDR display.',
  },
  {
    name: 'Samsung Galaxy S24',
    category: 'Smartphones',
    brand: 'Samsung',
    price: 799,
    discount: 15,
    rating: 4.7,
    stock: 54,
    description: 'Dynamic AMOLED 2X display with Galaxy AI real-time translation and pro-grade triple camera.',
  },
  {
    name: 'Samsung Galaxy S25',
    category: 'Smartphones',
    brand: 'Samsung',
    price: 899,
    discount: 10,
    rating: 4.8,
    stock: 31,
    description: 'Snapdragon 8 Elite flagship smartphone with titanium frame and next-gen nightography.',
  },
  {
    name: 'OnePlus 13',
    category: 'Smartphones',
    brand: 'OnePlus',
    price: 749,
    discount: 10,
    rating: 4.7,
    stock: 46,
    description: '120Hz ProXDR display, 100W SUPERVOOC fast charging, and Hasselblad tuned camera system.',
  },
  {
    name: 'Dell Inspiron Laptop',
    category: 'Laptops',
    brand: 'Dell',
    price: 699,
    discount: 18,
    rating: 4.5,
    stock: 60,
    description: '15.6-inch FHD anti-glare display, Intel Core i7 processor, 16GB RAM, and 512GB NVMe SSD.',
  },
  {
    name: 'HP Pavilion Laptop',
    category: 'Laptops',
    brand: 'HP',
    price: 729,
    discount: 15,
    rating: 4.6,
    stock: 44,
    description: 'Sleek everyday notebook featuring AMD Ryzen 7, B&O dual speakers, and fast-charge battery.',
  },
  {
    name: 'Sony Wireless Headphones',
    category: 'Accessories',
    brand: 'Sony',
    price: 349,
    discount: 20,
    rating: 4.9,
    stock: 72,
    description: 'Industry-leading active noise cancellation, 30-hour battery life, and multipoint Bluetooth.',
  },
  {
    name: 'Sony WH-1000XM5 Noise Canceling Headphones',
    category: 'Electronics',
    brand: 'Sony',
    price: 399,
    discount: 15,
    rating: 4.9,
    stock: 38,
    description: 'Dual-processor noise cancellation with 8 microphones and crystal-clear hands-free calling.',
  },
  {
    name: 'LG 4K OLED Smart TV 55-Inch',
    category: 'Electronics',
    brand: 'LG',
    price: 1399,
    discount: 22,
    rating: 4.8,
    stock: 16,
    description: 'Self-lit OLED pixels, Dolby Vision IQ, and 120Hz HDMI 2.1 gaming support.',
  },
  {
    name: 'Nike Air Zoom Pegasus 41',
    category: 'Fashion',
    brand: 'Nike',
    price: 139,
    discount: 10,
    rating: 4.6,
    stock: 95,
    description: 'Responsive ReactX foam midsole with dual Air Zoom units for daily road running.',
  },
  {
    name: 'Dyson V15 Detect Cordless Vacuum',
    category: 'Home Appliances',
    brand: 'Dyson',
    price: 749,
    discount: 12,
    rating: 4.8,
    stock: 23,
    description: 'Laser illumination reveals microscopic dust with real-time piezo particle sensor readout.',
  },
  {
    name: 'Clean Code: Agile Software Craftsmanship',
    category: 'Books',
    brand: 'Pearson',
    price: 44,
    discount: 15,
    rating: 4.8,
    stock: 120,
    description: 'Essential handbook on writing readable, maintainable, and testable production software.',
  },
  {
    name: 'Introduction to Algorithms (4th Edition)',
    category: 'Books',
    brand: 'MIT Press',
    price: 89,
    discount: 10,
    rating: 4.9,
    stock: 64,
    description: 'Comprehensive guide covering data structures, graph algorithms, trees, and complexity analysis.',
  },
];

const CATEGORY_BLUEPRINTS = {
  Smartphones: {
    basePrice: [249, 1499],
    brands: {
      Apple: ['iPhone 13', 'iPhone 14', 'iPhone 15', 'iPhone 16', 'iPhone SE'],
      Samsung: ['Galaxy S23', 'Galaxy S24', 'Galaxy S25', 'Galaxy A35', 'Galaxy A55', 'Galaxy Z Flip 6', 'Galaxy Z Fold 6'],
      OnePlus: ['11', '12', '12R', '13', '13R', 'Nord 4', 'Open'],
      Google: ['Pixel 8', 'Pixel 8a', 'Pixel 9', 'Pixel 9 Pro', 'Pixel 9 Fold'],
      Xiaomi: ['14', '14 Ultra', '15', 'Redmi Note 13', 'Redmi Note 14', 'Poco F6', 'Poco X6'],
      Motorola: ['Edge 50', 'Razr 50', 'Moto G85', 'ThinkPhone 25'],
      Nothing: ['Phone (2)', 'Phone (2a)', 'Phone (3)', 'CMF Phone 1'],
      Vivo: ['X100', 'X200', 'V40', 'T3'],
      Oppo: ['Find X7', 'Find X8', 'Reno 12', 'Reno 13'],
      Realme: ['GT 6', 'GT 7 Pro', '13 Pro', 'Narzo 70'],
    },
    variants: ['', 'Pro', 'Pro Max', 'Plus', 'Ultra', 'FE', 'Lite', '5G', 'SE', 'Edition'],
    specs: ['128GB', '256GB', '512GB', '1TB', '8GB/128GB', '12GB/256GB', '16GB/512GB'],
    finishes: ['Midnight Black', 'Titanium Gray', 'Silver', 'Starlight', 'Cobalt Blue', 'Emerald', 'Graphite', 'Desert Gold', 'Porcelain', 'Obsidian'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) featuring high-refresh OLED display, 5G connectivity, and fast charging.`,
  },
  Laptops: {
    basePrice: [449, 2799],
    brands: {
      Apple: ['MacBook Air', 'MacBook Pro'],
      Dell: ['Inspiron', 'XPS', 'Latitude', 'Precision', 'Alienware m16', 'Vostro'],
      HP: ['Pavilion', 'Envy', 'Spectre x360', 'Victus', 'Omen', 'EliteBook'],
      Lenovo: ['ThinkPad X1', 'ThinkPad T14', 'IdeaPad Slim 5', 'Yoga 9i', 'Legion 5', 'LOQ'],
      Asus: ['ZenBook', 'VivoBook', 'ROG Zephyrus', 'TUF Gaming', 'ProArt StudioBook'],
      Acer: ['Aspire', 'Swift Go', 'Predator Helios', 'Nitro V', 'Chromebook Plus'],
      MSI: ['Prestige', 'Stealth', 'Katana', 'Creator Z16', 'Modern'],
      Microsoft: ['Surface Laptop', 'Surface Pro', 'Surface Studio'],
      LG: ['Gram 14', 'Gram 16', 'Gram 17', 'Gram Style'],
      Razer: ['Blade 14', 'Blade 15', 'Blade 16', 'Blade 18'],
    },
    variants: ['13', '14', '15', '16', '17', 'M3', 'M4', 'i5', 'i7', 'i9', 'Ryzen 5', 'Ryzen 7', 'Ultra 7'],
    specs: ['8GB/256GB', '16GB/512GB', '16GB/1TB', '32GB/1TB', '32GB/2TB', '64GB/2TB'],
    finishes: ['Space Black', 'Silver', 'Slate Gray', 'Matte Black', 'Arctic Blue', 'Platinum', 'Carbon', 'Lunar Mist'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} configured with ${spec} storage in ${finish}, engineered for productivity and crisp visuals.`,
  },
  Electronics: {
    basePrice: [79, 2499],
    brands: {
      Sony: ['Bravia OLED TV', 'Alpha Mirrorless Camera', 'HT-A7000 Soundbar', 'SRS Portable Speaker', 'PlayStation Portal'],
      LG: ['OLED Evo TV', 'QNED Smart TV', 'UltraGear Monitor', 'XBOOM Speaker', 'CineBeam Projector'],
      Samsung: ['QLED 4K TV', 'The Frame TV', 'Odyssey Gaming Monitor', 'Q-Series Soundbar', 'Freestyle Projector'],
      Bose: ['Smart Soundbar', 'SoundLink Max', 'Home Speaker', 'QuietComfort Ultra'],
      JBL: ['Charge 5', 'Xtreme 4', 'Bar 1000', 'Flip 6', 'PartyBox 310'],
      Canon: ['EOS R6', 'EOS R8', 'EOS R50', 'PowerShot V10', 'SELPHY Photo Printer'],
      Nikon: ['Z5', 'Z6 III', 'Z8', 'Zfc', 'Coolpix P950'],
      BenQ: ['4K Home Projector', 'PD Designer Monitor', 'ScreenBar Halo', 'Zowie Esports Monitor'],
      Sonos: ['Arc Ultra', 'Beam Gen 2', 'Era 300', 'Sub Mini', 'Move 2'],
      Philips: ['Hue Play Lightbar', 'Ambilight 4K TV', 'Fidelio Soundbar'],
    },
    variants: ['43"', '50"', '55"', '65"', '75"', 'Gen 2', 'Gen 3', 'Pro', 'Studio', 'MK II'],
    specs: ['4K UHD', '120Hz', '144Hz', 'Dolby Atmos', 'Wi-Fi 6', 'HDR10+', 'Bluetooth 5.3'],
    finishes: ['Charcoal', 'Matte Black', 'Titanium', 'Brushed Silver', 'Warm White', 'Graphite'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} with ${spec} support in ${finish}, delivering high-fidelity audio and visual clarity.`,
  },
  Fashion: {
    basePrice: [24, 349],
    brands: {
      Nike: ['Air Max', 'Pegasus Running Shoes', 'Dri-FIT Hoodie', 'Tech Fleece Jacket', 'Court Sneakers'],
      Adidas: ['Ultraboost', 'Stan Smith Sneakers', 'Track Jacket', 'Essentials Polo', 'Terrex Trail Shoes'],
      Puma: ['Velocity Nitro', 'Suede Classic', 'Training Shorts', 'Zip Sweatshirt', 'RS-X Sneakers'],
      "Levi's": ['501 Original Jeans', '511 Slim Jeans', 'Trucker Denim Jacket', 'Relaxed Chino Pants', 'Oxford Shirt'],
      Uniqlo: ['AIRism Tee', 'Ultra Light Down Jacket', 'Merino Wool Sweater', 'Selvedge Denim', 'Linen Shirt'],
      Fossil: ['Chronograph Watch', 'Minimalist Watch', 'Leather Bifold Wallet', 'Messenger Bag', 'Crossbody Tote'],
      'Ray-Ban': ['Wayfarer Sunglasses', 'Aviator Classic', 'Clubmaster Frames', 'Round Metal Sunglasses'],
      'Under Armour': ['Charged Assert Shoes', 'ColdGear Compression Top', 'Storm Windbreaker', 'Hustle Backpack'],
      'Tommy Hilfiger': ['Classic Polo Shirt', 'Quilted Vest', 'Cotton Crewneck', 'Leather Belt'],
      Zara: ['Tailored Blazer', 'Oversized Trench Coat', 'Ribbed Knit Pullover', 'Pleated Trousers'],
    },
    variants: ['Classic', 'Slim Fit', 'Regular Fit', 'Sport', 'Heritage', 'Essential', 'Signature', 'Limited'],
    specs: ['S', 'M', 'L', 'XL', 'UK 8', 'UK 9', 'UK 10', 'One Size'],
    finishes: ['Navy Blue', 'Charcoal', 'Olive Green', 'Sand', 'Jet Black', 'Burgundy', 'Ivory', 'Indigo', 'Crimson'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) crafted with breathable, durable materials for everyday comfort.`,
  },
  'Home Appliances': {
    basePrice: [59, 1899],
    brands: {
      Dyson: ['V15 Detect Vacuum', 'V12 Slim Vacuum', 'Purifier Cool', 'Airwrap Multi-Styler', 'Supersonic Dryer'],
      LG: ['Front Load Washer', 'InstaView Refrigerator', 'Dual Inverter AC', 'NeoChef Microwave', 'PuriCare Air Purifier'],
      Samsung: ['EcoBubble Washing Machine', 'Bespoke Refrigerator', 'Jet 90 Cordless Vacuum', 'Smart Oven', 'WindFree AC'],
      Bosch: ['Serie 6 Dishwasher', 'Serie 8 Washer', 'VitaPower Blender', 'Built-In Induction Hob'],
      Philips: ['Airfryer XXL', 'Espresso LatteGo', 'Steam Generator Iron', '3000i Air Purifier', 'Sonicare Toothbrush'],
      Breville: ['Barista Express', 'Smart Oven Air Fryer', 'Bambino Plus', 'Tea Maker Compact'],
      KitchenAid: ['Artisan Stand Mixer', '5-Speed Hand Mixer', 'Pro Line Toaster', 'Cordless Chopper'],
      Whirlpool: ['Intellifresh Fridge', 'Supreme Care Dryer', 'SteamCare Washer', 'Convection Microwave'],
      Shark: ['Detect Pro Vacuum', 'FlexStyle System', 'NeverChange Air Purifier', 'Steam Mop'],
      Instant: ['Duo Plus Pressure Cooker', 'Vortex Plus Air Fryer', 'Omni Pro Toaster Oven'],
    },
    variants: ['Compact', 'Smart Wi-Fi', 'Pro', 'Eco', 'Turbo', 'Series 5', 'Series 7', 'Digital'],
    specs: ['6L', '7kg', '9kg', '320L', '450L', '1500W', '2000W', 'HEPA H13'],
    finishes: ['Brushed Steel', 'Matte Black', 'Pearl White', 'Champagne', 'Dark Inox', 'Copper'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) built for energy efficiency, quiet operation, and reliable home performance.`,
  },
  Accessories: {
    basePrice: [15, 499],
    brands: {
      Apple: ['AirPods Pro 2', 'AirPods Max', 'MagSafe Charger', 'Magic Keyboard', 'Magic Mouse', 'AirTag 4-Pack'],
      Sony: ['WH-1000XM5 Headphones', 'WF-1000XM5 Earbuds', 'LinkBuds S', 'INZONE H9 Headset'],
      Anker: ['Prime 100W GaN Charger', 'MagGo Power Bank', 'Soundcore Space One', 'USB-C 8-in-1 Hub', '737 PowerCore'],
      Logitech: ['MX Master 3S Mouse', 'MX Keys S Keyboard', 'G Pro X Superlight', 'Brio 4K Webcam', 'Lift Vertical Mouse'],
      Keychron: ['K2 Pro Keyboard', 'Q1 Max Mechanical Keyboard', 'V6 Custom Keyboard', 'K8 Wireless Keyboard'],
      SanDisk: ['Extreme Portable SSD', 'Ultra Dual Drive', 'Extreme PRO SD Card', 'Desk Drive SSD'],
      Samsung: ['T7 Shield SSD', 'T9 Portable SSD', 'Galaxy Buds 3 Pro', 'EVO Plus microSD'],
      Belkin: ['BoostCharge Pro 3-in-1', 'SurgePlus Power Strip', 'Thunderbolt 4 Dock', 'Braided USB-C Cable'],
      Razer: ['DeathAdder V3 Pro', 'BlackWidow V4', 'Viper V3 HyperSpeed', 'Barracuda X Headset'],
      Spigen: ['Ultra Hybrid Case', 'Tough Armor Case', 'GlasTR EZ Fit Protector', 'ArcStation Pro'],
    },
    variants: ['V2', 'Pro', 'Max', 'Wireless', 'Bluetooth', 'USB-C', 'RGB', 'Compact'],
    specs: ['65W', '100W', '140W', '512GB', '1TB', '2TB', '4TB', '2.4GHz', 'ANC'],
    finishes: ['Graphite', 'Matte Black', 'Glacier White', 'Space Gray', 'Midnight', 'Silver', 'Cobalt'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) engineered for seamless compatibility, durability, and fast daily performance.`,
  },
  Books: {
    basePrice: [14, 110],
    brands: {
      "O'Reilly": ['Designing Data-Intensive Applications', 'Learning JavaScript Patterns', 'Distributed Systems Guide', 'Algorithms in Practice', 'Clean Architecture Notes'],
      'MIT Press': ['Introduction to Algorithms', 'Deep Learning Foundations', 'Structure of Computer Programs', 'Computational Complexity'],
      Penguin: ['The Art of Thinking Clearly', 'Modern World History', 'Essays on Science & Logic', 'The Craft of Writing'],
      Manning: ['Grokking Algorithms', 'Node.js in Action', 'React Quickly', 'Data Structures Visualized', 'System Design Interviews'],
      Pragmatic: ['The Pragmatic Programmer', 'Seven Languages in Seven Weeks', 'Release It!', 'Designing APIs'],
      'Oxford Press': ['Discrete Mathematics', 'Probability & Statistics', 'Linear Algebra Explained', 'Philosophy of Mind'],
      HarperCollins: ['Atomic Productivity', 'The Innovation Playbook', 'Creative Problem Solving', 'Foundations of Economics'],
      Bloomsbury: ['Design Systems Handbook', 'Typography & Grid Layouts', 'Modern Digital Interfaces', 'Visual Storytelling'],
    },
    variants: ['1st Edition', '2nd Edition', '3rd Edition', '4th Edition', 'Revised Edition', 'Workbook', 'Pocket Guide', 'Annotated'],
    specs: ['Paperback', 'Hardcover', 'Illustrated', 'Study Guide', 'Collector Print', 'International Ed.'],
    finishes: ['Vol. 1', 'Vol. 2', 'Vol. 3', 'Complete Set', 'Desk Reference', 'Student Copy', 'Deluxe'],
    descTemplate: (brand, model, spec, finish) =>
      `${model} published by ${brand} (${spec}, ${finish}) — clear explanations, worked examples, and exercises.`,
  },
};

/**
 * Generates `count` deterministic, distinct, realistic products.
 *
 * @param {number} count
 * @returns {Array<object>}
 */
function generateProducts(count = 10000) {
  const rand = createRng(20261211);
  const products = [];
  const usedNames = new Set();

  const addProduct = (entry) => {
    const key = entry.name.trim().toLowerCase();
    if (usedNames.has(key)) {
      return false;
    }
    usedNames.add(key);
    products.push({
      id: products.length + 1,
      ...entry,
      image: CATEGORY_IMAGES[entry.category] || '/images/categories/electronics.svg',
    });
    return true;
  };

  // 1. Seed flagship products first
  for (const item of FLAGSHIP_PRODUCTS) {
    if (products.length >= count) {
      break;
    }
    addProduct(item);
  }

  // 2. Build deterministic combinatorial pools per category so every name is realistic & unique
  const categoryList = CATEGORIES;
  const discounts = [0, 0, 5, 10, 12, 15, 18, 20, 25, 30];
  let passIndex = 0;

  // Build ordered candidate tuples per category for deterministic, high-diversity generation
  const categoryIterators = categoryList.map((category) => {
    const bp = CATEGORY_BLUEPRINTS[category];
    const brandEntries = Object.entries(bp.brands);
    const combos = [];

    for (const [brand, models] of brandEntries) {
      for (const model of models) {
        for (const variant of bp.variants) {
          for (const spec of bp.specs) {
            for (const finish of bp.finishes) {
              combos.push({ brand, model, variant, spec, finish });
            }
          }
        }
      }
    }

    // Deterministic Fisher-Yates shuffle per category so brands & models mix naturally
    for (let i = combos.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = combos[i];
      combos[i] = combos[j];
      combos[j] = tmp;
    }

    return { category, bp, combos, cursor: 0 };
  });

  while (products.length < count) {
    let addedInCycle = false;

    for (const iter of categoryIterators) {
      if (products.length >= count) {
        break;
      }

      const { category, bp, combos } = iter;
      if (iter.cursor >= combos.length) {
        // Fallback suffix if count exceeds combinatorial pool (e.g., 50k+ products)
        const base = combos[iter.cursor % combos.length];
        const batchNum = Math.floor(iter.cursor / combos.length) + 1;
        const modelLabel = base.variant ? `${base.model} ${base.variant}` : base.model;
        const name =
          category === 'Books'
            ? `${base.model} (${base.variant}, ${base.spec}, ${base.finish} #${batchNum})`
            : `${base.brand} ${modelLabel} ${base.spec} ${base.finish} Series-${batchNum}`;

        const [minP, maxP] = bp.basePrice;
        const price = Math.round(minP + rand() * (maxP - minP));
        const discount = discounts[Math.floor(rand() * discounts.length)];
        const rating = Number((3.7 + rand() * 1.3).toFixed(1));
        const stock = Math.floor(5 + rand() * 140);

        if (
          addProduct({
            name,
            category,
            brand: base.brand,
            price,
            discount,
            rating: Math.min(5.0, rating),
            stock,
            description: bp.descTemplate(base.brand, modelLabel, base.spec, base.finish),
          })
        ) {
          addedInCycle = true;
        }
        iter.cursor += 1;
        continue;
      }

      const item = combos[iter.cursor];
      iter.cursor += 1;

      const modelLabel = item.variant ? `${item.model} ${item.variant}` : item.model;
      const name =
        category === 'Books'
          ? `${item.model} - ${item.variant} (${item.spec}, ${item.finish})`
          : `${item.brand} ${modelLabel} ${item.spec} ${item.finish}`;

      const [minP, maxP] = bp.basePrice;
      const price = Math.round(minP + rand() * (maxP - minP));
      const discount = discounts[Math.floor(rand() * discounts.length)];
      const rating = Number((3.7 + rand() * 1.3).toFixed(1));
      const stock = Math.floor(5 + rand() * 140);

      if (
        addProduct({
          name,
          category,
          brand: item.brand,
          price,
          discount,
          rating: Math.min(5.0, rating),
          stock,
          description: bp.descTemplate(item.brand, modelLabel, item.spec, item.finish),
        })
      ) {
        addedInCycle = true;
      }
    }

    passIndex += 1;
    if (!addedInCycle && passIndex > 100000) {
      break;
    }
  }

  return products;
}

function writeDefaultDataset() {
  const count = Number(process.argv[2]) || 12000;
  const outputPath = path.join(__dirname, '..', 'data', 'products.json');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const products = generateProducts(count);
  fs.writeFileSync(outputPath, JSON.stringify(products, null, 2), 'utf8');

  const categoryCounts = products.reduce((acc, p) => {
    acc[p.category] = (acc[p.category] || 0) + 1;
    return acc;
  }, {});

  console.log(`Generated ${products.length} distinct products -> ${outputPath}`);
  console.log('Category distribution:', categoryCounts);
}

if (require.main === module) {
  writeDefaultDataset();
}

module.exports = {
  CATEGORIES,
  CATEGORY_IMAGES,
  generateProducts,
};
