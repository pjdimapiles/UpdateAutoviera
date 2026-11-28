import { VehicleCondition, VehicleListing } from '../types/marketplace';

export const SHOWROOM_IMAGE_POOL = {
  porscheFront: '/src/assets/images/porsche_gt3_front_1795720143595.jpg',
  porscheInterior: '/src/assets/images/porsche_gt3_interior_1795720144287.jpg',
  heroCoupe: '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
  landcruiserSuv: '/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg',
  jdmNsx: '/src/assets/images/jdm_nsx_classic_1795720144644.jpg',
  taycanEv: '/src/assets/images/taycan_ev_sedan_1795720145245.jpg',
  pickupTruck: '/src/assets/images/pickup_truck_raptor_1795827523447.jpg',
  camperVan: '/src/assets/images/overland_camper_van_1795827524568.jpg',
  executiveSedan: '/src/assets/images/executive_sedan_bmw_1795827523753.jpg',
  convertibleRoadster: '/src/assets/images/convertible_roadster_sl_1795827524347.jpg',
  ruggedTruckSuv: '/src/assets/images/rugged_truck_suv_1795827525629.jpg',
  performanceWagon: '/src/assets/images/performance_wagon_rs6_1795827539957.jpg',
  luxuryMpvVan: '/src/assets/images/luxury_mpv_van_1795827539207.jpg',
  electricSuv: '/src/assets/images/electric_suv_rivian_1795827540389.jpg',
  crimsonSports: '/src/assets/images/crimson_sports_corvette_1795827541204.jpg',
  luxurySuvInterior: '/src/assets/images/luxury_suv_interior_1795827541847.jpg',
};

const ALL_SHOWROOM_IMAGES = Object.values(SHOWROOM_IMAGE_POOL);

function buildDemoGallery(primaryImages: string[], seedIndex: number): string[] {
  const gallery: string[] = [];
  for (const img of primaryImages) {
    if (img && !gallery.includes(img)) gallery.push(img);
  }
  const totalPool = ALL_SHOWROOM_IMAGES.length;
  for (let offset = 0; offset < totalPool && gallery.length < 15; offset++) {
    const candidate = ALL_SHOWROOM_IMAGES[(seedIndex + offset) % totalPool];
    if (candidate && !gallery.includes(candidate)) {
      gallery.push(candidate);
    }
  }
  while (gallery.length < 15 && totalPool > 0) {
    gallery.push(ALL_SHOWROOM_IMAGES[(seedIndex + gallery.length) % totalPool]);
  }
  return gallery.slice(0, 15);
}

