import type {
  AllergenTag,
  CouponOffer,
  MenuItem,
  Restaurant,
  SpiceLevel,
} from '../src/shared/types.ts';

interface RawMenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  price: number;
  isVeg: boolean;
  isBestseller?: boolean;
  prepMins: number;
  calories: number;
  isJainFriendly?: boolean;
  spiceLevel?: SpiceLevel;
  allergens?: AllergenTag[];
  isAvailable?: boolean;
}

interface RawRestaurant {
  id: string;
  name: string;
  cuisines: string[];
  rating: number;
  deliveryMins: number;
  distanceKm: number;
  avgCostForOne: number;
  minOrderValue?: number;
  isOpen?: boolean;
  closingTime?: string;
  imageUrl: string;
  locality: string;
  offerBanner: string;
  menu: RawMenuItem[];
}

function enrichMenuItem(item: RawMenuItem): MenuItem {
  const lower = `${item.name} ${item.description}`.toLowerCase();
  const allergens: AllergenTag[] = item.allergens ? [...item.allergens] : [];
  if (allergens.length === 0) {
    if (
      lower.includes('paneer') ||
      lower.includes('cheese') ||
      lower.includes('butter') ||
      lower.includes('raita') ||
      lower.includes('coffee') ||
      lower.includes('milk') ||
      lower.includes('shake') ||
      lower.includes('cream') ||
      lower.includes('ghee') ||
      lower.includes('waffle')
    ) {
      allergens.push('Dairy');
    }
    if (
      lower.includes('burger') ||
      lower.includes('pizza') ||
      lower.includes('bread') ||
      lower.includes('roll') ||
      lower.includes('paratha') ||
      lower.includes('naan') ||
      lower.includes('noodles') ||
      lower.includes('momo') ||
      lower.includes('maggi') ||
      lower.includes('sandwich') ||
      lower.includes('toast') ||
      lower.includes('waffle') ||
      lower.includes('brownie')
    ) {
      allergens.push('Gluten');
    }
    if (lower.includes('peanut') || lower.includes('walnut') || lower.includes('hazelnut')) {
      allergens.push('Nuts');
    }
    if (lower.includes('soya') || lower.includes('schezwan') || lower.includes('manchurian')) {
      allergens.push('Soy');
    }
    if (lower.includes('egg')) {
      allergens.push('Egg');
    }
  }

  const spiceLevel: SpiceLevel =
    item.spiceLevel ||
    (lower.includes('peri-peri') ||
    lower.includes('chilli') ||
    lower.includes('schezwan') ||
    lower.includes('spicy') ||
    lower.includes('arrabbiata') ||
    lower.includes('tadka')
      ? 'Spicy'
      : lower.includes('jamun') ||
          lower.includes('coffee') ||
          lower.includes('shake') ||
          lower.includes('waffle') ||
          lower.includes('brownie') ||
          lower.includes('cheesecake') ||
          lower.includes('idli') ||
          lower.includes('margherita')
        ? 'Mild'
        : 'Medium');

  const isJainFriendly =
    item.isJainFriendly ??
    (item.isVeg &&
      !lower.includes('onion') &&
      !lower.includes('garlic') &&
      !lower.includes('potato') &&
      !lower.includes('aloo'));

  return {
    ...item,
    isJainFriendly,
    spiceLevel,
    allergens,
    isAvailable: item.isAvailable ?? true,
  };
}

