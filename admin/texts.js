// Every word of the admin. English only (the owner's ruling); what is typed into it may be in any language and direction.
// `own()` marks a name of the owner's inside a sentence: dom.js makes <bdi> of it, so that Arabic does not turn the sentence round.
export const [FROM, UNTIL] = ['\u2068', '\u2069']
const own = (name) => FROM + name + UNTIL
const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`)
const products = (n) => plural(n, 'product', 'products')

export const T = {
  locale: 'en-US', // how prices are written, the same as on the store
  title: (page) => `${page}, Ceila`,

  nav: { label: 'Main', products: 'Products', tags: 'Tags', shop: 'Shop details', more: 'More', store: 'See the store', back: 'Back', skip: 'Skip to content' },

  common: {
    save: 'Save', saving: 'Saving…', saved: 'Saved', cancel: 'Cancel', close: 'Close', done: 'Done', undo: 'Undo', undone: 'Undone', remove: 'Remove', delete: 'Delete',
    rename: 'Rename', add: 'Add', discard: 'Undo changes', again: 'Try again', loading: 'Loading', newTab: '(opens in a new tab)',
    up: (n) => `Move ${own(n)} up`, down: (n) => `Move ${own(n)} down`, drag: (n) => `Drag ${own(n)} to another place`, movedTo: (n, i, all) => `${own(n)} is now number ${i} of ${all}`,
    unsaved: 'You have changes that are not saved yet.', products,
  },

  errors: {
    offline: 'No connection. Nothing is lost: everything you typed is still here. Try again when you are back online.',
    offlineAction: 'No connection, so nothing was changed. Try again when you are back online.',
    offlineStrip: 'You are offline. You can go on typing, and save when the connection is back.',
    server: 'Something went wrong on our side. Nothing you typed is lost. Try again in a minute.',
    missing: 'This is not here any more. It may have been deleted on another device.',
    load: { title: 'This could not be loaded', offline: 'There is no connection right now.', server: 'Something went wrong on our side.' },
    fix: (n) => (n === 1 ? 'One thing needs a look before this can be saved.' : `${n} things need a look before this can be saved.`),
    changed: 'The list was changed on another device. Here is the latest one: please move it again.',
  },

  signIn: {
    title: 'Sign in to your shop', name: 'Name', password: 'Password', show: 'Show', hide: 'Hide', showPassword: 'Show password', go: 'Sign in', going: 'Signing in…',
    needName: 'Type your name.', needPassword: 'Type your password.',
    wrong: 'That name and password do not go together. Check both and try again.',
    many: (min) => `Too many tries. Wait ${plural(min, 'minute', 'minutes')}, then try again.`,
    offline: 'No connection. Check your internet, then try again.',
    again: 'Please sign in again', againText: 'You were signed out. Everything you typed is still here, and you go on right where you were.',
  },

  products: {
    title: 'Products', add: 'Add product', search: 'Find by name', category: 'Category', allCategories: 'All categories', tag: 'Tag', allTags: 'All tags',
    order: 'Change order', orderDone: 'Done', orderTitle: 'Change order', orderText: 'Drag a product to its place, or use the arrows. The store shows them in this order.',
    first: (n) => `Move ${own(n)} to the top`,
    count: products, found: (n, all) => `${n} of ${products(all)}`,
    hidden: 'Hidden', soldOut: 'Sold out', onStore: 'On the store',
    menu: (n) => `More for ${own(n)}`, edit: 'Edit', see: 'See it on the store', hide: 'Hide from the store', show: 'Show on the store', markSold: 'Mark as sold out', markBack: 'Back in stock',
    copy: 'Make a copy', toTop: 'Move to the top', delete: 'Delete',
    isHidden: (n) => `${own(n)} is hidden from the store`, isShown: (n) => `${own(n)} is on the store`, isSold: (n) => `${own(n)} is marked as sold out`, isBack: (n) => `${own(n)} is back in stock`,
    isCopied: (n) => `Copied. “${own(n)}” is hidden until you show it.`, isTop: (n) => `${own(n)} is now first`,
    ask: (n) => `Delete “${own(n)}”?`, askText: 'It leaves the store right away. You can bring it back for 30 days.', askYes: 'Delete product', isDeleted: (n) => `“${own(n)}” is deleted`, isRestored: (n) => `“${own(n)}” is back`,
    none: 'No products yet', noneText: 'Take a photo of your first piece, give it a name and a price, and it is on the store.',
    noMatch: 'No product matches', noMatchText: 'Try fewer letters, or show everything again.', reset: 'Show all products',
    noPhoto: 'No photo yet', from: (price) => `From ${price}`,
  },

  product: {
    newTitle: 'New product', editTitle: 'Edit product',
    photos: 'Photos', photosHint: 'The first photo is the main one. Hold and drag to change the order, tap a photo to adjust it.', photosEmpty: 'Bright daylight and a plain background work best.',
    pick: 'Add photos', pickMore: 'Add more', take: 'Take a photo', drop: 'or drop them here', dropNow: 'Drop your photos here',
    main: 'Main photo', photoN: (i, all) => `Photo ${i} of ${all}`, adjustN: (i, all) => `Adjust photo ${i} of ${all}`, waiting: 'Getting ready', sending: (p) => `${p}%`, sendingLabel: (p) => `Uploading, ${p} percent`, failed: 'Not uploaded',
    full: (n) => `A product can have ${n} photos. The others were left out.`,
    heic: (f) => `“${own(f)}” is an iPhone photo in a format this browser cannot open. Add it from the iPhone itself, or save it as JPEG first.`,
    notPhoto: (f) => `“${own(f)}” is not a photo we can use. Use JPEG, PNG or WebP.`, tooLarge: (f) => `“${own(f)}” is too large. Photos can be up to 15 MB.`, photoFailed: (f) => `“${own(f)}” was not uploaded. Tap it to try again.`,
    adjust: 'Adjust photo', adjustHint: 'Drag the photo until the best part is in the frame. The store shows exactly this.', adjustFits: 'The whole photo fits in the frame.', acrossLabel: 'Move the photo left or right', downLabel: 'Move the photo up or down',
    makeMain: 'Make it the main photo', isMain: 'This is the main photo', earlier: 'Earlier', later: 'Later', removePhoto: 'Remove photo', photoRemoved: 'Photo removed',
    name: 'Name', price: 'Price', category: 'Category', choose: 'Choose a category', newCategory: 'New category', newCategoryTitle: 'New category', newCategoryName: 'What is it called?', newCategoryGo: 'Add category',
    tags: 'Tags', tagsHint: 'Shoppers can filter by these. Type a new one, or tap one you have.', tagsPlaceholder: 'Type a tag', addTag: (n) => `Add “${own(n)}”`, addNewTag: (n) => `Add new tag “${own(n)}”`, removeTag: (n) => `Take off the tag ${own(n)}`, tagAdded: (n) => `Tag ${own(n)} added`, tagRemoved: (n) => `Tag ${own(n)} taken off`,
    brief: 'A few words for the card', briefHint: 'Shown under the name in the shop.', left: (n) => `${n} left`, text: 'Description', textHint: 'Shown on the page of the product.',
    more: 'More', moreHint: 'Materials, handmade, sold out, hidden', made: 'Made of', madeHint: 'For example: glass cherries, a gold-tone clip', fits: 'Made for', fitsHint: 'For example: a bag strap or a zip',
    handmade: 'Handmade', handmadeHint: 'Shows a small leaf on the photo.',
    customisable: 'Shoppers can put their name on it', customisableHint: 'The price then comes from the bead prices.', customisableNot: (list) => `Only possible for these categories: ${own(list)}.`,
    strandPrice: (p) => `${p}, worked out from the bead prices. Every letter a shopper adds is on top.`, strandPriceSoon: 'Worked out from the bead prices when you save.', strandLink: 'Change bead prices',
    soldOut: 'Sold out', soldOutHint: 'Stays on the store, but nobody can put it in the bag.', hidden: 'Hidden', hiddenHint: 'Nobody sees it on the store until you show it.',
    onHome: 'On the home page', onHomeHint: 'The home page shows up to 6, in the order of your list.', onHomeFull: '6 products are there already. This one only appears if it comes before one of them in your list.',
    preview: 'Preview', previewTitle: 'How it looks in the shop', previewName: 'Name of the product', previewBrief: 'A few words for the card',
    add: 'Add to bag', make: 'Make it yours', yours: 'yours',
    waitPhotos: 'Waiting for the photos…', failedPhotos: 'Some photos were not uploaded. Try them again or remove them, then save.',
    needName: 'Give it a name.', needPrice: 'Write a price, for example 24.50.', needCategory: 'Choose a category.', nameLong: 'This name is too long. 80 letters is the most.',
    added: 'It is on the store', saved: 'Saved', savedHidden: 'Saved. It is hidden, so nobody sees it yet.', see: 'See it',
    leave: 'Leave without saving?', leaveText: 'What you changed here will be gone.', leaveYes: 'Leave', leaveNo: 'Stay here',
    draft: 'You did not finish this last time. Everything is still here.', draftNew: 'Start again', gone: 'This product was deleted on another device. You can bring it back under More, Deleted products.',
  },

  tags: {
    title: 'Tags and categories', tags: 'Tags', tagsText: 'Small words shoppers can filter by. A product can have as many as you like.', categories: 'Categories', categoriesText: 'Every product is in exactly one. The store shows them in this order.',
    newTag: 'New tag', newCategory: 'New category', noTags: 'No tags yet. Type the first one above, for example Gift.',
    renameLabel: (n) => `New name for ${own(n)}`, renameThis: (n) => `Rename ${own(n)}`, deleteThis: (n) => `Delete ${own(n)}`, none: 'Not used yet', seeThese: (n, name) => `${products(n)}, show ${own(name)}`,
    need: 'Type a name.', moreFor: (n) => `More for ${own(n)}`, up: 'Move up', down: 'Move down', exists: (n) => `“${own(n)}” is there already.`,
    askTag: (n) => `Delete the tag “${own(n)}”?`, askTagText: (n) => (n ? `It comes off ${products(n)}. The ${n === 1 ? 'product stays' : 'products stay'} on the store.` : 'No product uses it.'), askTagYes: 'Delete tag', tagDeleted: (n) => `Tag “${own(n)}” is deleted`,
    askCategory: (n) => `Delete the category “${own(n)}”?`, askCategoryText: 'No product uses it.', askCategoryYes: 'Delete category', categoryDeleted: (n) => `Category “${own(n)}” is deleted`,
    inUse: (n) => `“${own(n)}” still has products`, inUseText: (n) => `${products(n)} ${n === 1 ? 'is' : 'are'} in it. Give ${n === 1 ? 'it' : 'them'} another category first, then delete this one.`, inUseShow: 'Show these products',
    locked: 'Cannot be deleted', lockedNote: 'These belong to “Make yours”. You can rename and move them, but not delete them.', renamed: (n) => `Now called “${own(n)}”`, added: (n) => `“${own(n)}” is added`,
  },

  shop: {
    title: 'Shop details', contact: 'Contact', contactText: 'Shown at the bottom of every page. Leave out what you do not want to show.',
    email: 'Email', phone: 'Phone', phoneHint: 'With the country code, for example +1 555 010 0199', whatsapp: 'WhatsApp', whatsappHint: 'With the country code. Shoppers tap it to write to you.', address: 'Address', hours: 'Opening hours', hoursHint: 'For example: Monday to Friday, 10 to 18',
    social: 'Social links', socialText: 'Type your @name or paste the address of your page. Then tap the link to test it.', test: (n) => `Test the ${own(n)} link`,
    networks: { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', snapchat: 'Snapchat', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', telegram: 'Telegram' }, socialWrong: (n) => `This is not a ${own(n)} name or address. Try your @name.`,
    shipping: 'Shipping', fixed: 'One price for every order', free: 'Free', open: 'Not decided yet', shippingPrice: 'Price of shipping', needShipping: 'Write what shipping costs, for example 5.', note: 'A line about shipping', noteHint: 'Optional, shown in the bag. For example: Sent within 3 days.',
    bag: 'How the bag will look', goods: 'Goods', shippingRow: 'Shipping', total: 'Total', freeRow: 'Free', openRow: 'Shipping is added later.',
    currency: 'Currency', currencyText: 'Only the sign changes. Your prices keep their numbers.', currencyCommon: 'Often used', currencyAll: 'All currencies',
    emailWrong: 'This does not look like an email address.', phoneWrong: 'Write the number with its country code, for example +1 555 010 0199.', saved: 'Saved. The store shows it now.',
  },

  beads: {
    title: 'Bead prices', text: 'What shoppers pay on “Make yours”: the piece itself, plus every bead, letter and charm on it.',
    changes: (n) => `${products(n)} ${n === 1 ? 'changes' : 'change'} with these prices:`, changesNone: 'No product changes with these prices at the moment.',
    bases: 'The piece itself', bead: 'Beads', letter: 'Letters', charm: 'Charms', each: 'each', priceOf: (n) => `Price of ${own(n)}`, wrong: 'Write a price, for example 1.50.', saved: 'Saved. The new prices are on the store.',
  },

  deleted: { title: 'Deleted products', text: 'They stay here for 30 days, then they are gone for good.', none: 'Nothing here', noneText: 'Products you delete wait here for 30 days, in case you want them back.', days: (n) => (n <= 0 ? 'Gone for good today' : `Gone for good in ${plural(n, 'day', 'days')}`), back: 'Bring back', backThis: (n) => `Bring ${own(n)} back`, isBack: (n) => `“${own(n)}” is back, hidden for now`, show: 'Show on the store' },

  more: { title: 'More', beads: 'Bead prices', beadsText: 'For “Make yours” and pieces with a name', deleted: 'Deleted products', deletedText: 'Bring something back', account: 'Account', accountText: 'Change your password' },

  account: { title: 'Account', signedInAs: 'Signed in as', password: 'Change password', current: 'Password now', next: 'New password', nextHint: 'At least 8 characters. A short sentence is easy to remember.', go: 'Change password', needCurrent: 'Type the password you use now.', short: 'Use at least 8 characters.', wrong: 'This is not the password you use now.', changed: 'Your password is changed. Other devices are signed out.', out: 'Sign out' },
}
