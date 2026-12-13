const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { normalizeCompact } = require('../algorithms/normalize');

/**
 * Deployed catalog size. 20,000 keeps every one of the 1,278 categories stocked
 * (~15 products each) while cutting the parsed heap footprint by about 82%
 * against the old 110,000-product file. Raise it only when deployment memory allows.
 */
const DEFAULT_PRODUCT_COUNT = 20000;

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

const BASE_CATEGORIES = [
  'Electronics',
  'Smartphones',
  'Laptops',
  'Fashion',
  'Home Appliances',
  'Accessories',
  'Books',
];

const BASE_CATEGORY_IMAGES = {
  Electronics: '/images/categories/electronics.svg',
  Smartphones: '/images/categories/smartphones.svg',
  Laptops: '/images/categories/laptops.svg',
  Fashion: '/images/categories/fashion.svg',
  'Home Appliances': '/images/categories/appliances.svg',
  Accessories: '/images/categories/accessories.svg',
  Books: '/images/categories/books.svg',
};

/**
 * Everyday-necessity departments. Each department supplies a shared brand pool
 * plus packaging/quality variants, and every entry in `categories` becomes its
 * own searchable product category. Together they add 1,278 distinct categories
 * covering groceries, personal care, household goods, health, baby, tools and
 * more, so the catalog reflects what people actually buy every day.
 */