const RAW_RESTAURANTS: RawRestaurant[] = [
  {
    id: 'rest-biryani-craft',
    name: 'Nizam Handi Biryani House',
    cuisines: ['Biryani', 'Mughlai', 'Kebabs'],
    rating: 4.5,
    deliveryMins: 24,
    distanceKm: 1.8,
    avgCostForOne: 130,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '11:45 PM',
    imageUrl: '/src/assets/images/rest_biryani_house_1796627171458.jpg',
    locality: 'Infocity Road, Bhubaneswar',
    offerBanner: 'Flat ₹60 off above ₹299 with CAMPUS60',
    menu: [
      {
        id: 'bh-1',
        restaurantId: 'rest-biryani-craft',
        name: 'Student Mini Chicken Dum Biryani',
        description: 'Saffron basmati rice layered with spiced chicken, served with raita.',
        category: 'Biryani Bowls',
        price: 119,
        isVeg: false,
        isBestseller: true,
        prepMins: 15,
        calories: 560,
      },
      {
        id: 'bh-2',
        restaurantId: 'rest-biryani-craft',
        name: 'Subz Paneer Dum Biryani',
        description: 'Chargrilled paneer cubes and aromatic vegetables slow-cooked in dum.',
        category: 'Biryani Bowls',
        price: 109,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 14,
        calories: 490,
      },
      {
        id: 'bh-3',
        restaurantId: 'rest-biryani-craft',
        name: 'Double Egg Masala Biryani',
        description: 'Two roasted masala eggs over fragrant Hyderabadi rice and salan.',
        category: 'Biryani Bowls',
        price: 99,
        isVeg: false,
        prepMins: 12,
        calories: 510,
      },
      {
        id: 'bh-4',
        restaurantId: 'rest-biryani-craft',
        name: 'Tandoori Chicken Roll & Mint Dip',
        description: 'Flaky paratha wrapped with smoky shredded chicken and pickled onions.',
        category: 'Quick Combos',
        price: 89,
        isVeg: false,
        prepMins: 10,
        calories: 390,
      },
      {
        id: 'bh-5',
        restaurantId: 'rest-biryani-craft',
        name: 'Paneer Tikka Rumali Wrap',
        description: 'Soft rumali roti filled with spicy malai paneer tikka.',
        category: 'Quick Combos',
        price: 85,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 10,
        calories: 370,
      },
      {
        id: 'bh-6',
        restaurantId: 'rest-biryani-craft',
        name: 'Gulab Jamun & Masala Chaas',
        description: 'Two warm khoya jamuns paired with chilled spiced buttermilk.',
        category: 'Desserts & Drinks',
        price: 59,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 5,
        calories: 280,
      },
    ],
  },
  {
    id: 'rest-campus-grill',
    name: 'Hostel Smash Burger & Grill',
    cuisines: ['Burgers', 'American', 'Sandwiches'],
    rating: 4.4,
    deliveryMins: 19,
    distanceKm: 1.2,
    avgCostForOne: 115,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '12:30 AM',
    imageUrl: '/src/assets/images/rest_campus_burger_1796627172224.jpg',
    locality: 'Patia Square, Bhubaneswar',
    offerBanner: 'Free campus gate delivery above ₹249',
    menu: [
      {
        id: 'cg-1',
        restaurantId: 'rest-campus-grill',
        name: 'Classic Crispy Chicken Smash Burger',
        description: 'Juicy seared chicken patty, cheddar slice, house chipotle sauce in brioche.',
        category: 'Burgers',
        price: 105,
        isVeg: false,
        isBestseller: true,
        prepMins: 12,
        calories: 480,
      },
      {
        id: 'cg-2',
        restaurantId: 'rest-campus-grill',
        name: 'Herb Aloo & Cheese Melt Burger',
        description: 'Crispy spiced potato-corn patty with double melted cheddar and pickles.',
        category: 'Burgers',
        price: 89,
        isVeg: true,
        isBestseller: true,
        prepMins: 10,
        calories: 420,
      },
      {
        id: 'cg-3',
        restaurantId: 'rest-campus-grill',
        name: 'Peri-Peri Paneer Club Sandwich',
        description: 'Triple-layered grilled multigrain toast with peri-peri paneer and slaw.',
        category: 'Sandwiches',
        price: 95,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 10,
        calories: 410,
      },
      {
        id: 'cg-4',
        restaurantId: 'rest-campus-grill',
        name: 'Double Cheddar Egg & Chicken Melt',
        description: 'High-protein grilled chicken and fried egg sandwich with garlic aioli.',
        category: 'Sandwiches',
        price: 125,
        isVeg: false,
        prepMins: 12,
        calories: 540,
      },
      {
        id: 'cg-5',
        restaurantId: 'rest-campus-grill',
        name: 'Loaded Masala Fries Box',
        description: 'Crisp skin-on fries dusted with peri-peri spice and cheese drizzle.',
        category: 'Sides & Drinks',
        price: 75,
        isVeg: true,
        prepMins: 8,
        calories: 360,
      },
      {
        id: 'cg-6',
        restaurantId: 'rest-campus-grill',
        name: 'Hazelnut Cold Coffee (350ml)',
        description: 'Chilled espresso blend with roasted hazelnut syrup and milk.',
        category: 'Sides & Drinks',
        price: 69,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 5,
        calories: 210,
      },
    ],
  },
  {
    id: 'rest-woodfire-slice',
    name: 'OvenCraft Campus Pizzeria',
    cuisines: ['Pizza', 'Italian', 'Garlic Bread'],
    rating: 4.6,
    deliveryMins: 26,
    distanceKm: 2.1,
    avgCostForOne: 145,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '11:30 PM',
    imageUrl: '/src/assets/images/rest_woodfire_pizza_1796627173344.jpg',
    locality: 'KIIT Road, Bhubaneswar',
    offerBanner: '20% off group orders above ₹350 with HOSTELPARTY',
    menu: [
      {
        id: 'oc-1',
        restaurantId: 'rest-woodfire-slice',
        name: 'Personal Woodfire Margherita (7")',
        description: 'Hand-stretched sourdough crust with San Marzano sauce, mozzarella, basil.',
        category: 'Personal Pizzas',
        price: 119,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 14,
        calories: 470,
      },
      {
        id: 'oc-2',
        restaurantId: 'rest-woodfire-slice',
        name: 'Peri-Peri Paneer Personal Pizza (7")',
        description: 'Charred peri-peri paneer cubes, red onion, jalapenos, and mozzarella.',
        category: 'Personal Pizzas',
        price: 139,
        isVeg: true,
        isBestseller: true,
        prepMins: 15,
        calories: 530,
      },
      {
        id: 'oc-3',
        restaurantId: 'rest-woodfire-slice',
        name: 'Smoked BBQ Chicken Pizza (7")',
        description: 'Barbecue pulled chicken, caramelized onions, and aged mozzarella.',
        category: 'Personal Pizzas',
        price: 149,
        isVeg: false,
        prepMins: 15,
        calories: 560,
      },
      {
        id: 'oc-4',
        restaurantId: 'rest-woodfire-slice',
        name: 'Cheesy Garlic Breadsticks (4 pcs)',
        description: 'Herb-butter baked dough sticks with spicy marinara dip.',
        category: 'Sides',
        price: 89,
        isVeg: true,
        prepMins: 10,
        calories: 380,
      },
      {
        id: 'oc-5',
        restaurantId: 'rest-woodfire-slice',
        name: 'Arrabbiata Penne Bowl',
        description: 'Spicy garlic tomato penne tossed with olives and parmesan.',
        category: 'Pasta',
        price: 129,
        isVeg: true,
        prepMins: 14,
        calories: 490,
      },
    ],
  },
  {
    id: 'rest-kathi-bowls',
    name: 'Campus Bowl & Kathi Co.',
    cuisines: ['Rolls', 'Healthy Bowls', 'North Indian'],
    rating: 4.3,
    deliveryMins: 21,
    distanceKm: 1.4,
    avgCostForOne: 110,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '11:00 PM',
    imageUrl: '/src/assets/images/rest_rolls_bowls_1796627173227.jpg',
    locality: 'GEC Hostel Link Road',
    offerBanner: 'Best value under ₹120 per student',
    menu: [
      {
        id: 'kb-1',
        restaurantId: 'rest-kathi-bowls',
        name: 'Kolkata Double Egg Chicken Kathi Roll',
        description: 'Crispy laccha paratha layered with egg and spiced bhuna chicken.',
        category: 'Kathi Rolls',
        price: 109,
        isVeg: false,
        isBestseller: true,
        prepMins: 10,
        calories: 490,
      },
      {
        id: 'kb-2',
        restaurantId: 'rest-kathi-bowls',
        name: 'Achari Paneer & Soya Kathi Roll',
        description: 'Tangy pickled paneer and high-protein soya chunks in warm paratha.',
        category: 'Kathi Rolls',
        price: 95,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 10,
        calories: 430,
      },
      {
        id: 'kb-3',
        restaurantId: 'rest-kathi-bowls',
        name: 'Tandoori Paneer Protein Rice Bowl',
        description: '42g protein bowl with grilled paneer, jeera rice, mint chutney, salad.',
        category: 'Rice Bowls',
        price: 129,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 13,
        calories: 540,
      },
      {
        id: 'kb-4',
        restaurantId: 'rest-kathi-bowls',
        name: 'Butter Chicken & Mini Naan Bowl',
        description: 'Creamy tomato chicken makhani served over fragrant pulao rice.',
        category: 'Rice Bowls',
        price: 135,
        isVeg: false,
        prepMins: 13,
        calories: 590,
      },
      {
        id: 'kb-5',
        restaurantId: 'rest-kathi-bowls',
        name: 'Homestyle Rajma Chawal Box',
        description: 'Slow-simmered Punjabi rajma with steamed basmati rice and kachumber.',
        category: 'Rice Bowls',
        price: 89,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 9,
        calories: 440,
      },
    ],
  },
  {
    id: 'rest-wok-express',
    name: 'Wok & Momo Hostel Express',
    cuisines: ['Chinese', 'Momos', 'Noodles'],
    rating: 4.4,
    deliveryMins: 18,
    distanceKm: 0.9,
    avgCostForOne: 105,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '12:00 AM',
    imageUrl: '',
    locality: 'Patia College Square',
    offerBanner: 'Steamed Momos & Fried Rice combos from ₹79',
    menu: [
      {
        id: 'wm-1',
        restaurantId: 'rest-wok-express',
        name: 'Darjeeling Chicken Steamed Momos (8 pcs)',
        description: 'Juicy minced chicken momos served with fiery red garlic chutney.',
        category: 'Momos',
        price: 89,
        isVeg: false,
        isBestseller: true,
        prepMins: 10,
        calories: 360,
      },
      {
        id: 'wm-2',
        restaurantId: 'rest-wok-express',
        name: 'Kurkure Paneer Schezwan Momos (6 pcs)',
        description: 'Crispy panko-crusted paneer momos tossed with Schezwan mayo.',
        category: 'Momos',
        price: 99,
        isVeg: true,
        isBestseller: true,
        prepMins: 12,
        calories: 410,
      },
      {
        id: 'wm-3',
        restaurantId: 'rest-wok-express',
        name: 'Veg Hakka Noodles & Manchurian Box',
        description: 'Wok-tossed street-style noodles paired with 4 veg Manchurian balls.',
        category: 'Wok Combos',
        price: 115,
        isVeg: true,
        prepMins: 13,
        calories: 520,
      },
      {
        id: 'wm-4',
        restaurantId: 'rest-wok-express',
        name: 'Chilli Chicken & Burnt Garlic Rice',
        description: 'Crispy boneless chilli chicken over aromatic burnt garlic fried rice.',
        category: 'Wok Combos',
        price: 139,
        isVeg: false,
        prepMins: 14,
        calories: 580,
      },
      {
        id: 'wm-5',
        restaurantId: 'rest-wok-express',
        name: 'Double Egg Schezwan Fried Rice',
        description: 'Smoky wok-fried rice with scrambled eggs and spring onions.',
        category: 'Wok Combos',
        price: 95,
        isVeg: false,
        prepMins: 10,
        calories: 460,
      },
    ],
  },
  {
    id: 'rest-udupi-tiffin',
    name: 'Udupi Campus Tiffin & Dosa',
    cuisines: ['South Indian', 'Dosa', 'Breakfast'],
    rating: 4.5,
    deliveryMins: 16,
    distanceKm: 1.1,
    avgCostForOne: 85,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '10:30 PM',
    imageUrl: '',
    locality: 'Chandrasekharpur Main Road',
    offerBanner: 'Pocket-friendly meals under ₹100 all day',
    menu: [
      {
        id: 'ut-1',
        restaurantId: 'rest-udupi-tiffin',
        name: 'Ghee Podi Masala Dosa',
        description: 'Crisp fermented crepe roasted in pure ghee with spicy gun powder & potato.',
        category: 'Dosas',
        price: 89,
        isVeg: true,
        isBestseller: true,
        prepMins: 9,
        calories: 390,
      },
      {
        id: 'ut-2',
        restaurantId: 'rest-udupi-tiffin',
        name: 'Mysore Cheese Paneer Dosa',
        description: 'Red garlic chutney spread dosa stuffed with grated paneer and cheddar.',
        category: 'Dosas',
        price: 109,
        isVeg: true,
        prepMins: 11,
        calories: 460,
      },
      {
        id: 'ut-3',
        restaurantId: 'rest-udupi-tiffin',
        name: '3 Idli & 2 Medu Vada Sambar Box',
        description: 'Fluffy steamed idlis and crispy lentil vadas with coconut chutney.',
        category: 'Tiffin Boxes',
        price: 75,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 7,
        calories: 350,
      },
      {
        id: 'ut-4',
        restaurantId: 'rest-udupi-tiffin',
        name: 'Onion Tomato Uttapam Duo',
        description: 'Two thick rice-lentil pancakes topped with caramelized onions & chillies.',
        category: 'Tiffin Boxes',
        price: 85,
        isVeg: true,
        prepMins: 10,
        calories: 370,
      },
      {
        id: 'ut-5',
        restaurantId: 'rest-udupi-tiffin',
        name: 'South Indian Filter Coffee Flask (2 Cups)',
        description: 'Freshly brewed Kumbakonam degree decoction with frothy milk.',
        category: 'Beverages',
        price: 65,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 5,
        calories: 140,
      },
    ],
  },
  {
    id: 'rest-dhaba-thali',
    name: 'Hostel Mess & Punjabi Thali',
    cuisines: ['Thalis', 'North Indian', 'Paratha'],
    rating: 4.2,
    deliveryMins: 25,
    distanceKm: 2.0,
    avgCostForOne: 125,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '11:00 PM',
    imageUrl: '',
    locality: 'Sailashree Vihar, Bhubaneswar',
    offerBanner: 'Full student thalis + extra rotis at ₹119',
    menu: [
      {
        id: 'dt-1',
        restaurantId: 'rest-dhaba-thali',
        name: 'Student Economy Veg Thali',
        description: 'Paneer butter masala, dal tadka, jeera rice, 3 butter rotis, salad.',
        category: 'Thalis',
        price: 119,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 14,
        calories: 640,
      },
      {
        id: 'dt-2',
        restaurantId: 'rest-dhaba-thali',
        name: 'Hostel Special Chicken Curry Thali',
        description: 'Home-style chicken curry, dal fry, steamed rice, 3 phulkas, pickle.',
        category: 'Thalis',
        price: 145,
        isVeg: false,
        isBestseller: true,
        prepMins: 15,
        calories: 710,
      },
      {
        id: 'dt-3',
        restaurantId: 'rest-dhaba-thali',
        name: '2 Aloo Pyaaz Stuffed Parathas & Curd',
        description: 'Tandoor-baked crisp stuffed parathas with Amul butter and raita.',
        category: 'Parathas',
        price: 95,
        isVeg: true,
        prepMins: 11,
        calories: 520,
      },
      {
        id: 'dt-4',
        restaurantId: 'rest-dhaba-thali',
        name: 'Egg Bhurji & 4 Tawa Roti Combo',
        description: 'Spiced 3-egg bhurji cooked with tomatoes and green chillies.',
        category: 'Quick Combos',
        price: 105,
        isVeg: false,
        prepMins: 10,
        calories: 480,
      },
      {
        id: 'dt-5',
        restaurantId: 'rest-dhaba-thali',
        name: 'Chole Bhature Plate (2 pcs)',
        description: 'Fluffy golden bhature with Amritsari pindi chole and pickled onions.',
        category: 'Quick Combos',
        price: 99,
        isVeg: true,
        prepMins: 10,
        calories: 590,
      },
    ],
  },
  {
    id: 'rest-chai-night',
    name: 'Midnight Chai & Maggie Canteen',
    cuisines: ['Beverages', 'Late-Night', 'Snacks'],
    rating: 4.6,
    deliveryMins: 14,
    distanceKm: 0.6,
    avgCostForOne: 75,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '03:00 AM',
    imageUrl: '',
    locality: 'Outside GEC Main Gate',
    offerBanner: 'Open until 3:00 AM for exam & coding nights',
    menu: [
      {
        id: 'cn-1',
        restaurantId: 'rest-chai-night',
        name: 'Cheese Corn Masala Maggi Bowl',
        description: 'Double-pack masala Maggi loaded with sweet corn and melted cheddar.',
        category: 'Night Fuel',
        price: 79,
        isVeg: true,
        isBestseller: true,
        prepMins: 8,
        calories: 380,
      },
      {
        id: 'cn-2',
        restaurantId: 'rest-chai-night',
        name: 'Egg Bhurji Tadka Maggi',
        description: 'Spicy street-style Maggi tossed with scrambled egg and butter.',
        category: 'Night Fuel',
        price: 89,
        isVeg: false,
        prepMins: 8,
        calories: 420,
      },
      {
        id: 'cn-3',
        restaurantId: 'rest-chai-night',
        name: 'Bun Maska & Adrak Chai Flask (2 Cups)',
        description: 'Toasted sweet milk bun slathered in butter with hot ginger chai.',
        category: 'Night Fuel',
        price: 69,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 6,
        calories: 290,
      },
      {
        id: 'cn-4',
        restaurantId: 'rest-chai-night',
        name: 'Bombay Grill Cheese Toastie',
        description: 'Green chutney, capsicum, onion, and spiced potato grilled crisp.',
        category: 'Snacks',
        price: 75,
        isVeg: true,
        prepMins: 7,
        calories: 320,
      },
      {
        id: 'cn-5',
        restaurantId: 'rest-chai-night',
        name: 'Belgian Chocolate Thick Shake (350ml)',
        description: 'Creamy dark chocolate ice cream blended thick in a sealed bottle.',
        category: 'Beverages',
        price: 99,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 5,
        calories: 340,
      },
    ],
  },
  {
    id: 'rest-fit-macros',
    name: 'Hostel Fit Macros & Wraps',
    cuisines: ['Healthy Bowls', 'Salads', 'High Protein'],
    rating: 4.5,
    deliveryMins: 22,
    distanceKm: 1.7,
    avgCostForOne: 140,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '11:00 PM',
    imageUrl: '',
    locality: 'DLF Cybercity Road, Patia',
    offerBanner: 'Macro-counted student bowls from ₹119',
    menu: [
      {
        id: 'fm-1',
        restaurantId: 'rest-fit-macros',
        name: 'Peri-Peri Chicken Quinoa & Rice Bowl',
        description: '180g grilled chicken breast, herb brown rice, roasted veggies, yogurt dip.',
        category: 'Protein Bowls',
        price: 149,
        isVeg: false,
        isBestseller: true,
        prepMins: 14,
        calories: 470,
      },
      {
        id: 'fm-2',
        restaurantId: 'rest-fit-macros',
        name: 'Smoked Paneer & Chickpea Macro Salad',
        description: '36g protein bowl with spiced paneer, boiled chickpeas, crisp greens.',
        category: 'Protein Bowls',
        price: 129,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 11,
        calories: 410,
      },
      {
        id: 'fm-3',
        restaurantId: 'rest-fit-macros',
        name: '4-Egg White & Avocado Wheat Wrap',
        description: 'High-protein whole wheat wrap with peppered egg whites and salsa.',
        category: 'Wraps',
        price: 115,
        isVeg: false,
        prepMins: 10,
        calories: 360,
      },
      {
        id: 'fm-4',
        restaurantId: 'rest-fit-macros',
        name: 'Peanut Butter Banana Whey Smoothie',
        description: '25g whey protein blended with roasted peanut butter, oats, and banana.',
        category: 'Smoothies',
        price: 119,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 6,
        calories: 330,
      },
      {
        id: 'fm-5',
        restaurantId: 'rest-fit-macros',
        name: 'Roasted Sweet Potato & Hummus Plate',
        description: 'Baked spiced sweet potato wedges with garlic hummus and pita.',
        category: 'Wraps',
        price: 109,
        isVeg: true,
        prepMins: 10,
        calories: 350,
      },
    ],
  },
  {
    id: 'rest-sweet-crave',
    name: 'Campus Crave Desserts & Waffles',
    cuisines: ['Desserts', 'Waffles', 'Beverages'],
    rating: 4.7,
    deliveryMins: 20,
    distanceKm: 1.5,
    avgCostForOne: 105,
    minOrderValue: 149,
    isOpen: true,
    closingTime: '01:00 AM',
    imageUrl: '',
    locality: 'KIIT Square, Bhubaneswar',
    offerBanner: 'Birthday & hostel treat combos at ₹95',
    menu: [
      {
        id: 'sc-1',
        restaurantId: 'rest-sweet-crave',
        name: 'Triple Chocolate Belgian Waffle',
        description: 'Warm crispy waffle drizzled with dark, milk, and white chocolate.',
        category: 'Waffles',
        price: 119,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 10,
        calories: 440,
      },
      {
        id: 'sc-2',
        restaurantId: 'rest-sweet-crave',
        name: 'Warm Walnut Fudge Brownie & Ice Cream',
        description: 'Gooey dark cocoa brownie served with a tub of vanilla bean ice cream.',
        category: 'Desserts',
        price: 105,
        isVeg: true,
        isJainFriendly: true,
        isBestseller: true,
        prepMins: 8,
        calories: 410,
      },
      {
        id: 'sc-3',
        restaurantId: 'rest-sweet-crave',
        name: 'KitKat Crunch Oreo Shake',
        description: 'Chilled milkshake blended with Oreo cookies and KitKat crumble.',
        category: 'Beverages',
        price: 95,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 6,
        calories: 360,
      },
      {
        id: 'sc-4',
        restaurantId: 'rest-sweet-crave',
        name: 'Blueberry Cheesecake Jar (Eggless)',
        description: 'Layered cream cheese mousse, biscuit crumble, and blueberry compote.',
        category: 'Desserts',
        price: 125,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 5,
        calories: 380,
      },
      {
        id: 'sc-5',
        restaurantId: 'rest-sweet-crave',
        name: 'Lotus Biscoff Mini Pancake Stack (8 pcs)',
        description: 'Fluffy bite-sized pancakes glazed with warm Biscoff cookie spread.',
        category: 'Waffles',
        price: 129,
        isVeg: true,
        isJainFriendly: true,
        prepMins: 9,
        calories: 450,
      },
    ],
  },
];