const CORE_DEMO_VEHICLES: VehicleListing[] = [
  {
    id: 'veh-101',
    stockNumber: 'PCM-992GTS',
    title: '2024 Porsche 911 Carrera GTS',
    make: 'Porsche',
    model: '911',
    trim: 'Carrera GTS',
    year: 2024,
    price: 174500,
    discountPrice: 164000,
    currency: 'USD',
    country: 'United States',
    city: 'Beverly Hills, CA',
    mileage: 3240,
    mileageUnit: 'mi',
    bodyType: 'Coupe',
    transmission: 'PDK / Dual-Clutch',
    fuelType: 'Petrol',
    drivetrain: 'RWD',
    exteriorColor: 'Chalk Gray',
    runningCondition: 'Runs & Drives · Mint',
    condition: 'Certified Pre-Owned',
    sellerType: 'Dealership',
    dealerId: 'dealer-1',
    sellerName: 'Pacific Coast Motors',
    sellerContact: '+1 (310) 555-0194',
    description:
      'Finished in factory Chalk over Black Leather and Race-Tex Alcantara interior, this single-owner 992 Carrera GTS includes the Sport Chrono Package, Front Axle Lift, Rear-Axle Steering, and full PPF coverage from day one.',
    highlights: [
      'Front Axle Lift & Rear-Axle Steering',
      'Full Body Paint Protection Film (PPF)',
      'Bose Surround Sound & Adaptive 18-Way Seats',
      'Clean Title · Original Window Sticker Included',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.porscheFront,
        SHOWROOM_IMAGE_POOL.porscheInterior,
        SHOWROOM_IMAGE_POOL.heroCoupe,
      ],
      1
    ),
    video360Url: 'turntable://porsche-911-gts',
    video360Label: 'Seller 360° Studio Walkaround & Cockpit Tour',
    featured: true,
    isDemo: true,
    createdAt: '2026-11-24',
  },
  {
    id: 'veh-102',
    stockNumber: 'MPT-RR23',
    title: '2023 Land Rover Range Rover Autobiography',
    make: 'Land Rover',
    model: 'Range Rover',
    trim: 'Autobiography LWB',
    year: 2023,
    price: 162500,
    currency: 'USD',
    country: 'Philippines',
    city: 'Makati, Metro Manila',
    mileage: 11800,
    mileageUnit: 'km',
    bodyType: 'SUV',
    transmission: 'Automatic',
    fuelType: 'Hybrid',
    drivetrain: 'AWD',
    exteriorColor: 'Fuji White',
    runningCondition: 'Runs & Drives · Casa Maintained',
    condition: 'Used',
    sellerType: 'Dealership',
    dealerId: 'dealer-2',
    sellerName: 'Manila Prestige Touring',
    sellerContact: '+63 2 8555 0142',
    description:
      'Local-unit 2023 Range Rover Autobiography in Fuji White with Executive Rear Seating, Meridian Signature Sound, and panoramic glass roof. Complete casa maintenance logs, flood-free certification, and clean unencumbered OR/CR.',
    highlights: [
      'Clean Unencumbered OR/CR · Flood-Free Certified',
      'Casa Maintained with Complete Service Booklet',
      'Executive Rear Climate & Massage Seating',
      'Clean Title & Verified Inspection Papers',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.landcruiserSuv,
        SHOWROOM_IMAGE_POOL.luxurySuvInterior,
      ],
      2
    ),
    video360Url: 'turntable://range-rover-lwb',
    video360Label: 'Seller 360° Exterior & Cabin Walkaround',
    featured: true,
    isDemo: true,
    createdAt: '2026-11-23',
  },
  {
    id: 'veh-103',
    stockNumber: 'THG-NSX94',
    title: '1994 Honda NSX Coupe (NA1)',
    make: 'Honda',
    model: 'NSX',
    trim: 'NA1 5-Speed Manual',
    year: 1994,
    price: 118000,
    discountPrice: 109000,
    currency: 'USD',
    country: 'Japan',
    city: 'Setagaya, Tokyo',
    mileage: 48200,
    mileageUnit: 'km',
    bodyType: 'Sports',
    transmission: 'Manual',
    fuelType: 'Petrol',
    drivetrain: 'RWD',
    exteriorColor: 'Championship White',
    runningCondition: 'Runs & Drives · Auction Grade 4.5B',
    condition: 'Used',
    sellerType: 'Dealership',
    dealerId: 'dealer-3',
    sellerName: 'Tokyo Heritage Garage',
    sellerContact: '+81 3-5555-0188',
    description:
      'Collector-grade 1994 Honda NSX 5-speed manual finished in original Championship White. Graded 4.5B at USS Tokyo with verified shaken mileage history, recent timing belt and water pump service.',
    highlights: [
      'USS Auction Grade 4.5B · Verified Kilometers',
      '5-Speed Manual · Matching-Numbers C30A V6',
      'Major Timing Belt & Clutch Service Completed',
      'Worldwide Export Documentation Ready',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.jdmNsx,
        SHOWROOM_IMAGE_POOL.porscheInterior,
      ],
      3
    ),
    video360Url: 'turntable://honda-nsx-na1',
    video360Label: 'Seller 360° Collector Inspection Video',
    featured: true,
    isDemo: true,
    createdAt: '2026-11-22',
  },
  {
    id: 'veh-104',
    stockNumber: 'AES-ETRON25',
    title: '2025 Audi RS e-tron GT Performance',
    make: 'Audi',
    model: 'RS e-tron GT',
    trim: 'Performance Carbon',
    year: 2025,
    price: 139500,
    currency: 'USD',
    country: 'Germany',
    city: 'Munich, Bavaria',
    mileage: 4900,
    mileageUnit: 'km',
    bodyType: 'Electric',
    transmission: 'Single-Speed EV',
    fuelType: 'Electric',
    drivetrain: 'Quattro AWD',
    exteriorColor: 'Kemora Slate Metallic',
    runningCondition: 'Runs & Drives · 99.4% Battery SoH',
    condition: 'Certified Pre-Owned',
    sellerType: 'Dealership',
    dealerId: 'dealer-4',
    sellerName: 'Autobahn Electric & Sport',
    sellerContact: '+49 89 5550 1290',
    description:
      'Dual-motor RS e-tron GT Performance equipped with active air suspension, carbon ceramic braking system, matrix LED laser headlights, and 270kW DC fast-charging capability.',
    highlights: [
      'Carbon Ceramic Brakes & Active Air Ride',
      'Battery Health Tested at 99.4% State of Health',
      'VAT Deductible for Qualifying Export Buyers',
      '270kW Ultra-Fast Charging Architecture',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.taycanEv,
        SHOWROOM_IMAGE_POOL.porscheInterior,
      ],
      4
    ),
    video360Url: 'turntable://audi-rs-etron-gt',
    video360Label: 'Seller 360° EV Showroom Walkaround',
    featured: false,
    isDemo: true,
    createdAt: '2026-11-21',
  },
  {
    id: 'veh-105',
    stockNumber: 'SCOT-AMG22',
    ownerId: 'mem-scot99',
    title: '2022 Mercedes-AMG GT S Coupe',
    make: 'Mercedes-AMG',
    model: 'GT',
    trim: 'S Coupe',
    year: 2022,
    price: 126000,
    discountPrice: 118500,
    currency: 'USD',
    country: 'United States',
    city: 'Austin, TX',
    mileage: 9600,
    mileageUnit: 'mi',
    bodyType: 'Coupe',
    transmission: 'PDK / Dual-Clutch',
    fuelType: 'Petrol',
    drivetrain: 'RWD',
    exteriorColor: 'Iridium Silver',
    runningCondition: 'Runs & Drives · Excellent',
    condition: 'Used',
    sellerType: 'Dealership',
    dealerId: 'dealer-5',
    sellerName: 'Scot99 Performance Motors',
    sellerContact: 'scot99@autogrid.example',
    description:
      'Enthusiast-spec AMG GT S kept in climate-controlled storage by Scot99 Performance Motors. Hand-built 4.0L biturbo V8 with AMG Performance Exhaust, carbon fiber interior trim, and fresh Michelin Pilot Sport 4S tires.',
    highlights: [
      'Hand-Built 4.0L Biturbo V8 (515 hp)',
      'AMG Dynamic Plus & Performance Exhaust',
      'Climate-Controlled Garage Kept',
      'Pre-Purchase Inspection Welcome',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.heroCoupe,
        SHOWROOM_IMAGE_POOL.porscheInterior,
      ],
      5
    ),
    video360Url: 'turntable://amg-gt-s',
    video360Label: 'Seller 360° Walkaround Video',
    featured: false,
    isDemo: true,
    createdAt: '2026-11-20',
  },
  {
    id: 'veh-106',
    stockNumber: 'PCM-911T',
    title: '2024 Porsche 911 Carrera T (Manual)',
    make: 'Porsche',
    model: '911',
    trim: 'Carrera T',
    year: 2024,
    price: 138000,
    currency: 'USD',
    country: 'United Kingdom',
    city: 'Mayfair, London',
    mileage: 2150,
    mileageUnit: 'mi',
    bodyType: 'Coupe',
    transmission: 'Manual',
    fuelType: 'Petrol',
    drivetrain: 'RWD',
    exteriorColor: 'Chalk / Crayon',
    runningCondition: 'Runs & Drives · Factory Warranty',
    condition: 'Certified Pre-Owned',
    sellerType: 'Dealership',
    dealerId: 'dealer-1',
    sellerName: 'Pacific Coast Motors',
    sellerContact: '+1 (310) 555-0194',
    description:
      'Right-hand-drive UK specification 7-speed manual Carrera T finished in Crayon with lightweight glass, rear seat delete, and Sport Exhaust.',
    highlights: [
      '7-Speed Manual Purist Specification',
      'Lightweight Acoustic Glass & Sport Exhaust',
      'Full Porsche Official Warranty Remaining',
      'Available for UK Delivery or Worldwide Shipping',
    ],
    images: buildDemoGallery(
      [
        SHOWROOM_IMAGE_POOL.porscheFront,
        SHOWROOM_IMAGE_POOL.porscheInterior,
      ],
      6
    ),
    video360Url: 'turntable://porsche-carrera-t',
    video360Label: 'Seller 360° Walkaround Reel',
    featured: false,
    isDemo: true,
    createdAt: '2026-11-19',
  },
];

