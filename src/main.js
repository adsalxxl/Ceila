import './lib/shell.js'
const load = { home: () => import('./pages/home.js'), shop: () => import('./pages/shop.js'), product: () => import('./pages/product.js'), make: () => import('./pages/make.js'), lost: () => import('./pages/lost.js') }
load[document.body.dataset.page]?.()
