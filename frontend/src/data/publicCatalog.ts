export interface PublicRestaurantVenue {
  id: string;
  name: string;
  cuisine_type: string;
  description: string;
  opening_hours: string;
  location: string;
  image_url: string;
}

export interface PublicMenuCategory {
  id: string;
  name: string;
  slug: string;
  subtitle?: string;
}

export interface PublicMenuItem {
  id: string;
  name: string;
  description: string;
  price: string;
  image_url: string;
  category_slug: string;
  category_name: string;
  restaurant_id: string;
  restaurant_name: string;
  preparation_minutes: number;
  dietary_tags: string[];
  is_special: boolean;
}

export interface PublicSpaService {
  id: string;
  category: string;
  name: string;
  description: string;
  duration_minutes: number;
  price: string;
  image_url: string;
}

export const PUBLIC_RESTAURANTS: PublicRestaurantVenue[] = [
  {
    id: 'venue-lhorizon',
    name: "L'Horizon Signature Dining",
    cuisine_type: 'Contemporary Continental & Royal Grill',
    description:
      'Candlelit fine dining celebrating heritage cuts, alpine botanicals, and Grand Horizon cellar vintages.',
    opening_hours: '07:00 – 23:30 Daily',
    location: 'Ground Level Courtyard Wing',
    image_url: '/images/restaurant-interior.jpg',
  },
  {
    id: 'venue-brass-courtyard',
    name: 'The Brass Courtyard & Hearth',
    cuisine_type: 'Royal Pakistani, Charcoal BBQ & Artisanal Lounge',
    description:
      'Live charcoal tandoor theater, slow-cooked saffron handis, and botanical elixirs beneath limestone arches.',
    opening_hours: '12:00 – 01:00 Daily',
    location: 'Terrace Pavilion',
    image_url: '/images/restaurant-lounge.jpg',
  },
];

export const PUBLIC_MENU_CATEGORIES: PublicMenuCategory[] = [
  { id: 'cat-breakfast', name: 'Breakfast', slug: 'breakfast', subtitle: 'Morning viennoiserie, heritage plates & estate eggs' },
  { id: 'cat-starters', name: 'Starters', slug: 'starters', subtitle: 'Raw bar, artisanal burrata & warm brioche hors d’oeuvres' },
  { id: 'cat-soups', name: 'Soups', slug: 'soups', subtitle: 'Slow-simmered veloutes, bisques & clear consommes' },
  { id: 'cat-main-course', name: 'Main Course', slug: 'main-course', subtitle: 'Prime wagyu cuts, wild seafood & handcrafted pasta' },
  { id: 'cat-pakistani', name: 'Pakistani Cuisine', slug: 'pakistani-cuisine', subtitle: 'Copper-wok karahis, saffron dum biryani & royal handis' },
  { id: 'cat-continental', name: 'Continental', slug: 'continental', subtitle: 'Classic European cellar-paired preparations' },
  { id: 'cat-fast-food', name: 'Artisanal Bistro', slug: 'fast-food', subtitle: 'Brioche sliders, wood-fired flatbreads & truffle frites' },
  { id: 'cat-bbq', name: 'BBQ & Charcoal Grill', slug: 'bbq', subtitle: 'Binchotan & tandoor skewers finished with estate herbs' },
  { id: 'cat-desserts', name: 'Desserts', slug: 'desserts', subtitle: 'Patisserie mille-feuille, souffles & saffron kulfi' },
  { id: 'cat-beverages', name: 'Beverages', slug: 'beverages', subtitle: 'Botanical elixirs, single-estate espresso & kahwa' },
  { id: 'cat-special', name: 'Chef’s Special Menu', slug: 'special-menu', subtitle: 'Degustation journeys & celebratory banquet trays' },
];

type DishTuple = [string, string, number, number, string, string[], boolean, string];