const ESSENTIALS_DEPARTMENTS = [
  {
    department: 'Rice, Grains & Pulses',
    image: '/images/categories/grocery.svg',
    price: [1, 60],
    brands: ['Tata Sampann', 'Aashirvaad', 'Fortune', 'India Gate', 'Saffola', 'Patanjali'],
    forms: ['Classic', 'Premium', 'Organic', 'Value Pack', 'Family Pack'],
    specs: ['500g', '1kg', '2kg', '5kg', '10kg'],
    categories: [
      'Basmati Rice', 'Sona Masoori Rice', 'Brown Rice', 'Jasmine Rice', 'Red Rice',
      'Black Rice', 'Wild Rice', 'Sticky Rice', 'Toor Dal', 'Moong Dal',
      'Chana Dal', 'Masoor Dal', 'Urad Dal', 'Kidney Beans', 'Chickpeas',
      'Black Eyed Peas', 'Pinto Beans', 'White Peas', 'Green Gram', 'Red Lentils',
      'Yellow Lentils', 'Split Pigeon Peas', 'Rolled Oats', 'Steel Cut Oats', 'Quinoa',
      'Pearl Millet', 'Finger Millet', 'Sorghum', 'Buckwheat', 'Bulgur Wheat',
      'Couscous', 'Barley', 'Rye Grain', 'Amaranth', 'Teff Grain',
    ],
  },
  {
    department: 'Flour & Baking Staples',
    image: '/images/categories/grocery.svg',
    price: [1, 30],
    brands: ['Aashirvaad', 'Pillsbury', 'Nature Fresh', "Bob's Red Mill", 'Weikfield', 'Patanjali'],
    forms: ['Classic', 'Premium', 'Organic', 'Value Pack', 'Family Pack'],
    specs: ['500g', '1kg', '2kg', '5kg', '10kg'],
    categories: [
      'Wheat Flour', 'Whole Wheat Flour', 'Multigrain Flour', 'Maize Flour', 'Gram Flour',
      'Rice Flour', 'Semolina', 'Almond Flour', 'Coconut Flour', 'Oat Flour',
      'Ragi Flour', 'Tapioca Flour', 'Cornstarch', 'Baking Powder', 'Baking Soda',
      'Active Dry Yeast', 'Instant Yeast', 'Cocoa Powder', 'Vanilla Essence', 'Gelatin Powder',
      'Agar Agar', 'Bread Crumbs', 'Custard Powder', 'Cake Gel', 'Food Colour Set',
    ],
  },
  {
    department: 'Cooking Oils',
    image: '/images/categories/grocery.svg',
    price: [3, 40],
    brands: ['Fortune', 'Saffola', 'Sundrop', 'Borges', 'Dabur', 'Parachute'],
    forms: ['Classic', 'Premium', 'Organic', 'Cold Pressed', 'Value Pack'],
    specs: ['500ml', '1L', '2L', '5L', '15L'],
    categories: [
      'Sunflower Oil', 'Mustard Oil', 'Coconut Oil', 'Olive Oil', 'Groundnut Oil',
      'Sesame Oil', 'Canola Oil', 'Rice Bran Oil', 'Palm Oil', 'Avocado Oil',
    ],
  },
  {
    department: 'Fats & Spreads',
    image: '/images/categories/grocery.svg',
    price: [2, 30],
    brands: ['Amul', 'Britannia', 'Nutralite', 'Dalda', 'Gowardhan', 'Patanjali'],
    forms: ['Classic', 'Premium', 'Organic', 'Salted', 'Value Pack'],
    specs: ['100g', '250g', '500g', '1kg', '2kg'],
    categories: [
      'Ghee', 'Butter', 'Margarine', 'Shortening', 'Cooking Spray',
    ],
  },
  {
    department: 'Spices & Seasonings',
    image: '/images/categories/grocery.svg',
    price: [1, 25],
    brands: ['MDH', 'Everest', 'Tata Sampann', 'Catch', 'Badshah', 'Patanjali'],
    forms: ['Classic', 'Premium', 'Organic', 'Whole', 'Value Pack'],
    specs: ['50g', '100g', '250g', '500g', '1kg'],
    categories: [
      'Salt', 'Rock Salt', 'Black Salt', 'Turmeric Powder', 'Red Chilli Powder',
      'Coriander Powder', 'Cumin Powder', 'Garam Masala', 'Curry Powder', 'Black Pepper',
      'White Pepper', 'Cardamom', 'Cloves', 'Cinnamon', 'Bay Leaves',
      'Mustard Seeds', 'Cumin Seeds', 'Fennel Seeds', 'Fenugreek Seeds', 'Asafoetida',
      'Dried Red Chillies', 'Ginger Powder', 'Garlic Powder', 'Onion Powder', 'Paprika',
      'Oregano', 'Thyme', 'Rosemary', 'Dried Basil', 'Saffron',
    ],
  },
  {
    department: 'Sweeteners & Condiments',
    image: '/images/categories/grocery.svg',
    price: [2, 30],
    brands: ['Madhur', 'Dabur', 'Kissan', 'Del Monte', 'Weikfield', 'Wingreens'],
    forms: ['Classic', 'Premium', 'Organic', 'No Added Sugar', 'Value Pack'],
    specs: ['250g', '500g', '1kg', '2kg', '5kg'],
    categories: [
      'White Sugar', 'Brown Sugar', 'Powdered Sugar', 'Jaggery', 'Honey',
      'Maple Syrup', 'Date Syrup', 'Golden Syrup', 'Ketchup', 'Mayonnaise',
      'Mustard Sauce', 'Hot Sauce', 'Soy Sauce', 'Chilli Sauce', 'Tamarind Paste',
      'Vinegar', 'Apple Cider Vinegar', 'Lemon Juice', 'Mango Pickle', 'Chilli Pickle',
      'Mixed Pickle', 'Olive Tapenade', 'Peanut Chutney', 'Sesame Paste', 'Pesto Sauce',
    ],
  },
  {
    department: 'Fresh Vegetables',
    image: '/images/categories/produce.svg',
    price: [2, 25],
    brands: ['Fresh Farms', 'Green Basket', 'Organic Valley', 'Local Harvest', 'Earthbound', 'Farm Fresh'],
    forms: ['Fresh', 'Farm Fresh', 'Organic', 'Locally Sourced', 'Value Pack'],
    specs: ['250g', '500g', '1kg', '2kg', '5kg'],
    categories: [
      'Tomatoes', 'Onions', 'Potatoes', 'Garlic', 'Ginger',
      'Green Chillies', 'Bell Peppers', 'Carrots', 'Cabbage', 'Cauliflower',
      'Broccoli', 'Spinach', 'Kale', 'Lettuce', 'Cucumber',
      'Zucchini', 'Eggplant', 'Okra', 'Green Beans', 'Green Peas',
      'Sweet Corn', 'Sweet Potatoes', 'Pumpkin', 'Radish', 'Beetroot',
      'Turnip', 'Bottle Gourd', 'Bitter Gourd', 'Ridge Gourd', 'Mushrooms',
    ],
  },
  {
    department: 'Fresh Fruits',
    image: '/images/categories/produce.svg',
    price: [3, 30],
    brands: ['Fresh Farms', 'Green Basket', 'Organic Valley', 'Local Harvest', 'Farm Fresh', "Nature's Basket"],
    forms: ['Fresh', 'Farm Fresh', 'Organic', 'Locally Sourced', 'Value Pack'],
    specs: ['250g', '500g', '1kg', '2kg', '5kg'],
    categories: [
      'Bananas', 'Apples', 'Oranges', 'Lemons', 'Limes',
      'Grapes', 'Strawberries', 'Blueberries', 'Raspberries', 'Mangoes',
      'Pineapples', 'Papayas', 'Watermelons', 'Muskmelons', 'Pomegranates',
      'Guavas', 'Kiwis', 'Peaches', 'Pears', 'Plums',
      'Cherries', 'Avocados', 'Coconuts', 'Apricots', 'Dragon Fruit',
    ],
  },
  {
    department: 'Dairy & Chilled',
    image: '/images/categories/dairy.svg',
    price: [1, 25],
    brands: ['Amul', 'Mother Dairy', 'Britannia', 'Nestle', 'Epigamia', 'Danone'],
    forms: ['Classic', 'Premium', 'Organic', 'Lactose Free', 'Family Pack'],
    specs: ['200ml', '500ml', '1L', '2L', '500g'],
    categories: [
      'Whole Milk', 'Toned Milk', 'Skimmed Milk', 'Almond Milk', 'Soy Milk',
      'Oat Milk', 'Greek Yogurt', 'Curd', 'Buttermilk', 'Cottage Cheese',
      'Paneer', 'Mozzarella Cheese', 'Cheddar Cheese', 'Parmesan Cheese', 'Cream Cheese',
      'Fresh Cream', 'Sour Cream', 'Condensed Milk', 'Evaporated Milk', 'Probiotic Drink',
      'Kefir', 'Custard', 'Chocolate Mousse', 'Cheesecake Mix', 'Hummus',
      'Salsa', 'Fresh Pasta', 'Ravioli', 'Pizza Base', 'Puff Pastry',
    ],
  },
  {
    department: 'Eggs & Plant Proteins',
    image: '/images/categories/dairy.svg',
    price: [3, 20],
    brands: ['Eggoz', 'Farm Fresh', 'Plant Power', 'Tofu House', 'Green Protein', 'Daily Good'],
    forms: ['Classic', 'Free Range', 'Organic', 'High Protein', 'Value Pack'],
    specs: ['6-Pack', '12-Pack', '250g', '500g', '1kg'],
    categories: [
      'Free Range Eggs', 'Brown Eggs', 'Duck Eggs', 'Quail Eggs', 'Tofu',
      'Tempeh', 'Seitan', 'Plant Protein Nuggets',
    ],
  },
  {
    department: 'Meat, Poultry & Seafood',
    image: '/images/categories/meat.svg',
    price: [3, 40],
    brands: ['Fresh Catch', 'Licious', 'Tender Cuts', 'Farm Fresh', 'Meat Mart', 'Ocean Fresh'],
    forms: ['Fresh', 'Frozen', 'Skinless', 'Boneless', 'Family Pack'],
    specs: ['250g', '500g', '1kg', '2kg', '5kg'],
    categories: [
      'Chicken Breast', 'Chicken Thighs', 'Whole Chicken', 'Chicken Wings', 'Chicken Drumsticks',
      'Chicken Mince', 'Turkey Breast', 'Duck Breast', 'Lamb Chops', 'Lamb Mince',
      'Lamb Leg', 'Beef Steak', 'Beef Mince', 'Beef Ribs', 'Pork Chops',
      'Pork Belly', 'Bacon Strips', 'Sausages', 'Ham Slices', 'Salmon Fillet',
      'Tuna Steak', 'Tilapia Fillet', 'Cod Fillet', 'Prawns', 'Shrimp',
      'Crab Meat', 'Squid Rings', 'Mussels', 'Clams', 'Fish Fingers',
    ],
  },
  {
    department: 'Bakery & Breakfast',
    image: '/images/categories/bakery.svg',
    price: [1, 20],
    brands: ['Britannia', 'Modern', 'Harvest Gold', 'Bakers Club', 'Warburtons', 'Elite'],
    forms: ['Classic', 'Whole Grain', 'Sugar Free', 'Family Pack', 'Value Pack'],
    specs: ['250g', '400g', '500g', '1kg', 'Pack of 6'],
    categories: [
      'White Bread', 'Whole Wheat Bread', 'Multigrain Bread', 'Sourdough Bread', 'Rye Bread',
      'Baguette', 'Croissant', 'Bagel', 'English Muffin', 'Burger Buns',
      'Hot Dog Buns', 'Tortillas', 'Pita Bread', 'Naan', 'Dinner Rolls',
      'Cornflakes', 'Wheat Flakes', 'Chocolate Cereal', 'Granola', 'Muesli',
      'Instant Oatmeal', 'Pancake Mix', 'Waffle Mix', 'Cake Mix', 'Peanut Butter',
      'Almond Butter', 'Fruit Jam', 'Marmalade', 'Chocolate Spread', 'Honey Spread',
      'Breakfast Bars', 'Protein Bars', 'Frozen Waffles', 'Pancakes', 'Doughnuts',
      'Muffins', 'Scones', 'Crumpets', 'Flatbread', 'Breadsticks',
      'Crackers', 'Rusks', 'Toaster Pastries', 'Bagel Chips', 'Breakfast Biscuits',
    ],
  },
  {
    department: 'Snacks & Namkeen',
    image: '/images/categories/snacks.svg',
    price: [1, 20],
    brands: ["Lay's", "Haldiram's", 'Bingo', 'Kurkure', 'Cadbury', 'Nestle'],
    forms: ['Classic', 'Roasted', 'Salted', 'Family Pack', 'Party Pack'],
    specs: ['50g', '100g', '200g', '500g', '1kg'],
    categories: [
      'Potato Chips', 'Tortilla Chips', 'Corn Chips', 'Pretzels', 'Popcorn',
      'Salted Peanuts', 'Roasted Almonds', 'Cashews', 'Pistachios', 'Walnuts',
      'Mixed Nuts', 'Trail Mix', 'Raisins', 'Dried Apricots', 'Dried Cranberries',
      'Dates', 'Figs', 'Dark Chocolate', 'Milk Chocolate', 'White Chocolate',
      'Chocolate Truffles', 'Cookies', 'Cream Biscuits', 'Digestive Biscuits', 'Wafer Rolls',
      'Candy Drops', 'Chewing Gum', 'Marshmallows', 'Granola Bars', 'Rice Cakes',
      'Instant Noodles', 'Sev Bhujia', 'Aloo Bhujia', 'Banana Chips', 'Mathri',
    ],
  },
  {
    department: 'Tea, Coffee & Beverages',
    image: '/images/categories/beverages.svg',
    price: [2, 40],
    brands: ['Tata Tea', 'Bru', 'Nescafe', 'Lipton', 'Tetley', 'Starbucks'],
    forms: ['Classic', 'Premium', 'Decaf', 'Instant', 'Family Pack'],
    specs: ['100g', '250g', '500g', '1kg', 'Pack of 20'],
    categories: [
      'Black Tea', 'Green Tea', 'Herbal Tea', 'White Tea', 'Oolong Tea',
      'Masala Chai', 'Ground Coffee', 'Coffee Beans', 'Instant Coffee', 'Cold Brew Concentrate',
      'Drinking Chocolate', 'Hot Chocolate Mix', 'Milkshake Mix', 'Smoothie Mix', 'Iced Tea Mix',
      'Lemonade Mix', 'Energy Drink Mix', 'Sports Drink Mix', 'Lassi Mix', 'Buttermilk Mix',
    ],
  },
  {
    department: 'Bottled Water & Juices',
    image: '/images/categories/beverages.svg',
    price: [1, 15],
    brands: ['Bisleri', 'Kinley', 'Tropicana', 'Real', 'Minute Maid', 'Paper Boat'],
    forms: ['Classic', 'Chilled', 'No Added Sugar', 'Family Pack', 'Value Pack'],
    specs: ['250ml', '500ml', '1L', '2L', 'Pack of 6'],
    categories: [
      'Mineral Water', 'Spring Water', 'Distilled Water', 'Alkaline Water', 'Orange Juice',
      'Apple Juice', 'Mango Juice', 'Cranberry Juice', 'Pomegranate Juice', 'Grape Juice',
      'Tomato Juice', 'Pineapple Juice', 'Mixed Fruit Juice', 'Lemon Iced Tea', 'Aloe Vera Drink',
      'Coconut Water', 'Soda', 'Sparkling Water', 'Tonic Water', 'Ginger Ale',
    ],
  },
  {
    department: 'Personal Care & Bath',
    image: '/images/categories/personal-care.svg',
    price: [2, 40],
    brands: ['Dove', 'Nivea', 'Colgate', 'Dettol', 'Pears', 'Himalaya'],
    forms: ['Classic', 'Sensitive', 'Herbal', 'Travel Pack', 'Family Pack'],
    specs: ['100ml', '200ml', '400ml', 'Pack of 2', 'Pack of 3'],
    categories: [
      'Bath Soap', 'Body Wash', 'Shampoo', 'Conditioner', 'Hair Oil',
      'Hair Serum', 'Hair Mask', 'Hair Gel', 'Deodorant', 'Antiperspirant',
      'Body Lotion', 'Moisturizer', 'Face Wash', 'Face Scrub', 'Toner',
      'Sunscreen', 'After Sun Gel', 'Shaving Cream', 'Shaving Gel', 'Razor Blades',
      'Aftershave', 'Toothpaste', 'Toothbrush', 'Mouthwash', 'Dental Floss',
      'Tongue Cleaner', 'Hand Wash', 'Hand Sanitizer', 'Sanitary Pads', 'Tampons',
      'Menstrual Cups', 'Cotton Buds', 'Cotton Pads', 'Tissues', 'Toilet Paper',
      'Wet Wipes', 'Baby Wipes', 'Bath Sponge', 'Loofah', 'Talcum Powder',
    ],
  },
  {
    department: 'Oral & Hair Care',
    image: '/images/categories/personal-care.svg',
    price: [3, 150],
    brands: ['Philips', 'Braun', 'Oral-B', 'Wahl', 'Bombay Shaving', 'Syska'],
    forms: ['Classic', 'Sensitive', 'Herbal', 'Travel Pack', 'Family Pack'],
    specs: ['Standard', 'Compact', 'Large', 'Pack of 2', 'Pack of 3'],
    categories: [
      'Electric Toothbrush', 'Toothbrush Heads', 'Whitening Strips', 'Interdental Brush', 'Water Flosser',
      'Denture Cleaner', 'Lip Balm', 'Lip Scrub', 'Nail Clippers', 'Nail File',
      'Tweezers', 'Hair Scissors', 'Beard Trimmer', 'Electric Shaver', 'Epilator',
      'Comb', 'Hair Brush', 'Round Brush', 'Hair Dryer', 'Hair Straightener',
      'Curling Iron', 'Hair Rollers', 'Hair Pins', 'Hair Ties', 'Headband',
      'Shower Cap', 'Beard Oil', 'Beard Balm', 'Moustache Wax', 'Hair Wax',
    ],
  },
  {
    department: 'Skin Care & Cosmetics',
    image: '/images/categories/personal-care.svg',
    price: [3, 80],
    brands: ['Garnier', 'Lakme', 'Maybelline', "L'Oreal", 'Mamaearth', 'The Body Shop'],
    forms: ['Classic', 'Sensitive', 'Herbal', 'Travel Pack', 'Family Pack'],
    specs: ['Standard', 'Compact', 'Large', 'Pack of 2', 'Pack of 3'],
    categories: [
      'Face Mask', 'Sheet Mask', 'Eye Cream', 'Night Cream', 'Day Cream',
      'Serum', 'Facial Oil', 'Micellar Water', 'Makeup Remover', 'Foundation',
      'Concealer', 'Compact Powder', 'Blush', 'Bronzer', 'Makeup Highlighter',
      'Mascara', 'Eyeliner', 'Eyeshadow Palette', 'Lipstick', 'Lip Gloss',
      'Lip Liner', 'Nail Polish', 'Nail Polish Remover', 'Perfume', 'Body Mist',
      'Body Scrub', 'Foot Cream', 'Hand Cream', 'Cuticle Oil', 'Kojic Cream',
      'Aloe Vera Gel', 'Rose Water', 'Ubtan Pack', 'Clay Mask', 'Peel Off Mask',
      'Makeup Sponge', 'Makeup Brush Set', 'Eyelash Curler', 'False Lashes', 'Makeup Pouch',
    ],
  },
  {
    department: 'Health & Wellness',
    image: '/images/categories/health.svg',
    price: [3, 90],
    brands: ['Himalaya', 'Dabur', 'Revital', 'Optimum Nutrition', 'HealthKart', 'Zandu'],
    forms: ['Classic', 'Advanced', 'Daily', 'Family Pack', 'Value Pack'],
    specs: ['Standard', 'Large', 'Pack of 2', 'Pack of 3', 'Family Pack'],
    categories: [
      'Multivitamins', 'Vitamin C Tablets', 'Vitamin D Capsules', 'Vitamin B12 Tablets', 'Iron Supplements',
      'Calcium Tablets', 'Zinc Supplements', 'Omega 3 Capsules', 'Probiotic Capsules', 'Magnesium Tablets',
      'Folic Acid Tablets', 'Biotin Tablets', 'Herbal Immunity Syrup', 'Cough Syrup', 'Cold Relief Tablets',
      'Pain Relief Spray', 'Pain Relief Gel', 'Antiseptic Liquid', 'Antiseptic Cream', 'Bandages',
      'Adhesive Bandages', 'Gauze Pads', 'Medical Tape', 'Cotton Roll', 'Digital Thermometer',
      'Blood Pressure Monitor', 'Pulse Oximeter', 'Glucometer', 'Glucose Test Strips', 'Heating Pad',
      'Ice Pack', 'Hot Water Bag', 'Surgical Face Masks', 'N95 Masks', 'Latex Gloves',
      'First Aid Kit', 'Eye Drops', 'Nasal Spray', 'Ear Drops', 'Antacid Tablets',
      'Digestive Enzymes', 'Motion Sickness Tablets', 'Allergy Relief Tablets', 'Sleep Support Tablets', 'Herbal Tea Blend',
      'Massage Oil', 'Muscle Balm', 'Vapor Rub', 'Foot Care Kit', 'Wound Cleanser',
      'Sterile Dressings', 'Crepe Bandage', 'Instant Cold Compress', 'Rehydration Salts', 'Herbal Cough Drops',
    ],
  },
  {
    department: 'Baby & Kids Care',
    image: '/images/categories/baby.svg',
    price: [5, 120],
    brands: ['Pampers', 'Huggies', "Johnson's", 'MamyPoko', 'Sebamed', 'Chicco'],
    forms: ['Newborn', 'Infant', 'Toddler', 'Sensitive', 'Family Pack'],
    specs: ['Small', 'Medium', 'Large', 'Pack of 2', 'Pack of 3'],
    categories: [
      'Baby Diapers', 'Diaper Pants', 'Cloth Diapers', 'Diaper Rash Cream', 'Baby Powder',
      'Baby Shampoo', 'Baby Body Wash', 'Baby Lotion', 'Baby Oil', 'Baby Massage Oil',
      'Baby Soap', 'Baby Toothpaste', 'Baby Toothbrush', 'Baby Bottle', 'Bottle Nipples',
      'Sippy Cup', 'Breast Milk Storage Bags', 'Breast Pump', 'Nursing Pads', 'Baby Bibs',
      'Baby Bodysuit', 'Baby Sleepsuit', 'Baby Blanket', 'Baby Towel', 'Baby Mittens',
      'Baby Socks', 'Baby Cap', 'Baby Shoes', 'Baby Carrier', 'Stroller',
      'High Chair', 'Crib Sheet', 'Cradle Mattress', 'Baby Monitor', 'Pacifier',
      'Teething Ring', 'Baby Rattle', 'Soft Building Blocks', 'Kids Storybook', 'Kids Puzzle',
      'Kids Coloring Book', 'Kids Water Bottle', 'Kids Lunch Box', 'Kids Backpack', 'Baby Nail Clipper',
    ],
  },
  {
    department: 'Household Cleaning',
    image: '/images/categories/cleaning.svg',
    price: [1, 30],
    brands: ['Surf Excel', 'Ariel', 'Vim', 'Harpic', 'Lizol', 'Colin'],
    forms: ['Classic', 'Lemon', 'Lavender', 'Refill', 'Family Pack'],
    specs: ['500ml', '1L', '2L', '5L', 'Pack of 2'],
    categories: [
      'Laundry Detergent', 'Laundry Pods', 'Fabric Softener', 'Bleach', 'Stain Remover',
      'Dish Soap', 'Dishwasher Tablets', 'Dishwasher Salt', 'Glass Cleaner', 'Floor Cleaner',
      'Bathroom Cleaner', 'Toilet Cleaner', 'Kitchen Cleaner', 'Surface Disinfectant', 'Disinfectant Spray',
      'Drain Cleaner', 'Oven Cleaner', 'Scrub Pad', 'Sponge Cloth', 'Microfiber Cloth',
      'Mop Head', 'Broom', 'Dustpan', 'Trash Bags', 'Compost Bags',
      'Garbage Bags', 'Aluminum Foil', 'Cling Film', 'Parchment Paper', 'Paper Towels',
      'Napkins', 'Vacuum Bags', 'Vacuum Filters', 'Lint Roller', 'Air Freshener',
      'Room Spray', 'Diffuser Refill', 'Scented Candles', 'Incense Sticks', 'Reed Diffuser',
      'Shoe Polish', 'Leather Cleaner', 'Furniture Polish', 'Wood Cleaner', 'Rust Remover',
      'Limescale Remover', 'Upholstery Cleaner', 'Carpet Cleaner',
    ],
  },
  {
    department: 'Kitchen & Dining',
    image: '/images/categories/kitchen.svg',
    price: [5, 200],
    brands: ['Prestige', 'Hawkins', 'Pigeon', 'Cello', 'Wonderchef', 'Milton'],
    forms: ['Classic', 'Non-Stick', 'Stainless Steel', 'Gift Set', 'Family Pack'],
    specs: ['Small', 'Medium', 'Large', 'Pack of 2', 'Pack of 4'],
    categories: [
      'Frying Pan', 'Sauce Pan', 'Stock Pot', 'Pressure Cooker', 'Kadai',
      'Wok', 'Baking Tray', 'Cake Tin', 'Loaf Pan', 'Muffin Tray',
      'Mixing Bowl', 'Measuring Cups', 'Measuring Spoons', 'Kitchen Scale', 'Chopping Board',
      'Chef Knife', 'Bread Knife', 'Paring Knife', 'Kitchen Scissors', 'Peeler',
      'Grater', 'Whisk', 'Spatula', 'Ladle', 'Serving Spoon',
      'Tong', 'Rolling Pin', 'Strainer', 'Colander', 'Funnel',
      'Fridge Container', 'Lunch Box', 'Water Bottle', 'Thermos Flask', 'Coffee Mug',
      'Tea Cup', 'Dinner Plate', 'Side Plate', 'Bowl Set', 'Glass Tumbler',
      'Cutlery Set', 'Fork', 'Spoon', 'Knife Set', 'Chopsticks',
      'Placemat', 'Table Runner', 'Napkin Holder', 'Dish Rack', 'Sink Caddy',
      'Soap Dispenser', 'Waste Bin', 'Food Storage Bag', 'Ice Cube Tray', 'Roti Maker',
    ],
  },
  {
    department: 'Home Furnishings & Bedding',
    image: '/images/categories/home.svg',
    price: [10, 150],
    brands: ['Bombay Dyeing', 'Spaces', 'Wakefit', "D'Decor", 'Trident', 'Solimo'],
    forms: ['Classic', 'Premium', 'Cotton', 'Standard', 'Value Pack'],
    specs: ['Single', 'Double', 'Standard', 'Pack of 2', 'Pack of 4'],
    categories: [
      'Bed Sheet', 'Fitted Sheet', 'Pillow Cover', 'Duvet Cover', 'Comforter',
      'Quilt', 'Blanket', 'Throw Blanket', 'Mattress Protector', 'Pillow',
      'Memory Foam Pillow', 'Cushion Cover', 'Cushion Insert', 'Sofa Cover', 'Chair Pad',
      'Table Cover', 'Curtains', 'Blackout Curtains', 'Sheer Curtains', 'Curtain Rod',
      'Curtain Hooks', 'Door Mat', 'Bath Mat', 'Shower Curtain', 'Towel Set',
      'Bath Towel', 'Hand Towel', 'Face Towel', 'Kitchen Towel', 'Beach Towel',
      'Laundry Basket', 'Storage Bin', 'Wardrobe Organizer', 'Shoe Rack', 'Hanger Set',
      'Clothesline', 'Ironing Board Cover', 'Table Lamp Shade', 'Floor Lamp Shade', 'Wall Clock',
      'Photo Frame', 'Mirror', 'Vase', 'Artificial Plant', 'Wall Art',
      'Wall Shelf', 'Magazine Holder', 'Tissue Box Cover', 'Coaster Set', 'Ironing Mat',
    ],
  },
  {
    department: 'Furniture & Storage',
    image: '/images/categories/furniture.svg',
    price: [40, 900],
    brands: ['Nilkamal', 'Wakefit', 'IKEA', 'Godrej Interio', 'Pepperfry', 'Durian'],
    forms: ['Classic', 'Premium', 'Compact', 'Modular', 'Heavy Duty'],
    specs: ['Single', 'Double', 'Small', 'Medium', 'Large'],
    categories: [
      'Single Bed', 'Double Bed', 'Bunk Bed', 'Bed Frame', 'Mattress',
      'Sofa', 'Loveseat', 'Armchair', 'Recliner', 'Coffee Table',
      'Side Table', 'Dining Table', 'Dining Chair', 'Bar Stool', 'Study Desk',
      'Office Chair', 'Bookshelf', 'Shoe Cabinet', 'TV Stand', 'Wardrobe',
      'Chest of Drawers', 'Nightstand', 'Dresser', 'Console Table', 'Folding Table',
      'Folding Chair', 'Bean Bag', 'Pouf', 'Bench', 'Storage Ottoman',
      'Wall Cabinet', 'Kitchen Trolley', 'Utility Cart', 'Laundry Hamper', 'Storage Box',
      'Under Bed Storage', 'Drawer Divider', 'Closet Organizer', 'Garment Rack', 'Coat Rack',
      'Umbrella Stand', 'Key Holder', 'Shoe Bench', 'Room Divider', 'Pet Bed Frame',
    ],
  },
  {
    department: 'Clothing & Apparel',
    image: '/images/categories/clothing.svg',
    price: [8, 150],
    brands: ["Levi's", 'H&M', 'Zara', 'Uniqlo', 'Gap', 'Allen Solly'],
    forms: ['Classic Fit', 'Slim Fit', 'Regular Fit', 'Relaxed Fit', 'Premium'],
    specs: ['XS', 'S', 'M', 'L', 'XL'],
    categories: [
      'Cotton T-Shirt', 'Polo Shirt', 'Formal Shirt', 'Casual Shirt', 'Flannel Shirt',
      'Denim Shirt', 'Hoodie', 'Sweatshirt', 'Cardigan', 'Pullover Sweater',
      'Tank Top', 'Camisole', 'Blouse', 'Kurti', 'Saree',
      'Salwar Suit', 'Lehenga', 'Dress', 'Maxi Dress', 'Skirt',
      'Jeans', 'Chinos', 'Cargo Pants', 'Track Pants', 'Leggings',
      'Shorts', 'Joggers', 'Pajama Set', 'Nightgown', 'Bathrobe',
      'Raincoat', 'Winter Jacket', 'Puffer Jacket', 'Denim Jacket', 'Blazer',
      'Suit', 'Waistcoat', 'Trench Coat', 'Windbreaker', 'Sports Jersey',
      'Yoga Pants', 'Sports Bra', 'Compression Tights', 'Swim Shorts', 'Swimsuit',
      'Socks', 'Ankle Socks', 'Stockings', 'Belt', 'Tie',
      'Bow Tie', 'Scarf', 'Shawl', 'Gloves', 'Beanie',
      'Cap', 'Sun Hat', 'Sunglasses', 'Watch', 'Wallet',
    ],
  },
  {
    department: 'Footwear',
    image: '/images/categories/footwear.svg',
    price: [15, 200],
    brands: ['Nike', 'Adidas', 'Puma', 'Bata', 'Skechers', 'Woodland'],
    forms: ['Classic', 'Sport', 'Casual', 'Formal', 'Premium'],
    specs: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'],
    categories: [
      'Running Shoes', 'Walking Shoes', 'Training Shoes', 'Basketball Shoes', 'Football Boots',
      'Tennis Shoes', 'Hiking Boots', 'Work Boots', 'Rain Boots', 'Chelsea Boots',
      'Ankle Boots', 'Leather Shoes', 'Oxford Shoes', 'Derby Shoes', 'Loafers',
      'Moccasins', 'Sandals', 'Slides', 'Flip Flops', 'Slippers',
      'House Shoes', 'Ballet Flats', 'Heels', 'Wedges', 'Espadrilles',
      'Canvas Sneakers', 'Slip-On Sneakers', 'Skate Shoes', 'School Shoes', 'Safety Shoes',
    ],
  },
  {
    department: 'Tools, Hardware & DIY',
    image: '/images/categories/tools.svg',
    price: [5, 250],
    brands: ['Bosch', 'Stanley', 'Makita', 'Black+Decker', 'Taparia', 'Godrej'],
    forms: ['Classic', 'Professional', 'Heavy Duty', 'Compact', 'Pro Kit'],
    specs: ['Small', 'Medium', 'Large', 'Pack of 2', 'Pack of 4'],
    categories: [
      'Hammer', 'Claw Hammer', 'Rubber Mallet', 'Screwdriver Set', 'Precision Screwdriver Set',
      'Allen Key Set', 'Adjustable Wrench', 'Pipe Wrench', 'Pliers', 'Long Nose Pliers',
      'Wire Stripper', 'Utility Knife', 'Hacksaw', 'Hand Saw', 'Circular Saw',
      'Jigsaw', 'Drill Machine', 'Drill Bit Set', 'Screw Set', 'Nail Set',
      'Wall Plug Set', 'Measuring Tape', 'Spirit Level', 'Stud Finder', 'Paint Brush',
      'Paint Roller', 'Paint Tray', 'Sandpaper', 'Wood Filler', 'Caulking Gun',
      'Silicone Sealant', 'Super Glue', 'Wood Glue', 'Duct Tape', 'Electrical Tape',
      'Masking Tape', 'Extension Cord', 'Power Strip', 'Voltage Tester', 'Cable Ties',
      'Padlock', 'Door Handle', 'Door Hinge', 'Door Stopper', 'Cabinet Knob',
      'Hanging Hook', 'Ladder', 'Tool Box', 'Welding Helmet', 'Work Gloves',
      'Ear Plugs', 'Disposable Gloves',
    ],
  },
  {
    department: 'Garden & Outdoor',
    image: '/images/categories/garden.svg',
    price: [5, 200],
    brands: ['Fiskars', 'Gardena', 'Greenkraft', 'TrustBasket', 'Ugaoo', 'Bosmere'],
    forms: ['Classic', 'Premium', 'Compact', 'Heavy Duty', 'Starter Kit'],
    specs: ['Small', 'Medium', 'Large', 'Pack of 2', 'Pack of 4'],
    categories: [
      'Garden Trowel', 'Hand Fork', 'Pruning Shears', 'Hedge Shears', 'Garden Scissors',
      'Lopping Shears', 'Garden Hoe', 'Rake', 'Spade', 'Shovel',
      'Wheelbarrow', 'Watering Can', 'Garden Hose', 'Hose Reel', 'Spray Nozzle',
      'Sprinkler', 'Drip Irrigation Kit', 'Plant Pot', 'Terracotta Pot', 'Grow Bag',
      'Seed Tray', 'Potting Mix', 'Compost', 'Fertilizer', 'Plant Food',
      'Pesticide Spray', 'Neem Oil Spray', 'Garden Gloves', 'Kneeling Pad', 'Trellis',
      'Plant Support Stakes', 'Bird Feeder', 'Bird House', 'Garden Lantern', 'Solar Light',
      'Patio Umbrella', 'Picnic Blanket', 'Camping Chair', 'Camping Tent', 'Sleeping Bag',
      'Cooler Box', 'Fire Pit', 'Outdoor Mat', 'Grill Cover', 'Garden Tool Set',
    ],
  },
  {
    department: 'Pet Supplies',
    image: '/images/categories/pets.svg',
    price: [3, 120],
    brands: ['Pedigree', 'Whiskas', 'Royal Canin', 'Drools', 'Trixie', 'Beaphar'],
    forms: ['Classic', 'Premium', 'Small Breed', 'Large Breed', 'Value Pack'],
    specs: ['Small', 'Medium', 'Large', '1kg', '5kg'],
    categories: [
      'Dog Food', 'Puppy Food', 'Cat Food', 'Kitten Food', 'Bird Feed',
      'Fish Food', 'Hamster Food', 'Dog Treats', 'Cat Treats', 'Dental Chews',
      'Dog Collar', 'Cat Collar', 'Dog Harness', 'Cat Harness', 'Dog Leash',
      'Retractable Leash', 'Pet ID Tag', 'Dog Crate', 'Cat Carrier', 'Pet Bed',
      'Pet Blanket', 'Litter Box', 'Cat Litter', 'Litter Scoop', 'Food Bowl',
      'Water Bowl', 'Automatic Feeder', 'Water Fountain', 'Pet Shampoo', 'Pet Brush',
      'Flea Comb', 'Nail Clipper', 'Toothbrush Kit', 'Poop Bags', 'Training Pads',
      'Scratch Post', 'Cat Toy', 'Dog Toy', 'Chew Toy', 'Puzzle Feeder',
      'Pet Gate', 'Aquarium Filter',
    ],
  },
  {
    department: 'Stationery & School',
    image: '/images/categories/stationery.svg',
    price: [1, 60],
    brands: ['Classmate', 'Camlin', 'Faber-Castell', 'Pilot', 'Casio', 'Oxford'],
    forms: ['Classic', 'Premium', 'A4', 'A5', 'Pack of 12'],
    specs: ['Pack of 10', 'Pack of 50', 'A4', 'A5', 'Standard'],
    categories: [
      'Notebook', 'Spiral Notebook', 'Sketchbook', 'Diary', 'Planner',
      'Sticky Notes', 'Index Cards', 'Graph Paper', 'Printer Paper', 'A4 Paper',
      'Envelopes', 'Letter Pad', 'Ballpoint Pen', 'Gel Pen', 'Fountain Pen',
      'Pencil', 'Mechanical Pencil', 'Highlighter', 'Marker', 'Whiteboard Marker',
      'Permanent Marker', 'Crayons', 'Colored Pencils', 'Watercolor Set', 'Acrylic Paint Set',
      'Paint Brush Set', 'Eraser', 'Sharpener', 'Ruler', 'Protractor',
      'Compass', 'Geometry Box', 'Stapler', 'Staples', 'Paper Clips',
      'Binder Clips', 'Punch Machine', 'Scissors', 'Glue Stick', 'Glue Tape',
      'Correction Tape', 'File Folder', 'Document Bag', 'Pencil Case', 'Desk Organizer',
    ],
  },
  {
    department: 'Automotive & Travel',
    image: '/images/categories/automotive.svg',
    price: [5, 200],
    brands: ['Bosch', '3M', 'Castrol', 'Michelin', 'American Tourister', 'Skybags'],
    forms: ['Classic', 'Premium', 'Universal', 'Heavy Duty', 'Travel Kit'],
    specs: ['500ml', '1L', '4L', 'Standard', 'Universal'],
    categories: [
      'Engine Oil', 'Coolant', 'Brake Fluid', 'Windshield Washer Fluid', 'Car Shampoo',
      'Tire Shine', 'Microfiber Towel', 'Car Wax', 'Dashboard Polish', 'Glass Cleaner Concentrate',
      'Tire Inflator', 'Tire Pressure Gauge', 'Jumper Cable', 'Tow Rope', 'Warning Triangle',
      'Reflective Vest', 'Car First Aid Kit', 'Car Fire Extinguisher', 'Car Phone Holder', 'Dash Camera',
      'Car Charger', 'Aux Cable', 'Seat Cover', 'Floor Mat', 'Steering Wheel Cover',
      'Sunshade', 'Trunk Organizer', 'Car Vacuum', 'Air Freshener Clip', 'Wiper Blades',
      'Headlight Bulb', 'Fuse Kit', 'Tool Kit', 'Luggage Set', 'Carry-On Suitcase',
      'Checked Suitcase', 'Duffel Bag', 'Backpack', 'Travel Pillow', 'Eye Mask',
      'Packing Cubes', 'Toiletry Bag', 'Passport Holder', 'Luggage Tag', 'Travel Adapter',
    ],
  },
  {
    department: 'Safety & Emergency',
    image: '/images/categories/safety.svg',
    price: [5, 150],
    brands: ['Kidde', 'Honeywell', '3M', 'Duracell', 'Eveready', 'SafePro'],
    forms: ['Classic', 'Professional', 'Compact', 'Heavy Duty', 'Family Pack'],
    specs: ['Standard', 'Large', 'Pack of 2', 'Pack of 4', 'Heavy Duty'],
    categories: [
      'Smoke Alarm', 'Carbon Monoxide Alarm', 'Fire Blanket', 'Fire Extinguisher', 'Emergency Light',
      'Flashlight', 'Headlamp', 'Glow Sticks', 'Emergency Whistle', 'Survival Knife',
      'Multi Tool', 'Emergency Blanket', 'Rain Poncho', 'Water Purification Tablets', 'Water Filter Bottle',
      'Emergency Food Ration', 'Rope', 'Paracord', 'Carabiner', 'Safety Goggles',
      'Dust Mask', 'Respirator', 'Ear Protection', 'Knee Pads', 'Safety Harness',
      'Anti Slip Tape', 'Corner Guards', 'Cabinet Locks', 'Child Safety Lock', 'Door Alarm',
      'Window Lock', 'Safe Box', 'Key Lock Box', 'Door Chain', 'Peephole',
    ],
  },
  {
    department: 'Sewing, Craft & Repair',
    image: '/images/categories/craft.svg',
    price: [3, 120],
    brands: ['Singer', 'Usha', 'Brother', 'Fevicryl', 'Pidilite', 'Dritz'],
    forms: ['Classic', 'Premium', 'Beginner', 'Deluxe', 'Complete Kit'],
    specs: ['Small', 'Medium', 'Large', 'Pack of 12', 'Pack of 24'],
    categories: [
      'Sewing Machine', 'Sewing Kit', 'Sewing Thread', 'Bobbin Set', 'Hand Needles',
      'Sewing Pins', 'Safety Pins', 'Tape Measure', 'Fabric Scissors', 'Pinking Shears',
      'Seam Ripper', 'Thimble', 'Button Set', 'Zipper Set', 'Elastic Band',
      'Velcro Tape', 'Iron On Patch', 'Fabric Glue', 'Embroidery Kit', 'Embroidery Hoop',
      'Knitting Needles', 'Crochet Hook', 'Yarn Ball', 'Felting Kit', 'Beads Kit',
      'Jewelry Making Kit', 'Resin Kit', 'Candle Making Kit', 'Soap Making Kit', 'Clay Set',
      'Craft Paper', 'Washi Tape', 'Sticker Set', 'Glitter Set', 'Model Paint Set',
    ],
  },
  {
    department: 'Mobility & Elder Care',
    image: '/images/categories/mobility.svg',
    price: [8, 250],
    brands: ['Dr Trust', 'Omron', 'Drive Medical', 'Flamingo', 'Healthgenie', 'Karma'],
    forms: ['Classic', 'Compact', 'Adjustable', 'Heavy Duty', 'Universal'],
    specs: ['Standard', 'Small', 'Medium', 'Large', 'Universal'],
    categories: [
      'Walking Stick', 'Folding Cane', 'Quad Cane', 'Crutches', 'Walker',
      'Rollator', 'Wheelchair', 'Transport Chair', 'Shower Chair', 'Bath Bench',
      'Grab Bar', 'Toilet Safety Frame', 'Bed Rail', 'Transfer Board', 'Compression Socks',
      'Knee Support', 'Ankle Support', 'Wrist Brace', 'Back Support Belt', 'Neck Pillow',
      'Seat Cushion', 'Heated Blanket', 'Reading Magnifier', 'Large Button Phone', 'Pill Organizer',
      'Alarm Clock', 'Bedside Commode', 'Sock Aid', 'Dressing Stick', 'Reacher Tool',
    ],
  },
  {
    department: 'Office & Home Electronics',
    image: '/images/categories/office.svg',
    price: [10, 400],
    brands: ['Logitech', 'HP', 'Dell', 'Anker', 'Samsung', 'Philips'],
    forms: ['Classic', 'Wireless', 'Compact', 'Pro', 'Pack of 2'],
    specs: ['Standard', 'Compact', 'Pro', 'Pack of 2', 'Pack of 4'],
    categories: [
      'Printer Ink Cartridge', 'Printer Paper Ream', 'Toner Cartridge', 'USB Flash Drive', 'External Hard Drive',
      'Keyboard', 'Mouse', 'Mouse Pad', 'Laptop Stand', 'Monitor Stand',
      'Webcam', 'Headset', 'Desk Lamp', 'Surge Protector', 'Cable Organizer',
      'Laptop Sleeve', 'Tablet Case', 'Phone Case', 'Screen Protector', 'Charging Cable',
      'Wall Charger', 'Power Bank', 'Bluetooth Speaker', 'Earbuds', 'Smart Plug',
      'LED Bulb', 'Extension Board', 'Batteries', 'Battery Charger', 'Emergency Torch',
    ],
  },
  {
    department: 'Home Appliances',
    image: '/images/categories/appliances.svg',
    price: [20, 1500],
    brands: ['LG', 'Samsung', 'Whirlpool', 'Bosch', 'Philips', 'Havells'],
    forms: ['Classic', 'Smart', 'Inverter', 'Compact', 'Energy Efficient'],
    specs: ['Small', 'Medium', 'Large', '5-Star', 'Standard'],
    categories: [
      'Refrigerator', 'Washing Machine', 'Clothes Dryer', 'Air Conditioner', 'Microwave Oven',
      'Dishwasher', 'Ceiling Fan', 'Table Fan', 'Water Heater', 'Air Purifier',
      'Vacuum Cleaner', 'Mixer Grinder', 'Induction Cooktop', 'Kitchen Chimney', 'Water Purifier',
      'Chest Freezer', 'Air Cooler', 'Steam Iron', 'Electric Kettle', 'Toaster',
      'Coffee Maker', 'Blender', 'Food Processor', 'Hand Blender', 'Rice Cooker',
      'Slow Cooker', 'Electric Pressure Cooker', 'Air Fryer', 'Sandwich Maker', 'Egg Boiler',
      'Juicer', 'Room Heater', 'Exhaust Fan', 'Dehumidifier', 'Humidifier',
      'OTG Oven', 'Popcorn Maker', 'Ice Cream Maker', 'Soda Maker', 'Waffle Maker',
      'Electric Griddle',
    ],
  },
];