interface DemoTemplate {
  make: string;
  model: string;
  trims: string[];
  bodyType: string;
  fuelType: VehicleListing['fuelType'];
  transmission: VehicleListing['transmission'];
  drivetrain: string;
  basePrice: number;
  images: string[];
}

const DEMO_TEMPLATES: DemoTemplate[] = [
  {
    make: 'Toyota',
    model: 'Tundra',
    trims: ['TRD Pro Hybrid', 'Capstone 4x4', 'Limited CrewMax'],
    bodyType: 'Pick-up',
    fuelType: 'Hybrid',
    transmission: 'Automatic',
    drivetrain: '4WD',
    basePrice: 68500,
    images: [SHOWROOM_IMAGE_POOL.pickupTruck, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Ford',
    model: 'F-150 Raptor',
    trims: ['37 Performance Pkg', '802A SuperCrew', 'R V8 Supercharged'],
    bodyType: 'Pick-up',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: '4WD',
    basePrice: 82900,
    images: [SHOWROOM_IMAGE_POOL.pickupTruck, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Mercedes-Benz',
    model: 'Sprinter',
    trims: ['4x4 Overland Camper', 'Storyteller Mode LT', 'Revel Expedition'],
    bodyType: 'Camper',
    fuelType: 'Diesel',
    transmission: 'Automatic',
    drivetrain: 'AWD',
    basePrice: 149000,
    images: [SHOWROOM_IMAGE_POOL.camperVan, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'BMW',
    model: 'M5',
    trims: ['Competition', 'CS Sedan', 'Executive Touring'],
    bodyType: 'Sedan',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: 'M xDrive AWD',
    basePrice: 108500,
    images: [SHOWROOM_IMAGE_POOL.executiveSedan, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Mercedes-AMG',
    model: 'SL 63',
    trims: ['4MATIC+ Roadster', 'Touring Edition', 'Performance Pack'],
    bodyType: 'Convertible',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: 'AWD',
    basePrice: 158000,
    images: [SHOWROOM_IMAGE_POOL.convertibleRoadster, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Cadillac',
    model: 'Escalade',
    trims: ['Sport Platinum', 'V-Series Supercharged', 'Luxury 4WD'],
    bodyType: 'Truck SUV',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: '4WD',
    basePrice: 112000,
    images: [SHOWROOM_IMAGE_POOL.ruggedTruckSuv, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Audi',
    model: 'RS 6 Avant',
    trims: ['Performance', 'Carbon Black', 'Vorsprung'],
    bodyType: 'Wagon',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: 'Quattro AWD',
    basePrice: 129500,
    images: [SHOWROOM_IMAGE_POOL.performanceWagon, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Lexus',
    model: 'LM 350h',
    trims: ['Executive 4-Seater', 'Luxury Lounge', 'Royal Hybrid'],
    bodyType: 'Van',
    fuelType: 'Hybrid',
    transmission: 'Automatic',
    drivetrain: 'AWD',
    basePrice: 116000,
    images: [SHOWROOM_IMAGE_POOL.luxuryMpvVan, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Rivian',
    model: 'R1S',
    trims: ['Quad-Motor Adventure', 'Dual-Motor Max', 'Ascend Tri-Motor'],
    bodyType: 'Electric',
    fuelType: 'Electric',
    transmission: 'Single-Speed EV',
    drivetrain: 'AWD',
    basePrice: 86500,
    images: [SHOWROOM_IMAGE_POOL.electricSuv, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Acura',
    model: 'NSX Type S',
    trims: ['Lightweight Package', 'Carbon Coupe', 'SH-AWD Hybrid'],
    bodyType: 'Sports',
    fuelType: 'Hybrid',
    transmission: 'PDK / Dual-Clutch',
    drivetrain: 'AWD',
    basePrice: 179000,
    images: [SHOWROOM_IMAGE_POOL.crimsonSports, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Toyota',
    model: 'Land Cruiser',
    trims: ['GR Sport', 'ZX Heritage', 'VX First Edition'],
    bodyType: 'SUV',
    fuelType: 'Diesel',
    transmission: 'Automatic',
    drivetrain: '4WD',
    basePrice: 88900,
    images: [SHOWROOM_IMAGE_POOL.landcruiserSuv, SHOWROOM_IMAGE_POOL.luxurySuvInterior],
  },
  {
    make: 'Porsche',
    model: 'Taycan',
    trims: ['Turbo S', 'GTS Sport', '4S Cross'],
    bodyType: 'Electric',
    fuelType: 'Electric',
    transmission: 'Single-Speed EV',
    drivetrain: 'AWD',
    basePrice: 124500,
    images: [SHOWROOM_IMAGE_POOL.taycanEv, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Lexus',
    model: 'LC 500',
    trims: ['Inspiration Series', 'Bespoke Coupe', 'Touring V8'],
    bodyType: 'Coupe',
    fuelType: 'Petrol',
    transmission: 'Automatic',
    drivetrain: 'RWD',
    basePrice: 94500,
    images: [SHOWROOM_IMAGE_POOL.heroCoupe, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
  {
    make: 'Nissan',
    model: 'GT-R',
    trims: ['Nismo Track', 'T-spec Collector', 'Premium'],
    bodyType: 'Sports',
    fuelType: 'Petrol',
    transmission: 'PDK / Dual-Clutch',
    drivetrain: 'AWD',
    basePrice: 132000,
    images: [SHOWROOM_IMAGE_POOL.jdmNsx, SHOWROOM_IMAGE_POOL.porscheInterior],
  },
];

const MARKET_DEALERS = [
  {
    country: 'United States',
    city: 'Beverly Hills, CA',
    dealerId: 'dealer-1',
    sellerName: 'Pacific Coast Motors',
    sellerContact: '+1 (310) 555-0194',
    unit: 'mi' as const,
  },
  {
    country: 'Philippines',
    city: 'Makati, Metro Manila',
    dealerId: 'dealer-2',
    sellerName: 'Manila Prestige Touring',
    sellerContact: '+63 2 8555 0142',
    unit: 'km' as const,
  },
  {
    country: 'Japan',
    city: 'Setagaya, Tokyo',
    dealerId: 'dealer-3',
    sellerName: 'Tokyo Heritage Garage',
    sellerContact: '+81 3-5555-0188',
    unit: 'km' as const,
  },
  {
    country: 'Germany',
    city: 'Munich, Bavaria',
    dealerId: 'dealer-4',
    sellerName: 'Autobahn Electric & Sport',
    sellerContact: '+49 89 5550 1290',
    unit: 'km' as const,
  },
  {
    country: 'United States',
    city: 'Austin, TX',
    dealerId: 'dealer-5',
    sellerName: 'Scot99 Performance Motors',
    sellerContact: 'scot99@autogrid.example',
    unit: 'mi' as const,
  },
  {
    country: 'United Kingdom',
    city: 'Mayfair, London',
    dealerId: 'dealer-1',
    sellerName: 'Pacific Coast Motors',
    sellerContact: '+1 (310) 555-0194',
    unit: 'mi' as const,
  },
  {
    country: 'United Arab Emirates',
    city: 'Al Quoz, Dubai',
    dealerId: 'dealer-4',
    sellerName: 'Autobahn Electric & Sport',
    sellerContact: '+49 89 5550 1290',
    unit: 'km' as const,
  },
  {
    country: 'Australia',
    city: 'Sydney, NSW',
    dealerId: 'dealer-3',
    sellerName: 'Tokyo Heritage Garage',
    sellerContact: '+81 3-5555-0188',
    unit: 'km' as const,
  },
  {
    country: 'Canada',
    city: 'Vancouver, BC',
    dealerId: 'dealer-5',
    sellerName: 'Scot99 Performance Motors',
    sellerContact: 'scot99@autogrid.example',
    unit: 'km' as const,
  },
  {
    country: 'Singapore',
    city: 'Alexandra Road, Singapore',
    dealerId: 'dealer-2',
    sellerName: 'Manila Prestige Touring',
    sellerContact: '+63 2 8555 0142',
    unit: 'km' as const,
  },
];

const COLORS = [
  'Chalk Gray',
  'Obsidian Black',
  'Pearl White',
  'Sapphire Blue',
  'Metallic Slate',
  'British Racing Green',
  'Crimson Red',
  'Iridium Silver',
  'Desert Sand',
  'Selenite Graphite',
];

const CONDITIONS: VehicleCondition[] = ['Certified Pre-Owned', 'Used', 'New'];

const GENERATED_94_VEHICLES: VehicleListing[] = Array.from({ length: 94 }, (_, idx) => {
  const num = 107 + idx;
  const tpl = DEMO_TEMPLATES[idx % DEMO_TEMPLATES.length];
  const market = MARKET_DEALERS[(idx * 3 + Math.floor(idx / 5)) % MARKET_DEALERS.length];
  const trim = tpl.trims[idx % tpl.trims.length];
  const year = 2019 + ((idx * 7) % 7); // 2019 - 2025
  const condition = year >= 2025 ? 'New' : CONDITIONS[idx % CONDITIONS.length];
  const ageFactor = Math.max(0.72, 1 - (2025 - year) * 0.045);
  const price = Math.round((tpl.basePrice * ageFactor + (idx % 5) * 1850) / 100) * 100;
  const hasDiscount = idx % 3 === 0;
  const discountPct = 6 + (idx % 9); // 6% - 14% off
  const discountPrice = hasDiscount
    ? Math.round((price * (1 - discountPct / 100)) / 100) * 100
    : undefined;
  const mileage =
    condition === 'New'
      ? 120 + (idx % 12) * 35
      : 3400 + ((idx * 1731) % 44000);
  const exteriorColor = COLORS[(idx + Math.floor(idx / 3)) % COLORS.length];
  const dayOffset = 1 + (idx % 24);
  const createdDay = String(25 - dayOffset).padStart(2, '0');

  return {
    id: `veh-${num}`,
    stockNumber: `DEMO-${num}`,
    title: `${year} ${tpl.make} ${tpl.model} ${trim}`,
    make: tpl.make,
    model: tpl.model,
    trim,
    year,
    price,
    discountPrice,
    currency: 'USD',
    country: market.country,
    city: market.city,
    mileage,
    mileageUnit: market.unit,
    bodyType: tpl.bodyType,
    transmission: tpl.transmission,
    fuelType: tpl.fuelType,
    drivetrain: tpl.drivetrain,
    exteriorColor,
    runningCondition: 'Runs & Drives · Multi-Point Inspected',
    condition,
    sellerType: idx % 7 === 0 ? 'Private Seller' : 'Dealership',
    dealerId: market.dealerId,
    sellerName: market.sellerName,
    sellerContact: market.sellerContact,
    description: `Verified ${year} ${tpl.make} ${tpl.model} ${trim} finished in ${exteriorColor} located in ${market.city}, ${market.country}. Complete inspection documentation, transparent USD pricing, and worldwide shipping options available.`,
    highlights: [
      `${tpl.drivetrain} · ${tpl.transmission}`,
      `Finished in ${exteriorColor}`,
      'Full Inspection & Export Documentation Ready',
      hasDiscount ? `Dealer Price Drop · Save ${discountPct}%` : 'Verified Dealership Inventory',
    ],
    images: buildDemoGallery(tpl.images, idx + 7),
    video360Url: `turntable://demo-${num}`,
    video360Label: 'Demo 360° Studio Walkaround Reel',
    featured: idx < 6,
    isDemo: true,
    createdAt: `2026-11-${createdDay}`,
  };
});

export const DEMO_VEHICLES_100: VehicleListing[] = [
  ...CORE_DEMO_VEHICLES,
  ...GENERATED_94_VEHICLES,
];