const RAW_DISHES: DishTuple[] = [
  // Breakfast
  ['Brioche Eggs Royale & Smoked Salmon', 'breakfast', 28, 15, '/images/dish-breakfast.jpg', ['signature'], true, 'Toasted butter brioche, Scottish smoked salmon, poached farm eggs, and champagne hollandaise.'],
  ['Black Truffle Folded Omelette', 'breakfast', 26, 12, '/images/dish-breakfast.jpg', ['vegetarian', 'gluten_free'], false, 'Three-egg French omelette folded with aged Comté and shaved Périgord black truffle.'],
  ['Artisanal Viennoiserie Basket', 'breakfast', 22, 10, '/images/dish-breakfast.jpg', ['vegetarian'], false, 'Warm Normandy butter croissants, pain au chocolat, and wildflower honeycomb butter.'],
  ['Avocado & Poached Egg Sourdough', 'breakfast', 24, 12, '/images/dish-breakfast.jpg', ['vegetarian'], false, 'Charred country levain topped with crushed avocado, Aleppo pepper, and micro herbs.'],
  ['Lahori Halwa Puri & Chickpea Heritage Tray', 'breakfast', 29, 18, '/images/dish-breakfast.jpg', ['halal'], false, 'Crisp golden puris served with saffron suji halwa, spiced chana masala, and mango pickle.'],
  ['Cardamom Steel-Cut Oats & Fig Compote', 'breakfast', 19, 10, '/images/dish-breakfast.jpg', ['vegan'], false, 'Slow-cooked almond milk oats steeped in green cardamom with caramelized figs and pistachios.'],

  // Starters
  ['Hand-Cut Beef Tartare & Quail Yolk', 'starters', 34, 15, '/images/dish-continental.jpg', ['gluten_free'], false, 'Prime tenderloin tartare dressed in shallot confit, caperberries, and cured quail yolk.'],
  ['Burrata Pugliese & Heirloom Figs', 'starters', 27, 10, '/images/dish-continental.jpg', ['vegetarian', 'gluten_free'], false, 'Creamy Apulian burrata with roasted black figs, aged Modena balsamic, and pistachio crumble.'],
  ['Seared Hokkaido Scallops', 'starters', 38, 16, '/images/dish-continental.jpg', ['gluten_free'], true, 'Pan-roasted diver scallops over cauliflower silk with brown butter hazelnut emulsion.'],
  ['Crisp Prawn Kataifi & Saffron Aioli', 'starters', 31, 14, '/images/dish-continental.jpg', ['halal'], false, 'Wild tiger prawns wrapped in crisp kataifi pastry with lemon-saffron aioli.'],
  ['Truffle Brioche Bone Marrow Toast', 'starters', 29, 14, '/images/dish-steak.jpg', ['signature'], false, 'Roasted marrow glazed with parsley-caper gremolata over toasted brioche soldiers.'],

  // Soups
  ['Wild Mushroom & Black Truffle Veloute', 'soups', 24, 14, '/images/dish-soup.jpg', ['vegetarian'], true, 'Porcini and chanterelle cream finished tableside with truffle oil and brioche croutons.'],
  ['Roasted Lobster & Cognac Bisque', 'soups', 29, 16, '/images/dish-soup.jpg', ['gluten_free'], false, 'Velvety crustacean reduction flambéed with VSOP cognac and crème fraîche.'],
  ['Caramelized Shallot & Gruyere Broth', 'soups', 21, 15, '/images/dish-soup.jpg', ['vegetarian'], false, 'Slow-roasted onion consommé crowned with gratinated aged Gruyère crostini.'],
  ['Spiced Heirloom Tomato & Basil Consomme', 'soups', 19, 12, '/images/dish-soup.jpg', ['vegan', 'gluten_free'], false, 'Crystal-clear vine tomato essence infused with sweet basil and cold-pressed olive oil.'],

  // Main Course
  ['Charcoal-Grilled A5 Wagyu Tenderloin', 'main-course', 94, 28, '/images/dish-steak.jpg', ['gluten_free', 'signature'], true, '250g Miyazaki A5 tenderloin seared over binchotan charcoal with smoked bone marrow jus.'],
  ['Herb-Crusted Rack of Alpine Lamb', 'main-course', 68, 25, '/images/dish-continental.jpg', ['halal', 'gluten_free'], false, 'Pasture-raised lamb rack crusted in rosemary and Dijon with fondant potatoes.'],
  ['Pan-Seared Wild Norwegian Salmon', 'main-course', 54, 20, '/images/dish-continental.jpg', ['gluten_free'], false, 'Crisp-skinned Atlantic salmon over fennel purée, asparagus tips, and Champagne beurre blanc.'],
  ['Butter-Basted Dover Sole Meuniere', 'main-course', 72, 22, '/images/dish-continental.jpg', ['gluten_free'], false, 'Whole Dover sole filleted tableside with browned Normandy butter, capers, and parsley.'],
  ['Saffron Lobster Risotto Acquerello', 'main-course', 64, 24, '/images/dish-continental.jpg', ['gluten_free'], false, 'Aged Acquerello carnaroli rice simmered in saffron bisque with butter-poached lobster.'],
  ['Wild Morel & Chestnut Agnolotti', 'main-course', 44, 18, '/images/dish-continental.jpg', ['vegetarian'], false, 'Handmade pasta parcels glazed in roasted sage butter and 24-month Parmigiano Reggiano.'],

  // Pakistani Cuisine
  ['Royal Kashmiri Saffron Lamb Biryani', 'pakistani-cuisine', 42, 25, '/images/dish-biryani.jpg', ['halal', 'signature'], true, 'Aged basmati and braised lamb shoulder sealed in dum pastry with saffron and crispy shallots.'],
  ['Slow-Braised Shahi Mutton Nihari', 'pakistani-cuisine', 46, 30, '/images/dish-biryani.jpg', ['halal'], false, 'Overnight-simmered mutton shank in roasted spice marrow gravy with ginger julienne.'],
  ['Peshawari Copper-Wok Lamb Karahi', 'pakistani-cuisine', 48, 28, '/images/dish-biryani.jpg', ['halal', 'gluten_free'], false, 'Wok-seared tender lamb with vine tomatoes, cracked black pepper, and fresh coriander.'],
  ['Charcoal Murgh Makhani Butter Chicken', 'pakistani-cuisine', 38, 22, '/images/dish-biryani.jpg', ['halal'], false, 'Tandoor-roasted chicken tikka simmered in velvety fenugreek tomato makhani sauce.'],
  ['Smoked Black Lentil Dal Bukhara', 'pakistani-cuisine', 28, 20, '/images/dish-biryani.jpg', ['halal', 'vegetarian'], false, 'Whole black urad lentils slow-cooked for 18 hours with white butter and cream.'],
  ['Pistachio & Saffron Roghani Naan', 'pakistani-cuisine', 11, 10, '/images/dish-biryani.jpg', ['halal', 'vegetarian'], false, 'Clay-oven leavened flatbread brushed with saffron clarified butter and crushed pistachios.'],
  ['Sindhi Royal Prawn Masala Handi', 'pakistani-cuisine', 52, 24, '/images/dish-biryani.jpg', ['halal'], false, 'Jumbo Arabian Sea prawns folded into spiced caramelized onion and tamarind reduction.'],

  // Continental
  ['Duck Confit & Cherry Reduction', 'continental', 56, 24, '/images/dish-continental.jpg', ['gluten_free'], false, 'Crisp-skinned duck leg confit with black cherry port glaze and parsnip mousseline.'],
  ['Veal Milanese with Truffle Gremolata', 'continental', 58, 22, '/images/dish-continental.jpg', [], false, 'Bone-in milk-fed veal cutlet in golden sourdough crumb with wild rocket and lemon.'],
  ['Roasted Sea Bass & Fennel Bouillabaisse', 'continental', 62, 24, '/images/dish-continental.jpg', ['gluten_free'], false, 'Line-caught Mediterranean sea bass in saffron shellfish broth with rouille crouton.'],
  ['45-Day Dry-Aged Ribeye Cote de Boeuf', 'continental', 86, 28, '/images/dish-steak.jpg', ['gluten_free'], true, 'Char-grilled dry-aged ribeye carved with roasted garlic bulb and green peppercorn sauce.'],
  ['Provencal Vegetable & Goat Cheese Tart', 'continental', 36, 18, '/images/dish-continental.jpg', ['vegetarian'], false, 'Flaky puff pastry tart layered with heirloom courgettes, confit tomato, and chèvre.'],

  // Fast Food / Artisanal Bistro
  ['Wagyu Reserve Brioche Burger & Truffle Fries', 'fast-food', 36, 18, '/images/dish-steak.jpg', ['signature'], false, 'Dry-aged Wagyu patty, aged cheddar, caramelized onion jam, and Parmesan truffle frites.'],
  ['Grand Horizon Triple-Decker Club Sandwich', 'fast-food', 28, 14, '/images/dish-breakfast.jpg', ['halal'], false, 'Herb-roasted chicken breast, smoked turkey bacon, organic egg, and toasted brioche.'],
  ['Crispy Buttermilk Chicken Brioche Slider Trio', 'fast-food', 26, 15, '/images/dish-bbq.jpg', ['halal'], false, 'Three spiced crispy chicken sliders with pickled fennel slaw and smoked paprika aioli.'],
  ['Wood-Fired Burrata & Prosciutto Flatbread', 'fast-food', 30, 14, '/images/dish-continental.jpg', [], false, 'Blistered stone-oven flatbread topped with San Marzano tomatoes, basil, and burrata.'],
  ['Parmesan Rosemary Hand-Cut Pommes Frites', 'fast-food', 16, 10, '/images/dish-continental.jpg', ['vegetarian'], false, 'Double-cooked Kennebec potato fries tossed in rosemary sea salt and aged Parmigiano.'],

  // BBQ
  ['Charcoal Seekh Kebab & Pistachio Platter', 'bbq', 44, 22, '/images/dish-bbq.jpg', ['halal', 'signature'], true, 'Hand-minced lamb and beef skewers infused with crushed coriander and roasted pistachios.'],
  ['Smoked Peshawari Chapli & Lamb Chops', 'bbq', 54, 24, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false, 'Char-grilled French-trimmed lamb chops paired with spiced pomegranate chapli medallions.'],
  ['Saffron Malai Chicken Tikka Skewers', 'bbq', 38, 20, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false, 'Cream-and-cardamom marinated chicken morsels roasted over glowing white charcoal.'],
  ['Kastoori Reshmi Kebab & Mint Chutney', 'bbq', 36, 20, '/images/dish-bbq.jpg', ['halal'], false, 'Silky fenugreek-scented chicken kebabs served with tamarind and garden mint chutneys.'],
  ['Charred Giant King Prawns Tandoori', 'bbq', 58, 22, '/images/dish-bbq.jpg', ['halal', 'gluten_free'], false, 'Whole king prawns glazed in ajwain, Kashmiri chili, and charred Meyer lemon.'],
  ['Grand Horizon Mixed Charcoal Grill Feast', 'bbq', 96, 30, '/images/dish-bbq.jpg', ['halal'], true, 'Sharing brass platter of lamb chops, seekh kebabs, malai tikka, and saffron naan.'],

  // Desserts
  ['Valrhona Gold-Leaf Hazelnut Mille-Feuille', 'desserts', 24, 12, '/images/dish-dessert.jpg', ['vegetarian', 'signature'], true, 'Crisp caramelized puff layers filled with Piedmont hazelnut praline and Valrhona ganache.'],
  ['Warm Tahitian Vanilla Souffle', 'desserts', 22, 18, '/images/dish-dessert.jpg', ['vegetarian'], false, 'Baked-to-order airy vanilla bean soufflé served tableside with warm crème anglaise.'],
  ['Royal Pistachio Kulfi & Rose Falooda', 'desserts', 19, 10, '/images/dish-dessert.jpg', ['halal', 'vegetarian'], false, 'Reduced-milk saffron pistachio kulfi draped with rose vermicelli and basil seeds.'],
  ['Caramelized Saffron Creme Brulee', 'desserts', 20, 10, '/images/dish-dessert.jpg', ['vegetarian', 'gluten_free'], false, 'Silky saffron custard beneath a crackly torched demerara sugar crust.'],
  ['Single-Origin Chocolate Fondant', 'desserts', 23, 14, '/images/dish-dessert.jpg', ['vegetarian'], false, 'Warm 70% dark cacao molten cake paired with Madagascar vanilla bean gelato.'],
  ['Artisanal Sorbet & Seasonal Berries', 'desserts', 18, 8, '/images/dish-dessert.jpg', ['vegan', 'gluten_free'], false, 'Trio of wild raspberry, Alphonso mango, and yuzu sorbets with macerated berries.'],

  // Beverages
  ['Saffron Citrus Botanical Elixir', 'beverages', 18, 5, '/images/dish-mocktail.jpg', ['non_alcoholic', 'signature'], true, 'Cold-infused Kashmiri saffron, yuzu blossom, blood orange, and sparkling alpine water.'],
  ['Smoked Rosemary & Blood Orange Spritz', 'beverages', 19, 5, '/images/dish-mocktail.jpg', ['non_alcoholic'], false, 'Torched garden rosemary aroma balanced with Sicilian blood orange and botanical bitters.'],
  ['Single-Estate Double Espresso Macchiato', 'beverages', 9, 4, '/images/dish-mocktail.jpg', ['vegan'], false, 'Ethiopian highland single-origin double ristretto textured with velvety micro-foam.'],
  ['Peshawari Cardamom Kahwa Reserve Pot', 'beverages', 14, 6, '/images/dish-mocktail.jpg', ['vegan', 'gluten_free'], false, 'Fragrant green tea brewed with crushed cardamom pods, cinnamon bark, and slivered almonds.'],
  ['Velvet Salted Pistachio Cold Brew', 'beverages', 13, 5, '/images/dish-mocktail.jpg', ['vegetarian'], false, '16-hour cold-steeped Arabica topped with lightly salted roasted pistachio cream.'],
  ['Sparkling Alpine Spring Carafe (750ml)', 'beverages', 12, 3, '/images/dish-mocktail.jpg', ['vegan', 'gluten_free'], false, 'Chilled Swiss glacial sparkling mineral water served with fresh citrus slices.'],

  // Special Menu
  ['Chef Laurent Five-Course Tasting Journey', 'special-menu', 185, 45, '/images/dish-continental.jpg', ['signature'], true, 'Seasonal Michelin-caliber progression featuring scallops, truffle consommé, and A5 Wagyu.'],
  ['Imperial Wagyu & Black Truffle Degustation', 'special-menu', 145, 35, '/images/dish-steak.jpg', ['gluten_free', 'signature'], true, 'Dual tasting of dry-aged ribeye and Miyazaki Wagyu paired with shaved winter black truffle.'],
  ['Royal Heritage Subcontinental Banquet Tray', 'special-menu', 130, 35, '/images/dish-biryani.jpg', ['halal', 'signature'], true, 'Curated royal feast of saffron biryani, shahi nihari, lamb chops, and pistachio kulfi.'],
  ['Midnight In-Suite Champagne & Caviar Service', 'special-menu', 210, 20, '/images/dish-mocktail.jpg', ['signature'], true, '30g Oscietra caviar with warm buckwheat blinis, crème fraîche, and zero-proof vintage cuvée.'],
];