export const INITIAL_CAMPUS_RESTAURANTS: Restaurant[] = RAW_RESTAURANTS.map((r) => ({
  ...r,
  prepMins: Math.round(r.deliveryMins * 0.6),
  minOrderValue: r.minOrderValue ?? 149,
  isOpen: r.isOpen ?? true,
  closingTime: r.closingTime ?? '11:30 PM',
  menu: r.menu.map(enrichMenuItem),
}));

export const CAMPUS_COUPONS: CouponOffer[] = [
  {
    code: 'CAMPUS60',
    title: 'Flat ₹60 Off Group Basket',
    description: 'Valid on combined campus circle orders of ₹299 or more.',
    minOrder: 299,
    discountType: 'flat',
    discountValue: 60,
    maxDiscount: 60,
  },
  {
    code: 'HOSTELPARTY',
    title: '20% Off Mega Circle Order',
    description: 'Save 20% up to ₹110 when your group subtotal crosses ₹350.',
    minOrder: 350,
    discountType: 'percent',
    discountValue: 20,
    maxDiscount: 110,
  },
  {
    code: 'SWIGGYZERO',
    title: 'Zero Delivery Fee Pass',
    description: 'Waives the ₹35 delivery fee on orders above ₹199.',
    minOrder: 199,
    discountType: 'free_delivery',
    discountValue: 35,
    maxDiscount: 35,
  },
  {
    code: 'NIGHTFUEL40',
    title: 'Flat ₹40 Off Study Orders',
    description: 'Valid on late-night or study group baskets above ₹220.',
    minOrder: 220,
    discountType: 'flat',
    discountValue: 40,
    maxDiscount: 40,
  },
];