const CATEGORIES = [
  ...BASE_CATEGORIES,
  ...ESSENTIALS_DEPARTMENTS.flatMap((dept) => dept.categories),
];

const CATEGORY_IMAGES = { ...BASE_CATEGORY_IMAGES };
for (const dept of ESSENTIALS_DEPARTMENTS) {
  for (const category of dept.categories) {
    CATEGORY_IMAGES[category] = dept.image;
  }
}

/**
 * Simple top-level shopping aisles. Every department belongs to exactly one
 * aisle so the UI can show 8 easy choices instead of 1,278 flat categories.
 */
const AISLE_IMAGES = {
  'Food & Grocery': '/images/categories/grocery.svg',
  'Home & Kitchen': '/images/categories/home.svg',
  'Personal Care': '/images/categories/personal-care.svg',
  'Health & Family': '/images/categories/health.svg',
  'Fashion & Footwear': '/images/categories/clothing.svg',
  'Tech & Office': '/images/categories/office.svg',
  'Tools & Outdoors': '/images/categories/tools.svg',
  'Pet Supplies': '/images/categories/pets.svg',
};

const DEPARTMENT_AISLES = {
  'Rice, Grains & Pulses': 'Food & Grocery',
  'Flour & Baking Staples': 'Food & Grocery',
  'Cooking Oils': 'Food & Grocery',
  'Fats & Spreads': 'Food & Grocery',
  'Spices & Seasonings': 'Food & Grocery',
  'Sweeteners & Condiments': 'Food & Grocery',
  'Fresh Vegetables': 'Food & Grocery',
  'Fresh Fruits': 'Food & Grocery',
  'Dairy & Chilled': 'Food & Grocery',
  'Eggs & Plant Proteins': 'Food & Grocery',
  'Meat, Poultry & Seafood': 'Food & Grocery',
  'Bakery & Breakfast': 'Food & Grocery',
  'Snacks & Namkeen': 'Food & Grocery',
  'Tea, Coffee & Beverages': 'Food & Grocery',
  'Bottled Water & Juices': 'Food & Grocery',
  'Personal Care & Bath': 'Personal Care',
  'Oral & Hair Care': 'Personal Care',
  'Skin Care & Cosmetics': 'Personal Care',
  'Health & Wellness': 'Health & Family',
  'Baby & Kids Care': 'Health & Family',
  'Household Cleaning': 'Home & Kitchen',
  'Kitchen & Dining': 'Home & Kitchen',
  'Home Furnishings & Bedding': 'Home & Kitchen',
  'Furniture & Storage': 'Home & Kitchen',
  'Clothing & Apparel': 'Fashion & Footwear',
  Footwear: 'Fashion & Footwear',
  'Tools, Hardware & DIY': 'Tools & Outdoors',
  'Garden & Outdoor': 'Tools & Outdoors',
  'Pet Supplies': 'Pet Supplies',
  'Stationery & School': 'Tech & Office',
  'Automotive & Travel': 'Tools & Outdoors',
  'Safety & Emergency': 'Tools & Outdoors',
  'Sewing, Craft & Repair': 'Tools & Outdoors',
  'Mobility & Elder Care': 'Health & Family',
  'Office & Home Electronics': 'Tech & Office',
  'Home Appliances': 'Home & Kitchen',
};