const CAT_NAME_MAP = new Map(PUBLIC_MENU_CATEGORIES.map((c) => [c.slug, c.name]));

export const PUBLIC_MENU_ITEMS: PublicMenuItem[] = RAW_DISHES.map(
  ([name, catSlug, price, prepMins, img, tags, isSpecial, desc], idx) => {
    const isCourtyard = ['pakistani-cuisine', 'fast-food', 'bbq', 'beverages'].includes(catSlug);
    return {
      id: `dish-${idx + 1}`,
      name,
      description: desc,
      price: price.toFixed(2),
      image_url: img,
      category_slug: catSlug,
      category_name: CAT_NAME_MAP.get(catSlug) || catSlug,
      restaurant_id: isCourtyard ? 'venue-brass-courtyard' : 'venue-lhorizon',
      restaurant_name: isCourtyard ? 'The Brass Courtyard & Hearth' : "L'Horizon Signature Dining",
      preparation_minutes: prepMins,
      dietary_tags: tags,
      is_special: isSpecial,
    };
  }
);

export const PUBLIC_SPA_SERVICES: PublicSpaService[] = [
  {
    id: 'spa-1',
    category: 'Thermal Rituals',
    name: 'Alpine Basalt Hot Stone Ceremony',
    description:
      '90-minute warmed river basalt stone therapy melting deep muscular tension with Swiss cedarwood and juniper essential oils.',
    duration_minutes: 90,
    price: '240.00',
    image_url: '/images/spa-sanctuary.jpg',
  },
  {
    id: 'spa-2',
    category: 'Facial Atelier',
    name: '24K Champagne Gold Cellular Lift',
    description:
      'Restorative cryo-sculpting facial infused with Swiss botanical peptides, hyaluronic nectar, and micro-gold radiance serum.',
    duration_minutes: 75,
    price: '290.00',
    image_url: '/images/spa-sanctuary.jpg',
  },
  {
    id: 'spa-3',
    category: 'Couples Sanctuary',
    name: 'Private Thermal Suite & Hammam',
    description:
      'Two-hour private marble steam hammam, mineral infinity plunge access, and synchronized aromatherapy massage for two.',
    duration_minutes: 120,
    price: '480.00',
    image_url: '/images/pool-thermal.jpg',
  },
  {
    id: 'spa-4',
    category: 'Holistic Massage',
    name: 'Deep Architectural Recovery Massage',
    description:
      'Precision myofascial bodywork and warm arnica compress ritual tailored for jet-lag recovery and deep postural release.',
    duration_minutes: 60,
    price: '195.00',
    image_url: '/images/spa-sanctuary.jpg',
  },
];

export const PUBLIC_SPA_SLOTS: Array<{ time: string; available: boolean }> = [
  { time: '09:00', available: true },
  { time: '10:30', available: true },
  { time: '12:00', available: true },
  { time: '14:00', available: true },
  { time: '15:30', available: false },
  { time: '17:00', available: true },
  { time: '18:30', available: true },
  { time: '20:00', available: true },
];
