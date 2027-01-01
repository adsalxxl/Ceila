// Every word of the admin. English only (the owner's ruling); what is typed into it may be in any language and direction.
// `own()` marks a name of the owner's inside a sentence: dom.js makes <bdi> of it, so that Arabic does not turn the sentence round.
export const [FROM, UNTIL] = ['\u2068', '\u2069']
const own = (name) => FROM + name + UNTIL
const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`)
const span = (d) => (d === 365 ? 'a year' : `${d} days`), before = (d) => (d === 365 ? 'the year before' : `the ${d} days before`)
const products = (n) => plural(n, 'product', 'products')

export const T = {
  locale: 'en-US', // how prices are written, the same as on the store
  title: (page) => `${page}, Ceila`,

  nav: { label: 'Main', orders: 'Orders', products: 'Products', stock: 'Stock', numbers: 'Numbers', news: 'News', coupons: 'Coupons', home: 'Home page', tags: 'Tags and categories', shop: 'Shop details', email: 'Email', beads: 'Bead prices', deleted: 'Deleted products', account: 'Account', more: 'More',
    onStore: 'On the store', settings: 'Settings', store: 'See the store', back: 'Back', skip: 'Skip to content', newOnes: ' new' },

  when: { today: 'Today', yesterday: 'Yesterday', now: 'Just now', minutes: (n) => `${plural(n, 'minute', 'minutes')} ago`, inside: { 0: 'today', 1: 'yesterday', '-1': 'tomorrow' } },

  pick: { none: 'No product matches.', room: (n) => (n === 1 ? 'There is room for one more.' : `There is room for ${n} more.`) },

  common: {
    save: 'Save', saving: 'Saving…', saved: 'Saved', cancel: 'Cancel', close: 'Close', done: 'Done', undo: 'Undo', undone: 'Undone', remove: 'Remove', delete: 'Delete',
    rename: 'Rename', add: 'Add', discard: 'Undo changes', again: 'Try again', loading: 'Loading', newTab: '(opens in a new tab)',
    up: (n) => `Move ${own(n)} up`, down: (n) => `Move ${own(n)} down`, drag: (n) => `Drag ${own(n)} to another place`, movedTo: (n, i, all) => `${own(n)} is now number ${i} of ${all}`,
    less: (n) => `Less: ${own(n)}`, plus: (n) => `More: ${own(n)}`,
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
    several: 'Put several on sale', chooseText: 'Tap the products you want to put on sale.', chosen: (n) => `${products(n)} chosen`, left: (n) => `${n} left`,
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
    photos: 'Photos', photosHint: 'The first photo is the main one. Hold and drag to change the order, tap a photo to adjust it.', photosEmpty: 'Hold the phone on its side: landscape photos fit best. Bright daylight and a plain background help.',
    pick: 'Add photos', pickMore: 'Add more', take: 'Take a photo', drop: 'or drop them here', dropNow: 'Drop your photos here',
    main: 'Main photo', photoN: (i, all) => `Photo ${i} of ${all}`, adjustN: (i, all) => `Adjust photo ${i} of ${all}`, waiting: 'Getting ready', sending: (p) => `${p}%`, sendingLabel: (p) => `Uploading, ${p} percent`, failed: 'Not uploaded',
    full: (n) => `A product can have ${n} photos. The others were left out.`,
    heic: (f) => `“${own(f)}” is an iPhone photo in a format this browser cannot open. Add it from the iPhone itself, or save it as JPEG first.`,
    notPhoto: (f) => `“${own(f)}” is not a photo we can use. Use JPEG, PNG or WebP.`, tooLarge: (f) => `“${own(f)}” is too large. Photos can be up to 15 MB.`, photoFailed: (f) => `“${own(f)}” was not uploaded. Tap it to try again.`,
    adjust: 'Adjust photo', adjustHint: 'Drag the photo until the best part is in the frame. The store shows exactly this. Landscape photos fit best.', adjustFits: 'The whole photo fits in the frame, which is 4:3.', acrossLabel: 'Move the photo left or right', downLabel: 'Move the photo up or down',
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
    add: 'Add to bag', make: 'Make it yours', fromWord: 'From',
    stock: 'Stock', notCounted: 'Not counted', leftNow: (n) => (n ? `${n} left` : 'None left'),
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
    title: 'Shop details', orders: 'Orders', ordersText: 'Shoppers send you what is in their bag. They pay nothing online: you get in touch with them.', takeOrders: 'Take orders', takeOrdersHint: 'Switched off, the bag says that checkout opens soon.', says: 'What shoppers read about paying and delivery', saysHint: 'Shown above the button “Send order”. Say how you will reach them, how they can pay and how it gets to them.',
    zone: 'Time zone', zoneText: 'Sales, coupons and news begin and end at midnight here.',
    contact: 'Contact', contactText: 'Shown at the bottom of every page. Leave out what you do not want to show.',
    email: 'Email', phone: 'Phone', phoneHint: 'With the country code, for example +1 555 010 0199', whatsapp: 'WhatsApp', whatsappHint: 'With the country code. Shoppers tap it to write to you.', address: 'Address', hours: 'Opening hours', hoursHint: 'For example: Monday to Friday, 10 to 18',
    social: 'Social links', socialText: 'Type your @name or paste the address of your page, then choose how it looks at the foot of the store.',
    showIcon: 'Show icon', showText: 'Show text', linkText: 'Text of the link', inFooter: 'In the store', nobody: 'Nobody will see this link. Switch on the icon or the text.', needText: 'Write the text that shoppers see, or switch it off.', test: (n) => `Test the ${own(n)} link`,
    networks: { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', snapchat: 'Snapchat', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', telegram: 'Telegram' }, socialWrong: (n) => `This is not a ${own(n)} name or address. Try your @name.`,
    shipping: 'Shipping', fixed: 'One price for every order', free: 'Free', open: 'Not decided yet', shippingPrice: 'Price of shipping', needShipping: 'Write what shipping costs, for example 5.', note: 'A line about shipping', noteHint: 'Optional, shown in the bag. For example: Sent within 3 days.',
    pickup: 'Local pickup', pickupOn: 'Offer local pickup', pickupOnHint: 'Shoppers choose between shipping and picking it up themselves.', pickupPrice: 'Price of pickup', pickupPriceHint: 'Leave it empty when it is free.', pickupHours: 'Hours for pickup', from: 'From', until: 'Until', pickupWhere: 'Shoppers see your address from Contact, above.', pickupNoWhere: 'Write your address under Contact, above, so that shoppers know where to go.', needTime: 'Choose a time.', timeOrder: 'This has to be later than the beginning.', needPickup: 'Write a price, for example 2, or leave it empty.',
    bag: 'How the bag will look', goods: 'Goods', shippingRow: 'Shipping', total: 'Total', freeRow: 'Free', openRow: 'Shipping is added later.',
    currency: 'Currency', currencyText: 'Only the sign changes. Your prices keep their numbers.', currencyCommon: 'Often used', currencyAll: 'All currencies',
    emailWrong: 'This does not look like an email address.', phoneWrong: 'Write the number with its country code, for example +1 555 010 0199.', saved: 'Saved. The store shows it now.',
  },

  email: {
    title: 'Email', text: 'Customers get their order by email, with the link to follow it. The emails go out from a mailbox of yours.',
    on: 'Send customers their order by email', onHint: 'One email when an order comes in. You see beside each order whether it went out.', first: 'Send yourself a test email below first. When it has gone out, you can switch this on.', isOn: 'Emails go out',
    box: 'Your mailbox', boxText: 'Your mail provider tells you the server and the port. These are for a mailbox at Hostinger.', name: 'Sender', nameHint: 'Customers see this name.', address: 'Email address', password: 'Password of the mailbox', passwordKept: 'It is saved. Leave this empty to keep it.', passwordHint: 'Nobody can read it here again, not even you.', host: 'Server', port: 'Port', portHint: '465 or 587',
    test: 'Test', testText: 'A short email goes out with what stands above, saved or not.', to: 'Send it to', send: 'Send a test email', sending: 'Sending it. This takes a few seconds.', sent: (a) => `It went out to ${a}. Look whether it arrived, also in the spam folder.`, nowOn: 'Now you can switch on sending, at the top.',
    needName: 'Write a name for the sender.', needAddress: 'Write an email address like name@example.com.', needPassword: 'Type the password of this mailbox.', again: 'Type the password once more: the address or the server is another one now.', needHost: 'Write the name of the server, for example smtp.hostinger.com.', needPort: 'Write a number. It is 465 or 587.', notTested: 'Send a test email with these settings first.',
    remove: 'Remove this mailbox', askRemove: 'Remove this mailbox?', askRemoveText: 'Its password is deleted here, and no more emails go out. The mailbox itself stays as it is.', removeYes: 'Remove it', removed: 'The mailbox is removed', saved: 'Saved', savedOn: 'Saved. New orders are sent by email.',
  },

  beads: {
    title: 'Bead prices', text: 'What shoppers pay on “Make yours”: the piece itself, plus every bead, letter and charm on it.',
    changes: (n) => `${products(n)} ${n === 1 ? 'changes' : 'change'} with these prices:`, changesNone: 'No product changes with these prices at the moment.',
    bases: 'The piece itself', bead: 'Beads', letter: 'Letters', charm: 'Charms', each: 'each', priceOf: (n) => `Price of ${own(n)}`, wrong: 'Write a price, for example 1.50.', saved: 'Saved. The new prices are on the store.',
  },

  deleted: { title: 'Deleted products', text: 'They stay here for 30 days, then they are gone for good.', none: 'Nothing here', noneText: 'Products you delete wait here for 30 days, in case you want them back.', days: (n) => (n <= 0 ? 'Gone for good today' : `Gone for good in ${plural(n, 'day', 'days')}`), back: 'Bring back', backThis: (n) => `Bring ${own(n)} back`, isBack: (n) => `“${own(n)}” is back, hidden for now`, show: 'Show on the store' },

  more: { title: 'More', news: 'A bar or a card with your news', coupons: 'Codes that take something off', home: 'Choose what stands on the first page', tags: 'How shoppers find things', shop: 'Orders, contact, shipping, currency', email: 'Send customers their order', beads: 'For “Make yours” and pieces with a name', deleted: 'Bring something back', account: 'Change your password' },

  orders: {
    title: 'Orders', write: 'Write down a sale', find: 'Find a name, phone, email or piece', all: 'All', states: { new: 'New', making: 'Making', sent: 'Sent', done: 'Done', cancelled: 'Cancelled' }, show: 'Show',
    pieces: (n) => plural(n, 'piece', 'pieces'), paid: 'Paid', notPaid: 'Not paid yet', short: 'Something is missing', noName: 'No name', elsewhere: 'Sold elsewhere', older: 'Show older orders',
    closed: 'Shoppers cannot send orders yet', closedText: 'They can fill the bag, but it says that checkout opens soon.', open: 'Open orders', openAsk: 'Open orders now?', openAskText: 'Shoppers can then send you what is in their bag, with name, email, phone and address. They pay nothing online: you get in touch with them.', openNo: 'Not yet', opened: 'Orders are open', words: 'What shoppers read about it',
    none: 'No orders yet', noneText: 'When a shopper sends an order, it appears here. You can also write down what you sold elsewhere.', noMatch: 'Nothing found', noMatchText: 'Try another word, or look at all orders.', noneOf: { new: 'No new orders', making: 'Nothing is being made', sent: 'Nothing is on its way', done: 'Nothing is done yet', cancelled: 'Nothing was cancelled' }, reset: 'Show all orders', found: (n) => plural(n, 'order', 'orders'),
  },

  order: {
    title: (n) => `Order ${n}`, sale: (n) => `Sale ${n}`, sent: (t) => `Order ${t}`, steps: { new: 'New', making: 'Making', sent: 'Sent', done: 'Done' }, progress: 'How far it is',
    next: { new: 'Start making', making: 'Sent', sent: 'Done' }, said: { new: 'It is new again', making: 'You are making it now', sent: 'It is on its way', done: 'It is done', cancelled: 'The order is cancelled' }, isDone: 'This order is done.', isCancelled: 'This order is cancelled. The pieces are back in Stock.',
    menu: 'More for this order', back: { making: 'Back to New', sent: 'Back to Making', done: 'Back to Sent' }, straight: 'It is done', cancel: 'Cancel the order', askCancel: 'Cancel this order?', askCancelText: 'The pieces go back into Stock. You can take the order up again later.', cancelYes: 'Cancel the order', cancelNo: 'Keep it', again: 'Take it up again', print: 'Print',
    customer: 'Customer', call: 'Call', write: 'Write', writeLabel: 'Write on WhatsApp', hello: (name, n) => `Hello${name ? ` ${name}` : ''}, this is about your order ${n}.`, copyAddress: 'Copy the address', copied: 'Copied', says: 'Their note', mailTo: (a) => `Write an email to ${a}`, mailSubject: (n) => `Your Ceila order ${n}`, noCustomer: 'No name, phone or email was written down.', noCountry: 'To write on WhatsApp, this number needs its country code.',
    wipe: 'Remove their details', askWipe: 'Remove name, email, phone and address?', askWipeText: 'Their link to follow the order ends too. The order and its pieces stay, so your numbers stay right. This cannot be taken back.', wipeYes: 'Remove details', wiped: 'The details are removed',
    pieces: 'What to make', piecesSold: 'What was sold', times: (n) => `${n} of these`, letters: 'Letters', parts: 'Lay these out', larger: 'Look closer', eachOf: (n) => (n > 1 ? `For one of them. You make ${n}.` : ''),
    short: 'Not enough in Stock', shortText: 'Get these before you start.', missing: (n) => `${n} missing`, stock: 'Open Stock',
    money: 'To pay', goods: 'Pieces', coupon: (c) => `Coupon ${c}`, shipping: 'Shipping', free: 'Free', openShipping: 'Not decided', total: 'Total', paid: 'Paid', isPaid: 'Marked as paid', isUnpaid: 'Marked as not paid',
    note: 'Note for yourself', noteHint: 'Only you see it. It is saved by itself.', noteSaved: 'Saved', noteWaits: 'Not saved yet. It is kept on this device.', history: 'What happened',
    pickup: 'Local pickup', ready: 'Ready', readyNext: 'Ready for pickup', readySaid: 'It is ready for pickup', backReady: 'Back to Ready',
    forThem: 'For the customer', copyLink: 'Copy tracking link', linkCopied: 'The link is copied', linkHint: 'There they see how far the order is, until it is done.', mail: { off: 'Email is not set up.', none: 'No email went out for this order.', waiting: 'The email is waiting to go out.', sent: (t) => `The email went out: ${t}.`, failed: 'The email did not go out.' }, setUp: 'Set up email', sendAgain: 'Send again', sendNow: 'Send the email', isSending: 'The email is on its way out',
  },

  sold: {
    title: 'Write down a sale', text: 'For what you sold at a market, by message or to a friend. It counts in your numbers and comes out of Stock.', product: 'What did you sell?', choose: 'Choose a product', another: 'Add another', other: 'Something that is not in the shop', otherName: 'What was it?', change: 'Choose something else', qty: (n) => `How many: ${own(n)}`, howMany: 'How many', price: 'Price for one', priceOf: (n) => `Price for one: ${own(n)}`, remove: (n) => `Take ${own(n)} out`, day: 'When', otherDay: 'Another day', theDay: 'Which day?', name: 'Who bought it?', nameHint: 'Leave it empty if you like.', email: 'Email', emailHint: 'Leave it empty if you do not have it.', phone: 'Phone', note: 'Note for yourself', more: 'Name, email, phone and note', paid: 'It is paid', total: 'Together', go: 'Write it down', done: 'It is written down', see: 'See it', need: 'Choose what you sold.', needName: 'Write what it was.', needPrice: 'Write a price, for example 24.50.', future: 'This day has not come yet.', needDay: 'Choose a day.',
  },

  sale: {
    title: 'Put on sale', on: 'On sale', onHint: 'Gets a ribbon and the tag “On sale” in the shop.', how: 'What kind of sale', percent: 'Percentage', price: 'New price', percentOff: 'How much off', newPrice: 'New price', until: 'Last day', untilHint: 'Leave it empty and it runs until you end it.',
    pay: 'Shoppers pay', insteadOf: (p) => `instead of ${p}`, untilDay: (d) => ` until ${d}`, manyPay: (n, day) => `Shoppers pay ${n}% less for each of them${day}.`, go: 'Put on sale', put: 'Put on sale', change: 'Change the sale', end: 'End the sale', several: (n) => `Put ${products(n)} on sale`,
    isOn: (n) => `${own(n)} is on sale`, isOff: (n) => `The sale of ${own(n)} has ended`, manyOn: (n) => `${products(n)} ${n === 1 ? 'is' : 'are'} on sale`, manyOff: (n) => `The sale of ${products(n)} has ended`, off: (n) => `${n}% off`, newPriceIs: (p) => `Sale, ${p}`,
    needPercent: 'Write a number from 1 to 99.', needPrice: 'Write a price, for example 18.', lower: (p) => `This has to be less than ${p}.`, past: 'This day is over already.',
  },

  coupons: {
    title: 'Coupons', add: 'New coupon', newTitle: 'New coupon', editTitle: 'Change coupon', none: 'No coupons yet', noneText: 'A coupon is a code you give to people. They type it into their bag and pay less.',
    states: { runs: 'Works now', waits: 'Not started yet', over: 'Over', 'used-up': 'Used up', off: 'Switched off' }, used: (n) => (n ? `Used ${n === 1 ? 'once' : `${n} times`}` : 'Not used yet'),
    menu: (c) => `More for ${c}`, edit: 'Change', copy: 'Copy the code', copyThis: (c) => `Copy ${c}`, copied: (c) => `${c} is copied`, switchOff: 'Switch off', switchOn: 'Switch on', isOff: (c) => `${c} is switched off`, isOn: (c) => `${c} is switched on`,
    ask: (c) => `Delete ${c}?`, askText: 'Nobody can use it any more. Orders that used it stay as they are.', askYes: 'Delete coupon', isDeleted: (c) => `${c} is deleted`, isMade: (c) => `${c} is ready`,
    code: 'Code', codeHint: 'Short and easy to type. Capitals or small letters make no difference.', make: 'Make one up', kind: 'What it takes off', kinds: { percent: 'Percentage', amount: 'Amount', shipping: 'Free shipping' }, limits: 'Limits, if you want any',
    leastLabel: 'Only for orders of at least', leastHint: 'Leave it empty for every order.', fromLabel: 'First day', untilLabel: 'Last day', timesLabel: 'How often it can be used', timesHint: 'All shoppers together. Leave it empty for no limit.', on: 'Shoppers can use it', onHint: 'You can switch it off and on at any time.',
    off: (x) => `${x} off`, freeShipping: 'Free shipping', least: (p) => ` orders of ${p} or more`, leastFree: (p) => ` for orders of ${p} or more`, from: (d) => `from ${d}`, until: (d) => `until ${d}`, times: (n) => (n === 1 ? 'for one order only' : `for the first ${n} orders`), saysLater: 'What it does is said here in one sentence.', go: 'Make the coupon',
    needCode: 'Type a code, or have one made up.', shortCode: 'Use 3 to 24 letters or numbers, without spaces.', needPercent: 'Write a number from 1 to 100.', needAmount: 'Write an amount, for example 5.', order: 'The last day comes before the first one.',
  },

  news: {
    title: 'News', add: 'New message', newTitle: 'New message', editTitle: 'Change message', none: 'No news yet', noneText: 'Tell shoppers about a sale, a holiday or something new: in a bar at the top of the store, or on a card that comes up once.',
    states: { runs: 'On the store', waits: 'Not started yet', over: 'Over', off: 'Switched off' },
    now: 'On the store right now', nothing: 'Nothing', behind: 'A newer one is shown instead', always: 'No end', fromDay: (d) => `from ${d}`, untilDay: (d) => `until ${d}`,
    kind: 'Where it appears', kinds: { bar: 'Bar at the top', popup: 'Card that comes up' }, kindText: { bar: 'One line, on every page', popup: 'Once for each visitor, after a few seconds' },
    head: 'Headline', text: 'Text', link: 'Button', noButton: 'No button', toShop: 'To the shop', toSale: 'To everything on sale', toMake: 'To “Make yours”', toOther: 'To another address', address: 'Address', addressHint: 'Starts with https://', button: 'Words on the button', look: 'Have a look',
    coupon: 'Coupon to show', noCoupon: 'None', picture: 'Picture', addPicture: 'Add a picture', otherPicture: 'Another picture', colour: 'Colour', looks: { cherry: 'Cherry', blush: 'Blush' }, on: 'Show it', onHint: 'You can switch it off and on at any time.',
    preview: 'How it looks in the store', phone: 'Phone', computer: 'Computer', sample: 'Your text appears here', go: 'Put it on the store', need: 'Write something first.', wrongAddress: 'This is not an address. It starts with https://.',
    menu: 'More for this message', edit: 'Change', switchOff: 'Switch off', switchOn: 'Switch on', isOff: 'It is off the store', isOn: 'It is switched on', isRunning: 'It is on the store', ask: 'Delete this message?', askText: 'It leaves the store right away.', askYes: 'Delete message', isDeleted: 'The message is deleted',
  },

  numbers: {
    title: 'Numbers', which: 'Which time', days: { 7: '7 days', 30: '30 days', 90: '90 days', 365: 'A year' }, in: (d) => `in ${span(d)}`, more: (x, d) => `${x} more than ${before(d)}`, less: (x, d) => `${x} less than ${before(d)}`, same: (d) => `the same as ${before(d)}`, noneBefore: (d) => `nothing in ${before(d)}`, wasBefore: (x, d) => `It was ${x} in ${before(d)}.`, noSales: 'Nothing sold yet.',
    none: 'Nothing to count yet', noneText: 'As soon as somebody visits your store or buys something, you see it here. Sales you write down count too.',
    orders: (n) => (n === 1 ? 'order' : 'orders'), visits: (n) => (n === 1 ? 'visit' : 'visits'), average: 'for an order, on average', chart: 'Sales over time. Use the arrow keys to go from one to the next.', asList: 'Show as a list', table: ['When', 'Orders', 'Sales'], week: (a, b) => `${a} to ${b}`, bestOf: (when, d) => `${when}, the best ${d > 90 ? 'month' : d > 30 ? 'week' : 'day'}`,
    best: 'Sold most often', sold: (n) => `${n} sold`, custom: 'Pieces made to order', customText: (n, sum) => `${plural(n, 'order', 'orders')}, ${sum} together.`, names: (n) => `${plural(n, 'piece', 'pieces')} with a name.`, asked: 'Beads and charms on them', looked: 'Looked at, but not bought', lookedText: 'A better photo, another price or a sale may help.', soldOnly: (n) => `only ${n} sold`, noneSold: 'none sold', looks: (n) => `${n} looks`,
    coupons: 'Coupons used', givenAway: (x) => `${x} taken off`, stock: 'Running low', out: (n) => `${plural(n, 'product is', 'products are')} sold out`, low: (n) => `${plural(n, 'thing is', 'things are')} nearly gone`, foot: 'Cancelled orders are not counted, and neither are your own visits.',
  },

  home: {
    title: 'Home page', order: 'Order of the page', orderText: 'Drag the parts, or use the arrows. Switch off what you do not want to show.',
    hero: 'Necklace with your logo', heroText: 'Always first', parts: { featured: 'Featured pieces', ready: 'Ready to go as they are', handmade: 'Made by hand', make: 'Make yours' },
    showPart: (n) => `Show ${n}`, partOn: (n) => `${n} is on the home page`, partOff: (n) => `${n} is hidden`, partHidden: 'Hidden', noPieces: 'No pieces chosen yet, so it does not show', noHand: 'Shows once a handmade piece has a photo',
    featured: 'Featured pieces', featuredText: 'They hang on a string of pearls. Drag them into the order you like.', ready: 'Ready to go as they are', readyText: 'These are cards. The first one is the largest.',
    add: 'Add pieces', addN: (n) => `Add ${n}`, added: (n) => `${plural(n, 'piece is', 'pieces are')} on the home page`, of: (n, all) => `${n} of ${all}`, saved: 'The home page has the new order', takeOff: 'Take off the home page', takeOffThis: (n) => `Take ${own(n)} off`, isOff: (n) => `${own(n)} is off the home page`,
    hidden: 'Hidden, so it is not shown', out: 'Sold out', gone: 'Deleted product', empty: { featured: 'Nothing yet, so this part is not on the home page.', ready: 'Nothing yet, so this part is not on the home page.' },
  },

  stock: {
    title: 'Stock', products: 'Products', parts: 'Beads and letters', all: 'All', low: 'Low', out: 'Out', missing: (n) => `${n} missing`, count: 'Count', countThis: (n) => `Count ${own(n)}`, notCounted: (n) => `${own(n)}, not counted`,
    start: 'Tap Count on a product and type how many you have. From then on, orders take them off by themselves.', startParts: 'Count the beads you want to keep an eye on. An order for a piece with a name then takes its beads off by itself.', none: 'Once you have products, you can count them here.',
    howMany: (n) => `How many: ${own(n)}`, less: (n) => `One less: ${own(n)}`, more: (n) => `One more: ${own(n)}`, change: (n, c) => `${own(n)}: ${c} left. Type another number`, keep: 'Keep this number', nowLeft: (n, c) => (c < 0 ? `${own(n)}: ${-c} missing` : `${own(n)}: ${c} left`), stopped: (n) => `${own(n)} is no longer counted`, wrong: 'Write a whole number, for example 12.',
    letter: (l) => `Letter ${l}`, colour: 'Colour of the letters', countLetters: 'Count letters', lettersHint: 'Leave a letter empty if you do not count it.', lettersSaved: (n) => `Saved, ${plural(n, 'letter', 'letters')} changed`,
    left: 'How many are left', leftHint: 'Leave it empty if you do not want to count it.', kept: 'Where it is kept', keptHint: 'For example: Drawer 2, red box', warn: 'Warn me at', why: 'What happened?', whys: { counted: 'Counted', came: 'New ones came', sold: 'Sold', broken: 'Broken or lost', order: 'Order', cancelled: 'Order cancelled', start: 'Counted' },
    past: 'What came and went', noPast: 'Nothing yet.', older: 'Show older', noLine: 'This could not be loaded right now.', stop: 'Stop counting this',
  },

  account: { title: 'Account', signedInAs: 'Signed in as', password: 'Change password', current: 'Password now', next: 'New password', nextHint: 'At least 8 characters. A short sentence is easy to remember.', go: 'Change password', needCurrent: 'Type the password you use now.', short: 'Use at least 8 characters.', wrong: 'This is not the password you use now.', changed: 'Your password is changed. Other devices are signed out.', out: 'Sign out' },
}