/**
 * Base categories keep their original names but join a department so the whole
 * catalog has one consistent two-level taxonomy.
 */
const BASE_DEPARTMENT_MAP = {
  Electronics: 'Electronics & Gadgets',
  Smartphones: 'Electronics & Gadgets',
  Laptops: 'Electronics & Gadgets',
  Accessories: 'Electronics & Gadgets',
  Fashion: 'Clothing & Apparel',
  Books: 'Stationery & School',
  'Home Appliances': 'Home Appliances',
};

const CATALOG_DEPARTMENTS = [
  {
    department: 'Electronics & Gadgets',
    image: '/images/categories/electronics.svg',
    aisle: 'Tech & Office',
    categories: ['Electronics', 'Smartphones', 'Laptops', 'Accessories'],
  },
  ...ESSENTIALS_DEPARTMENTS.map((dept) => ({
    department: dept.department,
    image: dept.image,
    aisle: DEPARTMENT_AISLES[dept.department],
    categories: dept.categories.slice(),
  })),
];

for (const [category, departmentName] of Object.entries(BASE_DEPARTMENT_MAP)) {
  const department = CATALOG_DEPARTMENTS.find((entry) => entry.department === departmentName);
  if (department && !department.categories.includes(category)) {
    department.categories.unshift(category);
  }
}

