// 80 sample products (demo data). Format: [name, brand, price, mrp, specs]
type Row = [string, string, number, number, Record<string, string | number | boolean>];

export const CATALOGUE: Record<string, { desc: string; rows: Row[] }> = {
  headphones: {
    desc: 'Over-ear wireless headphones with rich sound and long battery life.',
    rows: [
      ['boAt Rockerz 450', 'boAt', 1499, 3990, { batteryHours: 15, driverMm: 40, anc: false, bluetooth: '5.0', weightG: 175, colour: 'Luscious Black' }],
      ['boAt Rockerz 550', 'boAt', 1799, 4999, { batteryHours: 20, driverMm: 50, anc: false, bluetooth: '5.0', weightG: 200, colour: 'Black Symphony' }],
      ['boAt Nirvana 751 ANC', 'boAt', 3999, 7990, { batteryHours: 65, driverMm: 40, anc: true, bluetooth: '5.0', weightG: 286, colour: 'Gunmetal Grey' }],
      ['JBL Tune 510BT', 'JBL', 2999, 4999, { batteryHours: 40, driverMm: 32, anc: false, bluetooth: '5.0', weightG: 160, colour: 'Blue' }],
      ['JBL Tune 760NC', 'JBL', 5999, 9999, { batteryHours: 35, driverMm: 40, anc: true, bluetooth: '5.0', weightG: 220, colour: 'Black' }],
      ['Sony WH-CH520', 'Sony', 3990, 5990, { batteryHours: 50, driverMm: 30, anc: false, bluetooth: '5.2', weightG: 147, colour: 'Beige' }],
      ['Sony WH-1000XM5', 'Sony', 26990, 34990, { batteryHours: 30, driverMm: 30, anc: true, bluetooth: '5.2', weightG: 250, colour: 'Silver' }],
      ['Sennheiser HD 450BT', 'Sennheiser', 7990, 14990, { batteryHours: 30, driverMm: 32, anc: true, bluetooth: '5.0', weightG: 238, colour: 'White' }],
      ['Noise Two Wireless', 'Noise', 1299, 3999, { batteryHours: 50, driverMm: 40, anc: false, bluetooth: '5.3', weightG: 180, colour: 'Midnight Blue' }],
      ['Marshall Major IV', 'Marshall', 12999, 15999, { batteryHours: 80, driverMm: 40, anc: false, bluetooth: '5.0', weightG: 165, colour: 'Black' }],
    ],
  },
  earbuds: {
    desc: 'True wireless earbuds that fit in your pocket.',
    rows: [
      ['boAt Airdopes 141', 'boAt', 1099, 4490, { batteryHours: 42, anc: false, ipRating: 'IPX4', bluetooth: '5.1', latencyMs: 60 }],
      ['boAt Airdopes 311 Pro', 'boAt', 1299, 4990, { batteryHours: 50, anc: false, ipRating: 'IPX5', bluetooth: '5.3', latencyMs: 50 }],
      ['JBL Wave Buds', 'JBL', 2999, 4999, { batteryHours: 32, anc: false, ipRating: 'IP54', bluetooth: '5.2', latencyMs: 80 }],
      ['JBL Tune Beam', 'JBL', 5999, 7999, { batteryHours: 48, anc: true, ipRating: 'IP54', bluetooth: '5.3', latencyMs: 70 }],
      ['Sony WF-C700N', 'Sony', 7990, 11990, { batteryHours: 20, anc: true, ipRating: 'IPX4', bluetooth: '5.2', latencyMs: 90 }],
      ['Apple AirPods Pro (2nd gen)', 'Apple', 22900, 26900, { batteryHours: 30, anc: true, ipRating: 'IP54', bluetooth: '5.3', latencyMs: 40 }],
      ['Samsung Galaxy Buds FE', 'Samsung', 5999, 9999, { batteryHours: 30, anc: true, ipRating: 'IPX2', bluetooth: '5.2', latencyMs: 70 }],
      ['OnePlus Nord Buds 2', 'OnePlus', 2799, 3299, { batteryHours: 36, anc: true, ipRating: 'IP55', bluetooth: '5.3', latencyMs: 94 }],
      ['Noise Buds VS104', 'Noise', 999, 3499, { batteryHours: 45, anc: false, ipRating: 'IPX5', bluetooth: '5.2', latencyMs: 60 }],
      ['Realme Buds Air 5', 'Realme', 3499, 4999, { batteryHours: 38, anc: true, ipRating: 'IPX5', bluetooth: '5.3', latencyMs: 45 }],
    ],
  },
  speakers: {
    desc: 'Portable Bluetooth speakers for parties, trips and home.',
    rows: [
      ['boAt Stone 352', 'boAt', 1499, 3990, { batteryHours: 12, watts: 10, ipRating: 'IPX7', bluetooth: '5.0', weightG: 500 }],
      ['boAt Stone 1200F', 'boAt', 4999, 9990, { batteryHours: 9, watts: 14, ipRating: 'IPX5', bluetooth: '5.0', weightG: 1100 }],
      ['JBL Go 4', 'JBL', 3999, 4499, { batteryHours: 7, watts: 4.2, ipRating: 'IP67', bluetooth: '5.3', weightG: 190 }],
      ['JBL Flip 6', 'JBL', 9999, 14999, { batteryHours: 12, watts: 30, ipRating: 'IP67', bluetooth: '5.1', weightG: 550 }],
      ['JBL Charge 5', 'JBL', 14999, 18999, { batteryHours: 20, watts: 40, ipRating: 'IP67', bluetooth: '5.1', weightG: 960 }],
      ['Sony SRS-XB100', 'Sony', 4490, 5990, { batteryHours: 16, watts: 5, ipRating: 'IP67', bluetooth: '5.3', weightG: 274 }],
      ['Marshall Emberton II', 'Marshall', 14999, 18999, { batteryHours: 30, watts: 20, ipRating: 'IP67', bluetooth: '5.1', weightG: 700 }],
      ['Mivi Roam 2', 'Mivi', 1199, 2999, { batteryHours: 24, watts: 5, ipRating: 'IPX7', bluetooth: '5.0', weightG: 270 }],
      ['Zebronics Zeb-Sound Feast 500', 'Zebronics', 5999, 9999, { batteryHours: 10, watts: 70, ipRating: 'None', bluetooth: '5.0', weightG: 2300 }],
      ['Amazon Echo Dot (5th Gen)', 'Amazon', 4499, 5499, { batteryHours: 0, watts: 15, ipRating: 'None', bluetooth: '5.0', weightG: 304 }],
    ],
  },
  smartwatches: {
    desc: 'Smartwatches that track health, fitness and notifications.',
    rows: [
      ['boAt Wave Call 2', 'boAt', 1299, 7499, { displayIn: 1.83, batteryDays: 7, gps: false, waterproof: 'IP68', calling: true }],
      ['boAt Lunar Discovery', 'boAt', 2799, 9999, { displayIn: 1.39, batteryDays: 7, gps: false, waterproof: 'IP68', calling: true }],
      ['Noise ColorFit Pro 5', 'Noise', 3499, 7999, { displayIn: 1.85, batteryDays: 7, gps: false, waterproof: 'IP68', calling: true }],
      ['Noise Halo Plus', 'Noise', 2999, 6999, { displayIn: 1.46, batteryDays: 7, gps: false, waterproof: 'IP68', calling: true }],
      ['Fire-Boltt Phoenix Ultra', 'Fire-Boltt', 1799, 8999, { displayIn: 1.39, batteryDays: 5, gps: false, waterproof: 'IP67', calling: true }],
      ['Amazfit GTS 4 Mini', 'Amazfit', 6999, 9999, { displayIn: 1.65, batteryDays: 15, gps: true, waterproof: '5 ATM', calling: false }],
      ['Samsung Galaxy Watch6', 'Samsung', 24999, 32999, { displayIn: 1.47, batteryDays: 2, gps: true, waterproof: '5 ATM', calling: true }],
      ['Apple Watch SE (2nd gen)', 'Apple', 29900, 32900, { displayIn: 1.73, batteryDays: 1.5, gps: true, waterproof: '5 ATM', calling: true }],
      ['OnePlus Watch 2R', 'OnePlus', 17999, 19999, { displayIn: 1.43, batteryDays: 4, gps: true, waterproof: '5 ATM', calling: true }],
      ['Garmin Forerunner 165', 'Garmin', 29990, 33990, { displayIn: 1.2, batteryDays: 11, gps: true, waterproof: '5 ATM', calling: false }],
    ],
  },
  phones: {
    desc: 'Smartphones with great cameras, displays and battery.',
    rows: [
      ['Redmi Note 13 5G', 'Xiaomi', 16999, 20999, { ramGb: 6, storageGb: 128, cameraMp: 108, batteryMah: 5000, displayIn: 6.67 }],
      ['Redmi 13C', 'Xiaomi', 7999, 10999, { ramGb: 4, storageGb: 128, cameraMp: 50, batteryMah: 5000, displayIn: 6.74 }],
      ['Samsung Galaxy M35 5G', 'Samsung', 17999, 24999, { ramGb: 6, storageGb: 128, cameraMp: 50, batteryMah: 6000, displayIn: 6.6 }],
      ['Samsung Galaxy S24', 'Samsung', 74999, 79999, { ramGb: 8, storageGb: 256, cameraMp: 50, batteryMah: 4000, displayIn: 6.2 }],
      ['OnePlus Nord CE4', 'OnePlus', 24999, 26999, { ramGb: 8, storageGb: 128, cameraMp: 50, batteryMah: 5500, displayIn: 6.7 }],
      ['OnePlus 12R', 'OnePlus', 39999, 42999, { ramGb: 8, storageGb: 128, cameraMp: 50, batteryMah: 5500, displayIn: 6.78 }],
      ['Apple iPhone 15', 'Apple', 69900, 79900, { ramGb: 6, storageGb: 128, cameraMp: 48, batteryMah: 3349, displayIn: 6.1 }],
      ['Realme Narzo 70 Pro', 'Realme', 18999, 21999, { ramGb: 8, storageGb: 128, cameraMp: 50, batteryMah: 5000, displayIn: 6.67 }],
      ['Motorola Edge 50 Fusion', 'Motorola', 22999, 25999, { ramGb: 8, storageGb: 128, cameraMp: 50, batteryMah: 5000, displayIn: 6.7 }],
      ['Google Pixel 8a', 'Google', 52999, 59999, { ramGb: 8, storageGb: 128, cameraMp: 64, batteryMah: 4492, displayIn: 6.1 }],
    ],
  },
  laptops: {
    desc: 'Laptops for study, work, coding and gaming.',
    rows: [
      ['HP 15s Ryzen 5', 'HP', 42990, 55000, { cpu: 'Ryzen 5 5500U', ramGb: 16, storageGb: 512, displayIn: 15.6, weightKg: 1.69 }],
      ['Lenovo IdeaPad Slim 3', 'Lenovo', 38990, 59990, { cpu: 'Core i3 12th Gen', ramGb: 8, storageGb: 512, displayIn: 15.6, weightKg: 1.63 }],
      ['ASUS Vivobook 15', 'ASUS', 35990, 49990, { cpu: 'Core i3 1215U', ramGb: 8, storageGb: 512, displayIn: 15.6, weightKg: 1.7 }],
      ['ASUS TUF Gaming F15', 'ASUS', 62990, 83990, { cpu: 'Core i5 11400H', ramGb: 16, storageGb: 512, displayIn: 15.6, weightKg: 2.3, gpu: 'RTX 3050' }],
      ['Acer Aspire Lite', 'Acer', 31990, 46990, { cpu: 'Core i5 12th Gen', ramGb: 8, storageGb: 512, displayIn: 15.6, weightKg: 1.59 }],
      ['Dell Inspiron 3520', 'Dell', 44990, 60000, { cpu: 'Core i5 1235U', ramGb: 16, storageGb: 512, displayIn: 15.6, weightKg: 1.65 }],
      ['Apple MacBook Air M2', 'Apple', 89900, 114900, { cpu: 'Apple M2', ramGb: 8, storageGb: 256, displayIn: 13.6, weightKg: 1.24 }],
      ['Lenovo LOQ 15', 'Lenovo', 69990, 99990, { cpu: 'Ryzen 7 7840HS', ramGb: 16, storageGb: 512, displayIn: 15.6, weightKg: 2.4, gpu: 'RTX 4050' }],
      ['HP Victus 15', 'HP', 57990, 75000, { cpu: 'Core i5 12450H', ramGb: 16, storageGb: 512, displayIn: 15.6, weightKg: 2.29, gpu: 'RTX 2050' }],
      ['MSI Modern 14', 'MSI', 32990, 52990, { cpu: 'Core i5 1235U', ramGb: 8, storageGb: 512, displayIn: 14, weightKg: 1.4 }],
    ],
  },
  tablets: {
    desc: 'Tablets for study, movies and drawing.',
    rows: [
      ['Apple iPad (10th gen)', 'Apple', 34900, 39900, { displayIn: 10.9, storageGb: 64, batteryHours: 10, pen: true, cellular: false }],
      ['Samsung Galaxy Tab S9 FE', 'Samsung', 36999, 44999, { displayIn: 10.9, storageGb: 128, batteryHours: 18, pen: true, cellular: false }],
      ['Samsung Galaxy Tab A9+', 'Samsung', 17999, 24999, { displayIn: 11, storageGb: 64, batteryHours: 15, pen: false, cellular: false }],
      ['Xiaomi Pad 6', 'Xiaomi', 26999, 29999, { displayIn: 11, storageGb: 128, batteryHours: 16, pen: true, cellular: false }],
      ['Redmi Pad SE', 'Xiaomi', 12999, 17999, { displayIn: 11, storageGb: 128, batteryHours: 14, pen: false, cellular: false }],
      ['Lenovo Tab M10 (3rd Gen)', 'Lenovo', 11999, 21000, { displayIn: 10.1, storageGb: 64, batteryHours: 12, pen: false, cellular: true }],
      ['OnePlus Pad Go', 'OnePlus', 19999, 21999, { displayIn: 11.35, storageGb: 128, batteryHours: 14, pen: false, cellular: false }],
      ['Realme Pad 2', 'Realme', 17999, 22999, { displayIn: 11.5, storageGb: 128, batteryHours: 15, pen: false, cellular: false }],
      ['Honor Pad X9', 'Honor', 14499, 22999, { displayIn: 11.5, storageGb: 128, batteryHours: 13, pen: false, cellular: false }],
      ['Apple iPad Air (M2)', 'Apple', 59900, 64900, { displayIn: 11, storageGb: 128, batteryHours: 10, pen: true, cellular: false }],
    ],
  },
  accessories: {
    desc: 'Chargers, power banks, cables, mice and keyboards.',
    rows: [
      ['Mi 20000mAh Power Bank 3i', 'Xiaomi', 1999, 2499, { capacityMah: 20000, outputW: 18, ports: 3 }],
      ['Ambrane 10000mAh Power Bank', 'Ambrane', 899, 1999, { capacityMah: 10000, outputW: 20, ports: 2 }],
      ['Anker 735 GaN Charger 65W', 'Anker', 4499, 5999, { outputW: 65, ports: 3, gan: true }],
      ['boAt Type-C Cable 1.5m', 'boAt', 299, 799, { lengthM: 1.5, outputW: 60, braided: true }],
      ['Logitech M331 Silent Mouse', 'Logitech', 1295, 1995, { dpi: 1000, wireless: true, batteryMonths: 24 }],
      ['Logitech K380 Keyboard', 'Logitech', 2995, 3995, { wireless: true, multiDevice: 3, batteryMonths: 24 }],
      ['Portronics Toad 23 Mouse', 'Portronics', 399, 999, { dpi: 1600, wireless: true, batteryMonths: 12 }],
      ['SanDisk Ultra 128GB microSD', 'SanDisk', 999, 2100, { capacityGb: 128, speedMBps: 140 }],
      ['Samsung 25W Travel Adapter', 'Samsung', 1299, 1999, { outputW: 25, ports: 1, gan: false }],
      ['Zebronics Laptop Stand', 'Zebronics', 799, 1999, { material: 'Aluminium', adjustable: true, maxInch: 15.6 }],
    ],
  },
};

