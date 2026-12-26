// Everything that can go on a strand. Plain data: safe to import without loading three.js.
// Every price is a placeholder until the shop owner sends the real ones (see src/data/products.json).
//
// price     per piece, in the currency of products.json, on top of the price of the base
// colours   the first one is the default; `hex` is only for swatches in the interface
// For kind 'letter' the design entry also carries `letter`: one of A to Z.
// Clasps, chains, thread and the ring of a charm belong to the base and follow `design.metal`.

export const PIECES = [
  { id: 'pearl', name: 'Pearl bead', kind: 'bead', price: 1, colours: [
    { id: 'white', name: 'White', hex: '#F6EEE6' },
    { id: 'blush', name: 'Blush', hex: '#F3C3C6' },
    { id: 'wine', name: 'Wine', hex: '#6E1631' },
  ] },
  { id: 'small-pearl', name: 'Small pearl bead', kind: 'bead', price: 0.5, colours: [
    { id: 'white', name: 'White', hex: '#F6EEE6' },
    { id: 'blush', name: 'Blush', hex: '#F3C3C6' },
    { id: 'wine', name: 'Wine', hex: '#6E1631' },
  ] },
  { id: 'glass', name: 'Glass bead', kind: 'bead', price: 1, colours: [
    { id: 'cherry', name: 'Cherry', hex: '#A80F35' },
    { id: 'blush', name: 'Blush', hex: '#F0A3AE' },
    { id: 'clear', name: 'Clear', hex: '#EDF1F1' },
  ] },
  { id: 'spacer', name: 'Metal spacer', kind: 'bead', price: 0.5, colours: [
    { id: 'gold', name: 'Gold-tone', hex: '#C9A253' },
    { id: 'silver', name: 'Silver-tone', hex: '#C9CBD0' },
  ] },
  { id: 'letter', name: 'Letter bead', kind: 'letter', price: 1.5, colours: [
    { id: 'white', name: 'Pearl white', hex: '#F8F1EA' },
    { id: 'blush', name: 'Blush', hex: '#F6CDD0' },
  ] },
  { id: 'cherry', name: 'Glass cherry pair', kind: 'charm', price: 8, colours: [
    { id: 'cherry', name: 'Cherry', hex: '#8E0C2C' },
    { id: 'blush', name: 'Blush', hex: '#EE9BA8' },
  ] },
  { id: 'bow', name: 'Bow', kind: 'charm', price: 6, colours: [
    { id: 'gold', name: 'Gold-tone', hex: '#C9A253' },
    { id: 'silver', name: 'Silver-tone', hex: '#C9CBD0' },
  ] },
  { id: 'heart', name: 'Glass heart', kind: 'charm', price: 6, colours: [
    { id: 'cherry', name: 'Cherry', hex: '#A80F35' },
    { id: 'blush', name: 'Blush', hex: '#F0A3AE' },
    { id: 'clear', name: 'Clear', hex: '#EDF1F1' },
  ] },
  { id: 'flower', name: 'Pearl flower', kind: 'charm', price: 5, colours: [
    { id: 'white', name: 'White', hex: '#F6EEE6' },
    { id: 'blush', name: 'Blush', hex: '#F3C3C6' },
  ] },
  { id: 'star', name: 'Small star', kind: 'charm', price: 4, colours: [
    { id: 'gold', name: 'Gold-tone', hex: '#C9A253' },
    { id: 'silver', name: 'Silver-tone', hex: '#C9CBD0' },
  ] },
]

// min and max count all pieces in `design.pieces`, letters and charms included.
export const BASES = [
  { id: 'bag-charm', name: 'Bag charm', price: 12, min: 3, max: 18 },
  { id: 'bracelet', name: 'Bracelet', price: 14, min: 12, max: 26 },
  { id: 'necklace', name: 'Necklace', price: 22, min: 5, max: 44 },
  { id: 'phone-strap', name: 'Phone strap', price: 10, min: 8, max: 28 },
]
