export const mixName = 'Aakho garam masalo';
const spices = ['ઈલાયચી', 'લવિંગ', 'કાળા મરી', 'તજ લાકડી', 'મોટી ઈલાયચી', 'બાદિયા', 'જાવંત્રી'];
export const mixKg = spices.length * 50 / 1000;
export const isMix = (name?: string) => name?.trim().toLowerCase() === mixName.toLowerCase();
export const mixDetails = (kg: number) =>
  spices.join(', ') + ' — દરેક ' + Math.round(kg * 1000 / spices.length) + ' ગ્રામ';