export const FIRST = ['Rahul', 'Priya', 'Amit', 'Sneha', 'Vikram', 'Anjali', 'Arjun', 'Pooja', 'Rohan', 'Neha', 'Karan', 'Divya', 'Aditya', 'Kavya', 'Siddharth', 'Riya', 'Manish', 'Ishita', 'Nikhil', 'Meera', 'Varun', 'Tanvi', 'Harsh', 'Aisha', 'Kunal', 'Shreya', 'Yash', 'Nisha', 'Abhishek', 'Simran', 'Deepak', 'Kritika', 'Saurabh', 'Ananya', 'Gaurav', 'Payal', 'Ravi', 'Swati', 'Mohit', 'Jyoti'];
export const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Kumar', 'Patel', 'Reddy', 'Iyer', 'Nair', 'Das', 'Mehta', 'Joshi', 'Agarwal', 'Chopra', 'Bose', 'Mishra', 'Yadav', 'Khan', 'Pillai', 'Saxena'];
export const CITIES: [string, string, string][] = [
  ['Ranchi', 'Jharkhand', '834001'], ['Bengaluru', 'Karnataka', '560001'], ['Mumbai', 'Maharashtra', '400001'], ['Delhi', 'Delhi', '110001'],
  ['Hyderabad', 'Telangana', '500001'], ['Pune', 'Maharashtra', '411001'], ['Kolkata', 'West Bengal', '700001'], ['Chennai', 'Tamil Nadu', '600001'],
  ['Jaipur', 'Rajasthan', '302001'], ['Lucknow', 'Uttar Pradesh', '226001'], ['Patna', 'Bihar', '800001'], ['Noida', 'Uttar Pradesh', '201301'],
];

export const REVIEW_TEXT: Record<number, string[]> = {
  5: ['Excellent product, totally worth the money!', 'Amazing quality and fast delivery.', 'Best purchase this year. Highly recommend.', 'Superb build and performance.', 'Exactly as described, loving it.'],
  4: ['Very good, small issues but overall happy.', 'Good value for money.', 'Works well, battery could be better.', 'Nice product, packaging was great.', 'Good quality, delivery took a day extra.'],
  3: ['Average. Does the job.', 'Okay for the price, nothing special.', 'Decent but expected more.', 'Mixed feelings, it is fine.'],
  2: ['Not great, quality feels cheap.', 'Stopped working properly after a week.', 'Disappointed with the sound.'],
  1: ['Very bad, returned it.', 'Worst purchase, do not buy.', 'Came damaged.'],
};