const CATEGORY_DEPARTMENTS = {};
const CATEGORY_AISLES = {};
for (const dept of CATALOG_DEPARTMENTS) {
  for (const category of dept.categories) {
    CATEGORY_DEPARTMENTS[category] = dept.department;
    CATEGORY_AISLES[category] = dept.aisle;
  }
}

const CATALOG_AISLES = Object.keys(AISLE_IMAGES).map((name) => ({
  name,
  image: AISLE_IMAGES[name],
  departments: CATALOG_DEPARTMENTS.filter((dept) => dept.aisle === name).map(
    (dept) => dept.department
  ),
}));


/**
 * Hand-crafted flagship Amazon-style products placed at the beginning of the catalog
 * so both brand-first ("Apple iPhone 15") and model/product-first ("iPhone 16 Pro Max")
 * searches immediately surface recognizable results.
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
    name: 'iPhone 16 Pro Max 256GB Natural Titanium',
    category: 'Smartphones',
    brand: 'Apple',
    price: 1199,
    discount: 5,
    rating: 4.9,
    stock: 34,
    description: '6.9-inch Super Retina XDR display, A18 Pro chip, 5x Telephoto camera, and Camera Control.',
  },
  {
    name: 'iPhone 16 128GB Ultramarine',
    category: 'Smartphones',
    brand: 'Apple',
    price: 799,
    discount: 8,
    rating: 4.8,
    stock: 56,
    description: 'A18 chip built for Apple Intelligence, 48MP Fusion camera, and Action button.',
  },
  {
    name: 'iPhone 15 Pro 256GB Black Titanium',
    category: 'Smartphones',
    brand: 'Apple',
    price: 999,
    discount: 12,
    rating: 4.8,
    stock: 29,
    description: 'Aerospace-grade titanium design, A17 Pro chip, and customizable Action button.',
  },
  {
    name: 'iPhone 14 128GB Midnight',
    category: 'Smartphones',
    brand: 'Apple',
    price: 599,
    discount: 15,
    rating: 4.7,
    stock: 68,
    description: '6.1-inch Ceramic Shield display, A15 Bionic chip, and Crash Detection.',
  },
  {
    name: 'iPhone 13 128GB Starlight',
    category: 'Smartphones',
    brand: 'Apple',
    price: 499,
    discount: 18,
    rating: 4.7,
    stock: 74,
    description: 'Dual 12MP camera system with Cinematic mode and Super Retina XDR OLED screen.',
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
    name: 'MacBook Pro 14-Inch M4 Pro 24GB 1TB Space Black',
    category: 'Laptops',
    brand: 'Apple',
    price: 1999,
    discount: 8,
    rating: 4.9,
    stock: 19,
    description: 'M4 Pro powerhouse built for developers and creators with Liquid Retina XDR display.',
  },
  {
    name: 'iPad Pro 11-Inch M4 256GB Wi-Fi Space Black',
    category: 'Electronics',
    brand: 'Apple',
    price: 999,
    discount: 7,
    rating: 4.9,
    stock: 33,
    description: 'Ultra Retina XDR tandem OLED display with M4 chip and Apple Pencil Pro support.',
  },
  {
    name: 'AirPods Pro 2nd Generation USB-C MagSafe',
    category: 'Accessories',
    brand: 'Apple',
    price: 249,
    discount: 20,
    rating: 4.8,
    stock: 112,
    description: 'H2 chip active noise cancellation, Adaptive Audio, and precision finding charging case.',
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
    name: 'Galaxy S25 Ultra 512GB Titanium Gray',
    category: 'Smartphones',
    brand: 'Samsung',
    price: 1299,
    discount: 10,
    rating: 4.9,
    stock: 31,
    description: 'Snapdragon 8 Elite flagship smartphone with built-in S Pen and 200MP quad camera.',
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
    name: 'Google Pixel 9 Pro 256GB Obsidian',
    category: 'Smartphones',
    brand: 'Google',
    price: 999,
    discount: 12,
    rating: 4.8,
    stock: 38,
    description: 'Google Tensor G4, Super Actua display, and pro triple rear camera system with Gemini.',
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
    name: 'Kindle Paperwhite 16GB 7-Inch Glare-Free',
    category: 'Electronics',
    brand: 'Amazon',
    price: 159,
    discount: 15,
    rating: 4.8,
    stock: 130,
    description: 'Fastest Kindle ever with 7-inch glare-free display, adjustable warm light, and 12-week battery.',
  },
  {
    name: 'Echo Dot 5th Gen Smart Speaker with Alexa',
    category: 'Electronics',
    brand: 'Amazon',
    price: 49,
    discount: 25,
    rating: 4.7,
    stock: 150,
    description: 'Compact smart speaker with deeper bass, clearer vocals, and smart home voice control.',
  },
  {
    name: 'Fire TV Stick 4K Max Streaming Device Wi-Fi 6E',
    category: 'Electronics',
    brand: 'Amazon',
    price: 59,
    discount: 30,
    rating: 4.7,
    stock: 145,
    description: '4K Ultra HD streaming with Dolby Vision, HDR10+, Dolby Atmos, and Alexa Voice Remote.',
  },
  {
    name: 'PlayStation 5 Slim Console Disc Edition 1TB',
    category: 'Electronics',
    brand: 'Sony',
    price: 499,
    discount: 5,
    rating: 4.9,
    stock: 27,
    description: 'Lightning-fast ultra-high-speed SSD, ray tracing, 4K-TV gaming, and DualSense feedback.',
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
    name: 'Instant Pot Duo Plus 9-in-1 Electric Pressure Cooker',
    category: 'Home Appliances',
    brand: 'Instant',
    price: 129,
    discount: 22,
    rating: 4.8,
    stock: 84,
    description: '6-quart programmable pressure cooker, slow cooker, rice cooker, steamer, and air sterilizer.',
  },
  {
    name: 'Atomic Habits by James Clear (Hardcover)',
    category: 'Books',
    brand: 'Penguin',
    price: 27,
    discount: 30,
    rating: 4.9,
    stock: 200,
    description: 'Proven framework for building good habits and breaking bad ones through tiny daily changes.',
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

/**
 * Amazon-inspired product lines per category, with realistic per-line variants/specs/finishes
 * so there are no mismatched specs (e.g., no MacBooks with Core i5 or Kindles with 4K TV specs)
 * while generating >250,000 natural unique combinations.
 */
