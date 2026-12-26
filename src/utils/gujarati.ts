import type { Product, PurchaseOrderItem } from '../types';

const names = new Map<string, string>();
const glossary = `
આખો ગરમ મસાલો|aakho garam masalo|akho garam masalo|whole garam masala|khada garam masala
ગરમ મસાલો|garam masala|garam masalo
ઈલાયચી|cardamom|green cardamom|elaichi|ilaychi|elchi|elaychi|इलायची|એલચી
મોટી ઈલાયચી|black cardamom|moti elchi|moti ilaychi|badi elaichi|મોટી એલચી
લવિંગ|lavang|laving|cloves|clove|laung
કાળા મરી|black pepper|mari|kala mari|kali mirch
તજ લાકડી|cinnamon|taj|taj lakdi|dalchini
બાદિયા|star anise|badiya|badia
જાવંત્રી|mace|javantri|javitri
જીરું|jeera|cumin|jiru
રાઈ|rai|mustard seeds
મેથી|methi|fenugreek
હળદર|haldi|haldar|turmeric|turmeric powder
લાલ મરચું|red chilli powder|lal marchu|lal mirch
ધાણાજીરું|dhanajiru|dhana jeera
હિંગ|hing|asafoetida
મીઠું|salt|namak|mithu
ખાંડ|sugar|khand|chini
ગોળ|jaggery|gol|gud
ઘઉંનો લોટ|atta|wheat flour|ghau no lot|આટા|आटा
ચણાનો લોટ|besan|gram flour
મેંદો|maida
રવો|rava|sooji|suji
ઘઉં|wheat|ghau
ચોખા|rice|chokha|chawal
બાસમતી ચોખા|basmati rice
તુવેર દાળ|tuver dal|toor dal|tur dal|arhar dal
ચણા દાળ|chana dal
મગની દાળ|moong dal|mag dal
અડદની દાળ|urad dal|adad dal
ચણા|chana|chickpeas
કાબુલી ચણા|kabuli chana|chole
તેલ|oil|tel|तेल
કપાસિયા તેલ|cottonseed oil|cotton seed oil|kapasiya tel
સિંગતેલ|groundnut oil|singtel
સૂર્યમુખી તેલ|sunflower oil
દૂધ|milk|dudh
દહીં|curd|dahi|yogurt
છાશ|buttermilk|chas|chaas
પનીર|paneer|panir
માખણ|butter|makhan
ઘી|ghee|ghi
કાજુ|cashew|cashews|kaju
બદામ|almonds|almond|badam|बादाम
સિંગદાણા|peanuts|singdana
બટાકા|potato|potatoes|bataka|bateta|aloo|alu|आलू
ડુંગળી|onion|onions|dungli|dungari|pyaz|pyaaz|प्याज
ટામેટાં|tomato|tomatoes|tameta|tamatar|टमाटर
લીલાં મરચાં|green chilli|green chillies|green chili|lila marcha
આદુ|ginger|adu|adrak
લસણ|garlic|lasan|lasun
કોથમીર|coriander leaves|cilantro|kothmir|kothmir leaves
લીંબુ|lemon|lemons|limbu|nimbu
કોબી|cabbage|kobi
ફૂલકોબી|cauliflower|fulavar
વટાણા|peas|green peas|vatana|matar
ગાજર|carrot|carrots|gajar
કાકડી|cucumber|kakdi
ભીંડા|okra|bhindi|bhinda
રીંગણ|brinjal|eggplant|ringan
દૂધી|bottle gourd|dudhi|lauki
કેપ્સિકમ|capsicum|bell pepper
સેવ|sev
પાપડ|papad
ચા|tea|cha|chai
`;
for (const row of glossary.trim().split('\n')) {
  const [gu, ...aliases] = row.split('|');
  for (const key of aliases) names.set(key, gu);
}

export function translate(name: string) {
  const key = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return names.get(key) || names.get(key.replace(/\s*\([\u0900-\u097f ]+\)$/, '')) || name;
}

export function displayName(p: Pick<Product, 'name' | 'gujaratiName'>) {
  return p.gujaratiName?.trim() || translate(p.name);
}

export function orderName(item: PurchaseOrderItem, products: Product[]) {
  const current = products.find(p => p.id === item.productId && p.name === item.productName);
  return current ? displayName(current) : translate(item.productName);
}