const CATEGORY_BLUEPRINTS = {
  Smartphones: {
    basePrice: [179, 1599],
    lines: [
      {
        brand: 'Apple',
        models: ['iPhone 12', 'iPhone 13', 'iPhone 13 Mini', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 16', 'iPhone 16e', 'iPhone SE'],
        allowStandalone: true,
        variants: ['', 'Pro', 'Pro Max', 'Unlocked', '5G', 'Factory Unlocked', 'Renewed'],
        specs: ['64GB', '128GB', '256GB', '512GB', '1TB'],
        finishes: ['Midnight', 'Starlight', 'Natural Titanium', 'Black Titanium', 'White Titanium', 'Desert Titanium', 'Ultramarine', 'Teal', 'Pink', 'Blue', 'Product Red'],
      },
      {
        brand: 'Samsung',
        models: ['Galaxy S22', 'Galaxy S23', 'Galaxy S24', 'Galaxy S25', 'Galaxy A15', 'Galaxy A35', 'Galaxy A55', 'Galaxy M35', 'Galaxy Z Flip 6', 'Galaxy Z Fold 6'],
        allowStandalone: true,
      },
      {
        brand: 'Google',
        models: ['Pixel 7a', 'Pixel 8', 'Pixel 8a', 'Pixel 9', 'Pixel 9 Pro', 'Pixel 9 Pro XL', 'Pixel 9 Fold'],
        allowStandalone: true,
        variants: ['', 'Unlocked', '5G', 'Dual SIM', 'Renewed', 'Global Edition'],
      },
      {
        brand: 'OnePlus',
        models: ['OnePlus 11', 'OnePlus 12', 'OnePlus 12R', 'OnePlus 13', 'OnePlus 13R', 'OnePlus Nord 4', 'OnePlus Nord CE 4', 'OnePlus Open'],
        omitBrandPrefix: true,
      },
      {
        brand: 'Xiaomi',
        models: ['14', '14 Ultra', '15', '15 Pro', 'Redmi Note 13', 'Redmi Note 14', 'Redmi 13C', 'Poco F6', 'Poco X6', 'Poco X7'],
        allowStandalone: true,
      },
      {
        brand: 'Motorola',
        models: ['Edge 50', 'Edge 50 Fusion', 'Razr 50', 'Razr Plus', 'Moto G85', 'Moto G54', 'ThinkPhone 25'],
        allowStandalone: true,
      },
      {
        brand: 'Nothing',
        models: ['Phone (2)', 'Phone (2a)', 'Phone (2a) Plus', 'Phone (3)', 'CMF Phone 1'],
        allowStandalone: false,
      },
      {
        brand: 'Realme',
        models: ['GT 6', 'GT 7 Pro', '13 Pro', '14 Pro', 'Narzo 70', 'Narzo N65'],
        allowStandalone: false,
      },
      {
        brand: 'Vivo',
        models: ['X100', 'X200', 'V40', 'V30 Pro', 'T3 Ultra'],
        allowStandalone: false,
      },
      {
        brand: 'Oppo',
        models: ['Find X7', 'Find X8', 'Reno 12', 'Reno 13', 'F27 Pro'],
        allowStandalone: false,
      },
    ],
    variants: ['', 'Pro', 'Plus', 'Ultra', 'FE', '5G', 'Unlocked', 'Dual SIM', 'Renewed'],
    specs: ['128GB', '256GB', '512GB', '1TB', '8GB/128GB', '12GB/256GB', '16GB/512GB'],
    finishes: ['Midnight Black', 'Titanium Gray', 'Silver', 'Starlight', 'Cobalt Blue', 'Emerald', 'Graphite', 'Obsidian', 'Porcelain', 'Forest Green'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) unlocked smartphone with high-refresh OLED display, 5G connectivity, and fast charging.`,
  },
  Laptops: {
    basePrice: [349, 2999],
    lines: [
      {
        brand: 'Apple',
        models: ['MacBook Air 13-Inch', 'MacBook Air 15-Inch', 'MacBook Pro 14-Inch', 'MacBook Pro 16-Inch'],
        allowStandalone: true,
        variants: ['M2', 'M3', 'M3 Pro', 'M4', 'M4 Pro', 'M4 Max', 'Liquid Retina', 'Nano-Texture'],
        specs: ['8GB/256GB', '16GB/256GB', '16GB/512GB', '16GB/1TB', '24GB/512GB', '24GB/1TB', '32GB/1TB', '36GB/1TB', '48GB/2TB'],
        finishes: ['Midnight', 'Starlight', 'Space Gray', 'Silver', 'Space Black'],
      },
      {
        brand: 'Dell',
        models: ['Inspiron 15', 'Inspiron 16', 'XPS 13', 'XPS 14', 'XPS 16', 'Latitude 5440', 'Latitude 7450', 'Precision 5690', 'Alienware m16', 'Alienware x16', 'G15 Gaming Laptop'],
        allowStandalone: true,
      },
      {
        brand: 'HP',
        models: ['Pavilion 15', 'Pavilion Aero', 'Envy x360', 'Spectre x360', 'Victus Gaming Laptop', 'Omen 16', 'EliteBook 840', 'ProBook 450'],
        allowStandalone: true,
      },
      {
        brand: 'Lenovo',
        models: ['ThinkPad X1 Carbon', 'ThinkPad T14', 'ThinkPad E16', 'IdeaPad Slim 5', 'IdeaPad Flex 5', 'Yoga 9i', 'Yoga Slim 7', 'Legion 5', 'Legion Pro 7i', 'LOQ Gaming Laptop'],
        allowStandalone: true,
      },
      {
        brand: 'Asus',
        models: ['ZenBook 14', 'ZenBook Duo', 'VivoBook 15', 'VivoBook S16', 'ROG Zephyrus G14', 'ROG Strix G16', 'TUF Gaming Laptop', 'ProArt P16'],
        allowStandalone: true,
      },
      {
        brand: 'Acer',
        models: ['Aspire 5', 'Swift Go 14', 'Predator Helios Neo', 'Nitro V Gaming Laptop', 'Chromebook Plus 515'],
        allowStandalone: true,
      },
      {
        brand: 'MSI',
        models: ['Prestige 16', 'Stealth 16', 'Katana 15', 'Raider GE78', 'Creator Z16', 'Modern 14'],
        allowStandalone: false,
      },
      {
        brand: 'Microsoft',
        models: ['Surface Laptop 7', 'Surface Laptop Studio 2', 'Surface Pro 11'],
        allowStandalone: true,
        variants: ['Snapdragon X Plus', 'Snapdragon X Elite', 'Core Ultra 5', 'Core Ultra 7', 'OLED Touchscreen', 'Business Edition'],
      },
      {
        brand: 'LG',
        models: ['Gram 14', 'Gram 16', 'Gram 17', 'Gram Pro 16'],
        allowStandalone: false,
      },
      {
        brand: 'Razer',
        models: ['Blade 14', 'Blade 15', 'Blade 16', 'Blade 18'],
        allowStandalone: true,
        variants: ['RTX 4060', 'RTX 4070', 'RTX 4080', 'RTX 4090', 'OLED 240Hz', 'QHD+ 240Hz'],
      },
    ],
    variants: ['Core i5', 'Core i7', 'Core i9', 'Core Ultra 5', 'Core Ultra 7', 'Core Ultra 9', 'Ryzen 5', 'Ryzen 7', 'Ryzen 9', 'RTX 4060', 'RTX 4070', 'Touchscreen'],
    specs: ['8GB/256GB', '16GB/512GB', '16GB/1TB', '24GB/1TB', '32GB/1TB', '32GB/2TB', '64GB/2TB'],
    finishes: ['Space Black', 'Silver', 'Slate Gray', 'Matte Black', 'Arctic Blue', 'Platinum', 'Carbon Black', 'Lunar Mist'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} laptop with ${spec} RAM/SSD in ${finish}, engineered for productivity and crisp visuals.`,
  },
  Electronics: {
    basePrice: [39, 2699],
    lines: [
      {
        brand: 'Amazon',
        models: ['Kindle Paperwhite', 'Kindle Scribe', 'Kindle Colorsoft', 'Kindle Basic'],
        allowStandalone: true,
        variants: ['11th Gen', '12th Gen', 'Signature Edition', 'With Ads', 'Ad-Free', 'Kids Edition', 'Glare-Free 7-Inch'],
        specs: ['16GB', '32GB', '64GB', 'Wi-Fi', '12-Week Battery'],
        finishes: ['Black', 'Jade', 'Raspberry', 'Metallic Jade', 'Denim', 'Tungsten'],
      },
      {
        brand: 'Amazon',
        models: ['Echo Dot', 'Echo Pop', 'Echo Show 5', 'Echo Show 8', 'Echo Show 15', 'Echo Studio', 'Fire TV Stick 4K', 'Fire TV Stick 4K Max', 'Fire TV Cube', 'Fire HD 10 Tablet'],
        allowStandalone: true,
        variants: ['3rd Gen', '4th Gen', '5th Gen', 'Wi-Fi 6E', 'Alexa Built-In', 'Smart Home Hub'],
        specs: ['8GB', '32GB', '64GB', 'Dolby Atmos', 'HDR10+', 'Full HD', '4K UHD'],
        finishes: ['Charcoal', 'Glacier White', 'Deep Sea Blue', 'Black', 'Lavender', 'Space Gray'],
      },
      {
        brand: 'Apple',
        models: ['iPad Pro 11-Inch', 'iPad Pro 13-Inch', 'iPad Air 11-Inch', 'iPad Air 13-Inch', 'iPad Mini', 'iPad 10th Gen'],
        allowStandalone: true,
        variants: ['M2', 'M3', 'M4', 'A17 Pro', 'Wi-Fi', 'Wi-Fi + Cellular', 'Nano-Texture'],
        specs: ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'],
        finishes: ['Space Black', 'Space Gray', 'Silver', 'Starlight', 'Blue', 'Purple'],
      },
      {
        brand: 'Sony',
        models: ['PlayStation 5 Slim', 'PlayStation 5 Pro', 'PS5 Digital Console'],
        allowStandalone: true,
        variants: ['Disc Edition', 'Digital Edition', 'DualSense Bundle', '30th Anniversary', '4K 120Hz HDR'],
        specs: ['1TB SSD', '2TB SSD', 'Ultra-High Speed SSD'],
        finishes: ['Glacier White', 'Cobalt Blue', 'Midnight Black', 'Sterling Silver', 'Volcanic Red'],
      },
      {
        brand: 'Microsoft',
        models: ['Xbox Series X', 'Xbox Series S'],
        allowStandalone: true,
        variants: ['Console', 'Digital Edition', 'Galaxy Black Special', 'Game Pass Bundle', 'Carbon Black'],
        specs: ['512GB SSD', '1TB SSD', '2TB SSD', '4K 120FPS'],
        finishes: ['Matte Black', 'Robot White', 'Galaxy Black'],
      },
      {
        brand: 'Nintendo',
        models: ['Nintendo Switch OLED', 'Nintendo Switch Lite', 'Nintendo Switch Standard'],
        omitBrandPrefix: true,
        variants: ['Model', 'Mario Red Edition', 'Zelda Edition', 'Bundle', 'Handheld'],
        specs: ['32GB', '64GB', '7-Inch OLED', '5.5-Inch LCD'],
        finishes: ['White', 'Neon Red/Blue', 'Turquoise', 'Coral', 'Hyrule Gold'],
      },
      {
        brand: 'LG',
        models: ['OLED Evo C4 TV', 'OLED G4 Smart TV', 'QNED 4K Smart TV', 'UltraGear Gaming Monitor', 'DualUp Ergo Monitor', 'CineBeam Q Projector'],
        allowStandalone: true,
        variants: ['42-Inch', '48-Inch', '55-Inch', '65-Inch', '77-Inch', '27-Inch', '32-Inch', '34-Inch Curved'],
        specs: ['4K UHD', '120Hz OLED', '144Hz', '240Hz', 'Dolby Vision', 'HDMI 2.1'],
      },
      {
        brand: 'Samsung',
        models: ['QLED 4K Smart TV', 'The Frame QLED TV', 'Odyssey OLED G8 Monitor', 'Odyssey G9 Monitor', 'Galaxy Tab S9', 'Galaxy Tab S10 Ultra', 'Q-Series Soundbar'],
        allowStandalone: true,
        variants: ['43-Inch', '50-Inch', '55-Inch', '65-Inch', '75-Inch', '32-Inch', '49-Inch Ultrawide', 'Wi-Fi', '5G'],
        specs: ['4K UHD', '120Hz', '144Hz', '240Hz', '256GB', '512GB', 'Dolby Atmos'],
      },
      {
        brand: 'Bose',
        models: ['Smart Ultra Soundbar', 'SoundLink Max Speaker', 'SoundLink Flex Speaker', 'Smart Home Speaker 500'],
        allowStandalone: true,
        variants: ['Gen 2', 'Waterproof IP67', 'Dolby Atmos', 'Alexa Built-In', 'Bluetooth 5.3'],
        specs: ['12-Hr Battery', '20-Hr Battery', 'Wi-Fi + Bluetooth', 'Spatial Audio'],
      },
      {
        brand: 'JBL',
        models: ['Charge 5 Speaker', 'Xtreme 4 Speaker', 'Bar 1000 Soundbar', 'Flip 6 Speaker', 'PartyBox 310'],
        allowStandalone: true,
        variants: ['Portable', 'Wi-Fi Edition', 'IP67 Waterproof', 'Wireless Subwoofer', 'Pro Sound'],
        specs: ['7.1.4ch Atmos', '20-Hr Playtime', '24-Hr Playtime', '240W RMS', 'Bluetooth 5.3'],
      },
      {
        brand: 'Canon',
        models: ['EOS R6 Mark II Camera', 'EOS R8 Mirrorless Camera', 'EOS R50 Vlogging Kit', 'PowerShot V10 Camera'],
        allowStandalone: true,
        variants: ['Body Only', '24-105mm Lens Kit', '18-45mm Kit', '4K60p Video', 'Creator Bundle'],
        specs: ['24.2MP Full-Frame', '24.2MP APS-C', '40fps Burst', 'Dual Pixel AF'],
      },
      {
        brand: 'TP-Link',
        models: ['Archer BE800 Wi-Fi 7 Router', 'Deco XE75 Mesh Wi-Fi', 'Tapo 2K Security Camera'],
        allowStandalone: true,
        variants: ['Tri-Band', '2-Pack', '3-Pack', 'Indoor/Outdoor', 'Smart Home'],
        specs: ['AXE5400', 'BE19000', '2.5G Ports', 'AI Detection', 'Night Vision'],
      },
    ],
    variants: ['4K UHD', 'Wi-Fi 6E', 'Gen 2', 'Gen 3', 'Pro', 'Studio'],
    specs: ['4K UHD', '120Hz', '144Hz', 'Dolby Atmos', 'HDR10+', 'Bluetooth 5.3'],
    finishes: ['Charcoal', 'Matte Black', 'Titanium', 'Brushed Silver', 'Glacier White', 'Graphite', 'Space Gray'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) engineered for crisp visuals, responsive performance, and connected home entertainment.`,
  },
  Fashion: {
    basePrice: [19, 399],
    lines: [
      {
        brand: 'Nike',
        models: ['Air Max 270 Sneakers', 'Pegasus 41 Running Shoes', 'Air Force 1 Low Shoes', 'Dri-FIT Pullover Hoodie', 'Tech Fleece Full-Zip Jacket', 'Court Vision Low Sneakers'],
        allowStandalone: true,
      },
      {
        brand: 'Adidas',
        models: ['Ultraboost Light Running Shoes', 'Stan Smith Sneakers', 'Samba OG Classic Shoes', 'Tiro Track Jacket', 'Essentials Cotton Polo', 'Terrex Trail Running Shoes'],
        allowStandalone: true,
      },
      {
        brand: 'Puma',
        models: ['Velocity Nitro 3 Running Shoes', 'Suede Classic Sneakers', 'Training Mesh Shorts', 'Fleece Zip Sweatshirt', 'RS-X Efekt Sneakers'],
        allowStandalone: true,
      },
      {
        brand: "Levi's",
        models: ['501 Original Fit Jeans', '511 Slim Fit Jeans', '505 Regular Fit Jeans', 'Trucker Denim Jacket', 'XX Tapered Chino Pants', 'Classic Oxford Shirt'],
        allowStandalone: true,
        variants: ['Stretch Denim', '100% Cotton', 'Selvedge', 'Classic', 'Washed', 'All-Season'],
        specs: ['28x30', '30x30', '30x32', '32x30', '32x32', '34x32', '36x32', 'M', 'L', 'XL'],
      },
      {
        brand: 'Uniqlo',
        models: ['AIRism Crewneck Tee', 'Ultra Light Down Jacket', 'Extra Fine Merino Sweater', 'Selvedge Slim Jeans', 'Premium Linen Shirt'],
        allowStandalone: false,
      },
      {
        brand: 'Fossil',
        models: ['Neutra Chronograph Watch', 'Minimalist Leather Watch', 'Derrick Bifold Wallet', 'Defender Messenger Bag', 'Jolie Crossbody Tote'],
        allowStandalone: true,
        variants: ['Classic', 'Genuine Leather', 'RFID Blocking', 'Stainless Steel', 'Gift Set'],
        specs: ['42mm', '44mm', '38mm', 'One Size', '15-Inch Sleeve'],
      },
      {
        brand: 'Ray-Ban',
        models: ['Original Wayfarer Sunglasses', 'Aviator Classic Sunglasses', 'Clubmaster Square Frames', 'Round Metal Sunglasses'],
        allowStandalone: true,
        variants: ['Polarized', 'G-15 Lens', 'Gradient', 'Classic', 'UV400'],
        specs: ['50mm', '52mm', '55mm', '58mm', 'Standard Fit'],
      },
      {
        brand: 'Under Armour',
        models: ['Charged Assert 10 Running Shoes', 'ColdGear Compression Shirt', 'Storm Windbreaker Jacket', 'Hustle 5.0 Backpack'],
        allowStandalone: true,
      },
      {
        brand: 'Samsonite',
        models: ['Classic Leather Slim Backpack', 'Omni 2 Hardside Luggage', 'Tectonic Laptop Backpack'],
        allowStandalone: true,
        variants: ['TSA Lock', 'Spinner', 'Water-Resistant', 'USB Port'],
        specs: ['20-Inch Carry-On', '24-Inch Checked', '28-Inch Large', '15.6-Inch', '17-Inch'],
      },
      {
        brand: 'Carhartt',
        models: ['Rain Defender Hoodie', 'Duck Detroit Work Jacket', 'Relaxed Fit Canvas Pants', 'Acrylic Watch Beanie'],
        allowStandalone: true,
      },
    ],
    variants: ['Classic', 'Slim Fit', 'Regular Fit', 'Athletic', 'Heritage', 'Essential', 'Breathable', 'All-Season'],
    specs: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'US 8', 'US 9', 'US 10', 'US 11'],
    finishes: ['Navy Blue', 'Charcoal', 'Olive Green', 'Sandstone', 'Jet Black', 'Burgundy', 'Ivory', 'Indigo', 'Slate', 'Heather Gray'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) crafted with breathable, durable materials for everyday comfort.`,
  },
  'Home Appliances': {
    basePrice: [45, 1999],
    lines: [
      {
        brand: 'Dyson',
        models: ['V15 Detect Cordless Vacuum', 'V12 Detect Slim Vacuum', 'Purifier Cool Formaldehyde', 'Airwrap Multi-Styler Complete', 'Supersonic Nural Dryer'],
        allowStandalone: true,
        variants: ['Absolute', 'Extra', 'HEPA', 'Complete Long', 'Smart Sensor'],
        specs: ['60-Min Runtime', '240AW Suction', 'HEPA H13', 'LCD Screen', '1600W'],
      },
      {
        brand: 'iRobot',
        models: ['Roomba j7+ Robot Vacuum', 'Roomba Combo j9+ Vacuum & Mop', 'Roomba i5+ Self-Emptying Vacuum'],
        allowStandalone: true,
        variants: ['Self-Emptying Base', 'Auto-Fill Dock', 'Smart Mapping', 'Wi-Fi Connected'],
        specs: ['PrecisionVision', '3-Stage Cleaning', 'Voice Control', 'Pet Hair Ready'],
      },
      {
        brand: 'Instant',
        models: ['Instant Pot Duo Plus', 'Instant Pot Pro 10-in-1', 'Instant Vortex Plus Air Fryer', 'Instant Omni Pro Toaster Oven'],
        omitBrandPrefix: true,
        variants: ['9-in-1', '10-in-1', 'ClearCook', 'Dual Basket', 'Digital Touchscreen'],
        specs: ['4-Quart', '6-Quart', '8-Quart', '10-Quart', '1500W', '1700W'],
      },
      {
        brand: 'Ninja',
        models: ['Foodi DualZone Air Fryer', 'Professional Plus Blender', 'CREAMi Deluxe Ice Cream Maker', 'Luxe Cafe Espresso Machine'],
        allowStandalone: true,
        variants: ['6-in-1', '11-in-1', 'Auto-iQ', 'Dual Basket', 'Smart Finish'],
        specs: ['8-Quart', '10-Quart', '72-oz Pitcher', '1400W', '1690W'],
      },
      {
        brand: 'Breville',
        models: ['Barista Express Espresso Machine', 'Smart Oven Air Fryer Pro', 'Bambino Plus Espresso Maker', 'One-Touch Tea Maker'],
        allowStandalone: true,
        variants: ['Conical Burr Grinder', 'PID Temp Control', 'Element iQ', 'Compact'],
        specs: ['15-Bar Pump', '1600W', '1800W', '67-oz Tank', '0.8 Cu. Ft.'],
      },
      {
        brand: 'KitchenAid',
        models: ['Artisan Series 5 Stand Mixer', '5-Speed Ultra Hand Mixer', 'Pro Line 4-Slice Toaster', 'Cordless 5-Cup Food Chopper'],
        allowStandalone: true,
        variants: ['Tilt-Head', 'Bowl-Lift', '10-Speed', 'Cordless', 'Stainless Bowl'],
        specs: ['5-Quart', '7-Quart', '325W', '500W', 'Extra-Wide Slots'],
      },
      {
        brand: 'LG',
        models: ['Front Load Washing Machine', 'InstaView Door-in-Door Refrigerator', 'Dual Inverter Window AC', 'NeoChef Countertop Microwave', 'PuriCare 360 Air Purifier'],
        allowStandalone: true,
        variants: ['AI DD', 'ThinQ Wi-Fi', 'TurboWash', 'Smart Inverter', 'Energy Star'],
        specs: ['4.5 Cu. Ft.', '5.0 Cu. Ft.', '27 Cu. Ft.', '12000 BTU', '1.5 Cu. Ft.', 'HEPA H13'],
      },
      {
        brand: 'Samsung',
        models: ['EcoBubble Front Load Washer', 'Bespoke French Door Refrigerator', 'Bespoke Jet Cordless Vacuum', 'Smart Countertop Microwave'],
        allowStandalone: true,
        variants: ['SmartThings Wi-Fi', 'AI Wash', 'Beverage Center', 'All-in-One Clean Station'],
        specs: ['5.0 Cu. Ft.', '29 Cu. Ft.', '210AW Suction', '1.9 Cu. Ft.', '1000W'],
      },
      {
        brand: 'Philips',
        models: ['Airfryer 3000 Series XXL', 'Airfryer Essential Digital'],
        allowStandalone: true,
        variants: ['RapidAir Tech', 'Digital Touchscreen', 'Fat Removal', 'Connected'],
        specs: ['4.1L', '6.2L', '7.2L', '1400W', '2000W'],
      },
      {
        brand: 'Philips',
        models: ['3200 Series LatteGo Espresso', 'PerfectCare Steam Iron', '3000i Series Air Purifier'],
        allowStandalone: true,
        variants: ['Ceramic Grinder', 'OptimalTEMP', 'Smart Sensing'],
        specs: ['15-Bar', '1800W', 'HEPA NanoProtect'],
      },
      {
        brand: 'Shark',
        models: ['Detect Pro Cordless Vacuum', 'FlexStyle Air Styling System', 'NeverChange Air Purifier', 'Steam Pocket Mop'],
        allowStandalone: true,
        variants: ['Auto-Empty Dock', 'HEPA Filtration', 'Multi-Surface', 'Odor Neutralizer'],
        specs: ['45-Min Runtime', '60-Min Runtime', '1400 Sq. Ft.', '1200W'],
      },
      {
        brand: 'Keurig',
        models: ['K-Supreme Plus Coffee Maker', 'K-Mini Single Serve Brewer', 'K-Elite Single Serve Maker'],
        allowStandalone: true,
        variants: ['MultiStream Tech', 'Iced Coffee Setting', 'Programmable', 'Strong Brew'],
        specs: ['12-oz Max', '75-oz Reservoir', '78-oz Reservoir', 'Compact Width'],
      },
    ],
    variants: ['Smart Wi-Fi', 'Pro', 'Digital', 'Compact', 'Eco'],
    specs: ['6-Quart', '8-Quart', '1500W', '1800W', 'HEPA H13'],
    finishes: ['Brushed Steel', 'Matte Black', 'Pearl White', 'Champagne', 'Dark Inox', 'Copper', 'Empire Red', 'Silver'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) built for quiet, energy-efficient everyday home performance.`,
  },
  Accessories: {
    basePrice: [12, 499],
    lines: [
      {
        brand: 'Apple',
        models: ['AirPods 4', 'AirPods Pro 2', 'AirPods Max', 'MagSafe Charger', 'Magic Keyboard', 'Magic Mouse', 'AirTag 4-Pack'],
        allowStandalone: true,
        variants: ['USB-C', 'Active Noise Cancellation', '2nd Gen', 'Wireless', 'Touch ID', 'Precision Finding'],
        specs: ['Bluetooth 5.3', 'Spatial Audio', '15W Fast Charge', '1m Cable', '2m Cable', '30-Hr Battery'],
        finishes: ['White', 'Midnight', 'Starlight', 'Blue', 'Orange', 'Purple', 'Space Gray', 'Silver'],
      },
      {
        brand: 'Apple',
        models: ['Apple Watch Series 10', 'Apple Watch Ultra 2', 'Apple Watch SE 2'],
        omitBrandPrefix: true,
        variants: ['GPS', 'GPS + Cellular', 'Sport Band', 'Milanese Loop', 'Trail Loop', 'Alpine Loop'],
        specs: ['40mm', '42mm', '44mm', '46mm', '49mm'],
        finishes: ['Jet Black', 'Natural Titanium', 'Black Titanium', 'Rose Gold', 'Silver', 'Starlight', 'Midnight'],
      },
      {
        brand: 'Samsung',
        models: ['Galaxy Watch 7', 'Galaxy Watch Ultra', 'Galaxy Buds 3 Pro'],
        allowStandalone: true,
        variants: ['Bluetooth', 'LTE', 'Galaxy AI', 'ANC', 'Titanium'],
        specs: ['40mm', '44mm', '47mm', 'IP68 + 10ATM', '36-Hr Battery'],
        finishes: ['Green', 'Silver', 'Cream', 'Titanium Gray', 'Titanium White', 'Graphite'],
      },
      {
        brand: 'Garmin',
        models: ['Forerunner 265 GPS Watch', 'Fenix 8 AMOLED Smartwatch', 'Venu 3 Fitness Smartwatch'],
        allowStandalone: true,
        variants: ['AMOLED', 'Solar Edition', 'Sapphire Titanium', 'Music Edition'],
        specs: ['41mm', '43mm', '46mm', '47mm', '51mm'],
      },
      {
        brand: 'Anker',
        models: ['Prime GaN Wall Charger', 'MagGo Magnetic Power Bank', '737 PowerCore Power Bank', 'USB-C 8-in-1 Hub', 'Soundcore Space One Headphones'],
        allowStandalone: true,
        variants: ['GaNPrime', 'Qi2 Certified', 'Digital Display', '4K HDMI', 'Foldable Plug'],
        specs: ['45W', '65W', '100W', '140W', '10000mAh', '20000mAh', '24000mAh'],
      },
      {
        brand: 'Logitech',
        models: ['MX Master 3S Wireless Mouse', 'MX Keys S Illuminated Keyboard', 'G Pro X Superlight 2 Mouse', 'Brio 4K Ultra HD Webcam', 'Lift Vertical Ergonomic Mouse'],
        allowStandalone: true,
        variants: ['Wireless', 'Bluetooth + Logi Bolt', 'Quiet Click', 'Mac Edition', 'Lightspeed'],
        specs: ['8000 DPI', '44000 DPI', '4K 30fps', 'USB-C', 'Multi-Device'],
      },
      {
        brand: 'Keychron',
        models: ['K2 Pro Mechanical Keyboard', 'Q1 Max Aluminum Keyboard', 'V6 Max Custom Keyboard', 'K8 Pro Wireless Keyboard'],
        allowStandalone: true,
        variants: ['QMK/VIA', 'Hot-Swappable', '2.4GHz + Bluetooth', 'RGB Backlight', 'Mac/Windows'],
        specs: ['Red Switch', 'Brown Switch', 'Banana Switch', '75% Layout', '80% TKL', '100% Full Size'],
      },
      {
        brand: 'SanDisk',
        models: ['Extreme Portable SSD', 'Extreme PRO Portable SSD', 'Ultra Dual Drive Luxe', 'Extreme PRO SDXC Card', 'Desk Drive SSD'],
        allowStandalone: true,
        variants: ['NVMe USB-C', 'IP65 Water-Resistant', 'USB 3.2 Gen 2x2', 'UHS-II V90'],
        specs: ['512GB', '1TB', '2TB', '4TB', '8TB', '1050MB/s', '2000MB/s'],
      },
      {
        brand: 'Samsung',
        models: ['T7 Shield Portable SSD', 'T9 Portable SSD', '990 PRO NVMe M.2 SSD'],
        allowStandalone: true,
        variants: ['Rugged IP65', 'With Heatsink', 'PCIe 4.0', 'USB 3.2 Gen 2x2'],
        specs: ['512GB', '1TB', '2TB', '4TB', '2000MB/s', '7450MB/s'],
      },
      {
        brand: 'Samsung',
        models: ['EVO Plus microSD Card', 'PRO Plus microSD Card'],
        allowStandalone: true,
        variants: ['With SD Adapter', 'U3 A2 V30'],
        specs: ['128GB', '256GB', '512GB', '1TB', '160MB/s', '180MB/s'],
      },
      {
        brand: 'Sony',
        models: ['WH-1000XM5 Wireless Headphones', 'WF-1000XM5 Noise Canceling Earbuds', 'LinkBuds S Earbuds', 'INZONE H9 Gaming Headset'],
        allowStandalone: true,
        variants: ['Active Noise Canceling', 'Multipoint Bluetooth', 'Spatial 360 Audio', 'LDAC Hi-Res'],
        specs: ['30-Hr Battery', '24-Hr Battery', '32-Hr Battery', 'USB-C Fast Charge'],
      },
      {
        brand: 'Belkin',
        models: ['BoostCharge Pro 3-in-1 Stand', 'Thunderbolt 4 Pro Dock', 'SurgePlus 12-Outlet Strip', 'BoostCharge Braided USB-C Cable'],
        allowStandalone: false,
        variants: ['Qi2 15W', 'MagSafe Official', '90W Host Charging', '240W PD'],
        specs: ['15W', '65W', '96W', '100W', '2m Length'],
      },
      {
        brand: 'Razer',
        models: ['DeathAdder V3 Pro Gaming Mouse', 'BlackWidow V4 Pro Keyboard', 'Viper V3 Pro Wireless Mouse', 'Barracuda X Gaming Headset'],
        allowStandalone: true,
        variants: ['HyperSpeed Wireless', '8KHz Polling', 'Green Switch', 'Yellow Switch', 'Tri-Mode'],
        specs: ['30K Optical', '35K Focus Pro', '54g Ultralight', '50-Hr Battery'],
      },
      {
        brand: 'Spigen',
        models: ['Ultra Hybrid MagFit Case', 'Tough Armor MagFit Case', 'GlasTR EZ Fit Screen Protector', 'ArcStation Pro GaN Charger'],
        allowStandalone: false,
        variants: ['iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro', 'Galaxy S25 Ultra', '2-Pack'],
        specs: ['MagSafe Compatible', '9H Tempered Glass', 'MIL-STD Drop Rated', '65W Dual USB-C'],
      },
    ],
    variants: ['Pro', 'Wireless', 'Bluetooth', 'USB-C'],
    specs: ['65W', '100W', '1TB', '2TB', 'ANC'],
    finishes: ['Graphite', 'Matte Black', 'Glacier White', 'Space Gray', 'Midnight', 'Silver', 'Cobalt Blue', 'Titanium'],
    descTemplate: (brand, model, spec, finish) =>
      `${brand} ${model} (${spec}, ${finish}) built for seamless compatibility, durability, and fast daily use.`,
  },
  Books: {
    basePrice: [12, 120],
    lines: [
      {
        brand: "O'Reilly",
        models: ['Designing Data-Intensive Applications', 'Learning JavaScript Design Patterns', 'System Design Guide', 'Python for Data Analysis', 'SQL Performance Explained', 'Clean Architecture in Practice', 'Fluent Python', 'Building Microservices'],
        allowStandalone: true,
      },
      {
        brand: 'MIT Press',
        models: ['Introduction to Algorithms', 'Deep Learning Foundations', 'Structure and Interpretation of Computer Programs', 'Computational Complexity', 'Reinforcement Learning'],
        allowStandalone: true,
      },
      {
        brand: 'Penguin',
        models: ['Atomic Habits', 'The Psychology of Money', 'Thinking Fast and Slow', 'The Art of Thinking Clearly', 'Sapiens A Brief History of Humankind', 'Meditations'],
        allowStandalone: true,
      },
      {
        brand: 'Manning',
        models: ['Grokking Algorithms', 'Node.js in Action', 'TypeScript Quickly', 'Data Structures Visualized', 'System Design Interview', 'Grokking Deep Learning'],
        allowStandalone: true,
      },
      {
        brand: 'Pragmatic',
        models: ['The Pragmatic Programmer', 'Seven Languages in Seven Weeks', 'Release It!', 'Designing Web APIs', 'Domain Modeling Made Functional'],
        allowStandalone: true,
      },
      {
        brand: 'No Starch Press',
        models: ['Python Crash Course', 'Automate the Boring Stuff with Python', 'Eloquent JavaScript', 'The Linux Command Line', 'Practical SQL'],
        allowStandalone: true,
      },
      {
        brand: 'Oxford Press',
        models: ['Discrete Mathematics', 'Probability and Statistics', 'Linear Algebra Explained', 'Algorithms and Complexity'],
        allowStandalone: true,
      },
      {
        brand: 'HarperCollins',
        models: ['Zero to One', 'The Lean Startup', 'Deep Work', 'Creative Problem Solving', 'The Innovators Dilemma'],
        allowStandalone: true,
      },
    ],
    variants: ['1st Edition', '2nd Edition', '3rd Edition', '4th Edition', 'Revised Edition', 'Workbook', 'Pocket Guide', 'Annotated Edition', '2026 Edition'],
    specs: ['Paperback', 'Hardcover', 'Illustrated', 'Study Guide', 'Collector Print', 'International Ed.', 'Spiral Bound'],
    finishes: ['Vol. 1', 'Vol. 2', 'Vol. 3', 'Complete Set', 'Desk Reference', 'Student Copy', 'Deluxe', 'Boxed'],
    descTemplate: (brand, model, spec, finish) =>
      `${model} published by ${brand} (${spec}, ${finish}) — practical examples, exercises, and reference material.`,
  },
};

function buildCategoryCombos(category, rand) {
  const bp = CATEGORY_BLUEPRINTS[category];
  const combos = [];

  for (const line of bp.lines) {
    const prefixes = line.omitBrandPrefix
      ? [null]
      : line.allowStandalone
        ? [line.brand, null]
        : [line.brand];

    const variants = line.variants || bp.variants;
    const specs = line.specs || bp.specs;
    const finishes = line.finishes || bp.finishes;

    for (const prefixBrand of prefixes) {
      for (const model of line.models) {
        for (const variant of variants) {
          for (const spec of specs) {
            for (const finish of finishes) {
              const modelLabel = variant ? `${model} ${variant}` : model;
              let name;
              if (category === 'Books') {
                name = prefixBrand
                  ? `${model} by ${prefixBrand} - ${variant} (${spec}, ${finish})`
                  : `${model} - ${variant} (${spec}, ${finish})`;
              } else {
                name = prefixBrand
                  ? `${prefixBrand} ${modelLabel} ${spec} ${finish}`
                  : `${modelLabel} ${spec} ${finish}`;
              }
              combos.push({
                name,
                brand: line.brand,
                modelLabel,
                spec,
                finish,
              });
            }
          }
        }
      }
    }
  }

  // Deterministic Fisher-Yates shuffle so brands, standalone model names, and variants mix naturally
  for (let i = combos.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = combos[i];
    combos[i] = combos[j];
    combos[j] = tmp;
  }

  return combos;
}

/**
 * Builds product combinations for an everyday-necessity category using the
 * department's shared brand, quality and packaging pools.
 */
function buildEssentialsCombos(dept, category, rand) {
  const combos = [];

  for (const brand of dept.brands) {
    for (const form of dept.forms) {
      for (const spec of dept.specs) {
        combos.push({
          name: `${brand} ${category} ${form} ${spec}`,
          brand,
          modelLabel: `${category} ${form}`,
          spec,
          finish: form,
        });
      }
    }
  }

  for (let i = combos.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = combos[i];
    combos[i] = combos[j];
    combos[j] = tmp;
  }

  return combos;
}

/**
 * Generates `count` deterministic, distinct, realistic Amazon-style products.
 * Deduplicates strictly using `normalizeCompact(name)` so no two products ever
 * collide under search normalization.
 *
 * @param {number} [count=DEFAULT_PRODUCT_COUNT]
 * @returns {Array<object>}
 */
function generateProducts(count = DEFAULT_PRODUCT_COUNT) {
  const rand = createRng(20261211);
  const products = [];
  const usedNames = new Set();

  const addProduct = (entry) => {
    const key = normalizeCompact(entry.name);
    if (!key || usedNames.has(key)) {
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

  // 1. Seed flagship products first (id=1 remains 'Apple iPhone 15')
  for (const item of FLAGSHIP_PRODUCTS) {
    if (products.length >= count) {
      break;
    }
    addProduct(item);
  }

  // 2. Build rich combinatorial pools per category
  const discounts = [0, 0, 5, 10, 12, 15, 18, 20, 25, 30, 35];
  const categoryIterators = [
    ...BASE_CATEGORIES.map((category) => {
      const bp = CATEGORY_BLUEPRINTS[category];
      return {
        category,
        price: bp.basePrice,
        combos: buildCategoryCombos(category, rand),
        cursor: 0,
        describe: (item) => bp.descTemplate(item.brand, item.modelLabel, item.spec, item.finish),
      };
    }),
    ...ESSENTIALS_DEPARTMENTS.flatMap((dept) =>
      dept.categories.map((category) => ({
        category,
        price: dept.price,
        combos: buildEssentialsCombos(dept, category, rand),
        cursor: 0,
        describe: (item) =>
          `${item.brand} ${item.modelLabel} in ${item.spec}. ${dept.department} essential chosen for dependable everyday quality and value.`,
      }))
    ),
  ];

  while (products.length < count) {
    let addedInCycle = false;

    for (const iter of categoryIterators) {
      if (products.length >= count) {
        break;
      }

      const { category, combos } = iter;
      if (iter.cursor >= combos.length) {
        continue;
      }

      while (iter.cursor < combos.length) {
        const item = combos[iter.cursor];
        iter.cursor += 1;

        const [minP, maxP] = iter.price;
        const price = Math.round(minP + rand() * (maxP - minP));
        const discount = discounts[Math.floor(rand() * discounts.length)];
        const rating = Number((3.7 + rand() * 1.3).toFixed(1));
        const stock = Math.floor(5 + rand() * 140);

        if (
          addProduct({
            name: item.name,
            category,
            brand: item.brand,
            price,
            discount,
            rating: Math.min(5.0, rating),
            stock,
            description: iter.describe(item),
          })
        ) {
          addedInCycle = true;
          break;
        }
      }
    }

    if (!addedInCycle) {
      break;
    }
  }

  if (products.length < count) {
    throw new Error(
      `Only generated ${products.length} unique products out of requested ${count}. Expand CATEGORY_BLUEPRINTS.`
    );
  }

  return products;
}

function writeDefaultDataset() {
  const count = Number(process.argv[2]) || DEFAULT_PRODUCT_COUNT;
  const dataDir = path.join(__dirname, '..', 'data');
  const outputPath = path.join(dataDir, 'products.json.gz');
  const legacyPath = path.join(dataDir, 'products.json');
  fs.mkdirSync(dataDir, { recursive: true });

  const products = generateProducts(count);
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(products)), { level: 9 });
  fs.writeFileSync(outputPath, compressed);
  fs.rmSync(legacyPath, { force: true });

  const categoryCounts = products.reduce((acc, p) => {
    acc[p.category] = (acc[p.category] || 0) + 1;
    return acc;
  }, {});
  const sizeMb = (fs.statSync(outputPath).size / (1024 * 1024)).toFixed(2);
  console.log(
    `Generated ${products.length.toLocaleString()} distinct products (${sizeMb} MB compressed) -> ${outputPath}`
  );
  console.log('Category distribution:', categoryCounts);
}

if (require.main === module) {
  writeDefaultDataset();
}

module.exports = {
  CATEGORIES,
  CATEGORY_IMAGES,
  CATALOG_AISLES,
  CATALOG_DEPARTMENTS,
  CATEGORY_DEPARTMENTS,
  CATEGORY_AISLES,
  DEFAULT_PRODUCT_COUNT,
  generateProducts,
};
