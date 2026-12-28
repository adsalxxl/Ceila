-- A shop made by the program of round 2 (main at b9c894c), with invented products, photos, orders and news of the owner's own. Only read by db.test.js.
PRAGMA foreign_keys = OFF;
CREATE TABLE categories ( id TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, locked INTEGER NOT NULL DEFAULT 0, place INTEGER NOT NULL );
CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE);
CREATE TABLE products ( id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category_id TEXT NOT NULL REFERENCES categories(id), price INTEGER NOT NULL, brief TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', made TEXT NOT NULL DEFAULT '', fits TEXT NOT NULL DEFAULT '', handmade INTEGER NOT NULL DEFAULT 0, customisable INTEGER NOT NULL DEFAULT 0, sold_out INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, on_home INTEGER NOT NULL DEFAULT 0, place INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT , sale_kind TEXT, sale_value INTEGER, sale_until TEXT, stock INTEGER CHECK (stock >= 0), low INTEGER NOT NULL DEFAULT 2, kept_in TEXT NOT NULL DEFAULT '', featured INTEGER, home_place INTEGER);
CREATE TABLE product_tags ( product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE, PRIMARY KEY (product_id, tag_id) );
CREATE TABLE photos ( id TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL, product_id INTEGER REFERENCES products(id), place INTEGER NOT NULL DEFAULT 0, x REAL NOT NULL DEFAULT 50, y REAL NOT NULL DEFAULT 50, loose_since TEXT );
CREATE TABLE prices (id TEXT PRIMARY KEY, price INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE owner (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password TEXT NOT NULL);
CREATE TABLE sessions (token TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
CREATE TABLE devices (token TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
CREATE TABLE parts (id TEXT PRIMARY KEY, stock INTEGER, low INTEGER NOT NULL DEFAULT 5, kept_in TEXT NOT NULL DEFAULT '');
CREATE TABLE orders ( id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE, key TEXT UNIQUE, source TEXT NOT NULL, state TEXT NOT NULL, paid INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', own_note TEXT NOT NULL DEFAULT '', goods INTEGER NOT NULL, coupon TEXT, coupon_id INTEGER, off INTEGER NOT NULL DEFAULT 0, shipping INTEGER, total INTEGER NOT NULL, history TEXT NOT NULL DEFAULT '[]' );
CREATE TABLE order_lines ( order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, place INTEGER NOT NULL, product_id INTEGER REFERENCES products(id) ON DELETE SET NULL, name TEXT NOT NULL, qty INTEGER NOT NULL, was INTEGER NOT NULL, price INTEGER NOT NULL, photo_id TEXT, design TEXT, letters TEXT NOT NULL DEFAULT '', PRIMARY KEY (order_id, place) );
CREATE TABLE stock_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, product_id INTEGER REFERENCES products(id) ON DELETE CASCADE, part TEXT, change INTEGER, after INTEGER, why TEXT NOT NULL DEFAULT '', order_number TEXT );
CREATE TABLE coupons ( id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, value INTEGER NOT NULL DEFAULT 0, from_day TEXT, until_day TEXT, least INTEGER, times INTEGER, is_on INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '' );
CREATE TABLE news ( id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', button_text TEXT NOT NULL DEFAULT '', button_link TEXT NOT NULL DEFAULT '', coupon TEXT, photo_id TEXT REFERENCES photos(id), from_day TEXT, until_day TEXT, is_on INTEGER NOT NULL DEFAULT 1, look TEXT NOT NULL DEFAULT 'cherry', created_at TEXT NOT NULL );
CREATE TABLE views (day TEXT NOT NULL, page TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page)) WITHOUT ROWID;
CREATE INDEX photos_of ON photos(product_id);
CREATE INDEX orders_at ON orders(at);
CREATE INDEX orders_day ON orders(day);
CREATE INDEX order_lines_of ON order_lines(product_id);
CREATE INDEX order_lines_photo ON order_lines(photo_id);
CREATE INDEX stock_log_product ON stock_log(product_id);
CREATE INDEX stock_log_part ON stock_log(part);
CREATE INDEX stock_log_order ON stock_log(order_number);
INSERT INTO categories (id,name,key,locked,place) VALUES
('bag-charm','Bag charms','bag charms',1,0),
('necklace','Necklaces','necklaces',1,1),
('bracelet','Bracelets','bracelets',1,2),
('earrings','Earrings','earrings',0,3),
('phone-strap','Phone straps','phone straps',1,4),
('home','For the home','for the home',0,5);
INSERT INTO tags (id,name,key) VALUES
(1,'Gift','gift'),
(2,'Cherry','cherry');
INSERT INTO products (id,slug,name,category_id,price,brief,text,made,fits,handmade,customisable,sold_out,hidden,on_home,place,created_at,updated_at,deleted_at,sale_kind,sale_value,sale_until,stock,low,kept_in,featured,home_place) VALUES
(1,'cherry-bag-charm','Cherry bag charm','bag-charm',2400,'Two glass cherries and a gold-tone leaf.','Two glass cherries and a gold-tone leaf on a clip that fits most bag straps.','Glass cherries, a gold-tone leaf and clip','Most bag straps',0,0,0,0,1,0,'2026-12-28T04:14:55.465Z','2026-12-28T04:15:06.013Z',NULL,'price',1800,'2027-01-03',11,2,'Drawer 1',0,NULL),
(2,'lily-bag-charm','Crocheted lily charm','bag-charm',2800,'Crocheted bells with a loop of pearl beads.','Two crocheted lily of the valley bells with a loop of pearl beads and a silver-tone clip.','Crocheted yarn, pearl beads, a silver-tone clip','A bag strap or a zip',1,0,0,0,0,1,'2026-12-28T04:15:05.465Z','2026-12-28T04:15:06.066Z',NULL,NULL,NULL,NULL,NULL,2,'',5,NULL),
(3,'bow-bag-charm','Bow bag charm','bag-charm',2200,'A gold-tone bow with falling pearl beads.','A gold-tone bow with pearl beads falling from the knot.','A gold-tone bow and pearl beads','A bag strap or a zip',0,0,0,0,1,2,'2026-12-28T04:14:53.465Z','2026-12-28T04:15:11.253Z',NULL,NULL,NULL,NULL,1,2,'',NULL,NULL),
(4,'name-bag-charm','Name bag charm','bag-charm',2700,'Your name, your colours, your charm.','Letter beads on a short strand. Your name, your colours, your charm at the end.','Letter beads, pearl and glass beads, one charm','A bag strap or a zip',1,1,0,0,0,3,'2026-12-28T04:14:52.465Z','2026-12-28T04:14:52.465Z',NULL,NULL,NULL,NULL,NULL,2,'',NULL,NULL),
(5,'pearl-cherry-necklace','Pearl and cherry necklace','necklace',5600,'A full strand with a glass cherry pair.','A full strand of pearl beads with one glass cherry pair at the centre.','Pearl beads and a pair of glass cherries','Your neckline',1,1,0,0,0,4,'2026-12-28T04:14:51.465Z','2026-12-28T04:15:06.057Z',NULL,NULL,NULL,NULL,NULL,2,'',4,NULL),
(6,'heart-necklace','Glass heart necklace','necklace',3600,'A cherry-red heart on a fine chain.','A cherry-red glass heart on a fine gold-tone chain.','A cherry-red glass heart, a fine gold-tone chain','Your neckline',0,0,0,0,1,5,'2026-12-28T04:14:50.465Z','2026-12-28T04:15:11.257Z',NULL,NULL,NULL,NULL,8,2,'',3,NULL),
(7,'name-bracelet','Name bracelet','bracelet',3100,'Pearl beads with your name in the middle.','Pearl beads around the wrist, letter beads in the middle.','Pearl beads and gold-rimmed letter beads','Your wrist',1,1,0,0,0,6,'2026-12-28T04:15:04.465Z','2026-12-28T04:15:06.021Z',NULL,'percent',15,NULL,NULL,2,'',1,NULL),
(8,'glass-bead-bracelet','Glass bead bracelet','bracelet',2600,'Clear, blush and cherry glass beads.','Clear, blush and cherry glass beads between small gold-tone spacers.','Clear, blush and cherry glass beads, gold-tone spacers','Your wrist',1,0,0,0,1,7,'2026-12-28T04:14:48.465Z','2026-12-28T04:14:48.465Z',NULL,NULL,NULL,NULL,3,2,'',NULL,NULL),
(9,'cherry-earrings','Cherry drop earrings','earrings',3200,'A small pair of glass cherries per ear.','A small pair of glass cherries for each ear.','Glass cherries on gold-tone hooks','Pierced ears',0,0,0,0,1,8,'2026-12-28T04:14:47.465Z','2026-12-28T04:15:06.070Z',NULL,NULL,NULL,NULL,14,2,'Box B',NULL,NULL),
(10,'pearl-bow-earrings','Pearl bow earrings','earrings',3400,'Gold-tone bows with a single pearl bead.','Gold-tone bows, each with a single pearl bead below.','Gold-tone bows, one pearl bead each','Pierced ears',0,0,0,0,1,9,'2026-12-28T04:14:46.465Z','2026-12-28T04:15:06.029Z',NULL,'percent',25,'2026-12-28',3,3,'Box B',NULL,NULL),
(11,'pearl-phone-strap','Pearl phone strap','phone-strap',2700,'A wrist loop that ties to your case.','A wrist loop of pearl and glass beads that ties to your phone case.','Pearl and glass beads on a cord','A phone case you can tie a loop to',1,1,0,0,0,10,'2026-12-28T04:14:45.465Z','2026-12-28T04:14:45.465Z',NULL,NULL,NULL,NULL,NULL,2,'',NULL,NULL),
(12,'cherry-mug','Hand-painted cherry mug','home',2900,'Wavy rim, painted cherries and blossoms.','A wavy-rimmed mug painted with cherries and blossoms.','','Your shelf or your desk',1,0,0,0,0,11,'2026-12-28T04:14:44.465Z','2026-12-28T04:14:44.465Z',NULL,NULL,NULL,NULL,0,2,'',NULL,NULL),
(13,'jewellery-box','Three-drawer jewellery box','home',3900,'Three lined drawers in a clear box.','A clear box with three lined drawers for rings, earrings and chains.','Clear box, three lined drawers','Rings, earrings and chains',0,0,0,0,0,12,'2026-12-28T04:14:43.465Z','2026-12-28T04:15:06.036Z',NULL,'price',3000,'2026-12-25',5,2,'Top shelf',2,NULL),
(14,'piece-14','خاتم أمي','home',4000,'','','','',0,0,0,0,0,-1,'2026-12-28T04:15:11.242Z','2026-12-28T04:15:11.242Z',NULL,NULL,NULL,NULL,NULL,2,'',NULL,NULL),
(15,'copy-of-glass-heart-necklace','Copy of Glass heart necklace','necklace',3600,'A cherry-red heart on a fine chain.','A cherry-red glass heart on a fine gold-tone chain.','A cherry-red glass heart, a fine gold-tone chain','Your neckline',0,0,0,1,0,-2,'2026-12-28T04:15:11.264Z','2026-12-28T04:15:11.265Z',NULL,NULL,NULL,NULL,NULL,2,'',NULL,NULL);
INSERT INTO product_tags (product_id,tag_id) VALUES
(1,1),
(1,2),
(7,1),
(9,2);
INSERT INTO photos (id,width,height,product_id,place,x,y,loose_since) VALUES
('xHVEuHZfkSjV',1200,1500,1,0,50,50,NULL),
('DQv9OS5k2C1y',1200,1500,1,1,50,50,NULL),
('iQ0x9W0UAljw',800,1000,2,0,50,50,NULL),
('j1Dhy364Zy0A',1200,1500,3,1,50,50,NULL),
('r6qIJ8dcGOF2',1200,1500,3,2,50,50,NULL),
('U2wjjEiIjMe7',1200,1500,4,0,50,50,NULL),
('yXNTBKDlGMNy',1200,1500,4,1,50,50,NULL),
('tXxneYjcqvy2',1200,1500,5,0,50,50,NULL),
('vhY93P8hmLs7',1200,1500,5,1,50,50,NULL),
('0a9SpHMevhl9',1200,1500,6,0,30,70,NULL),
('du48zmKkZbpA',1200,1500,6,1,30,70,NULL),
('mYBC09oKERTQ',1200,1500,7,0,50,50,NULL),
('qdXUFZxgt0Q7',1200,1500,7,1,50,50,NULL),
('RrWVpRo0n3z2',1200,1500,8,0,50,50,NULL),
('dhvear2C3AMs',1200,1500,8,1,50,50,NULL),
('vTCY4kvZuq3r',1200,1500,9,0,50,50,NULL),
('WxF2LJwKKzjm',1200,1500,9,1,50,50,NULL),
('ZaEx4U2zSdqK',1200,1500,10,0,50,50,NULL),
('nzcjKCshIJPV',1200,1500,10,1,50,50,NULL),
('xOKbaqD24hjD',1200,1500,11,0,50,50,NULL),
('xpQZxGXX7YQt',1200,1500,11,1,50,50,NULL),
('ikZNglEvhiZV',800,1000,12,0,50,50,NULL),
('qAqQTrxEAwVa',800,1000,13,0,50,50,NULL),
('u8xMHNNb1LbV',1000,1600,14,0,50,12.5,NULL),
('Txg05pUAg4VU',1200,675,3,0,20,50,NULL),
('7mT45lCf1wUx',1200,1500,15,0,30,70,NULL),
('VxzrTrBmhAsF',1200,1500,15,1,30,70,NULL);
INSERT INTO prices (id,price) VALUES
('base:bag-charm',1200),
('base:bracelet',1400),
('base:necklace',2200),
('base:phone-strap',1000),
('piece:pearl',100),
('piece:small-pearl',50),
('piece:glass',100),
('piece:spacer',50),
('piece:letter',150),
('piece:cherry',800),
('piece:bow',600),
('piece:heart',600),
('piece:flower',500),
('piece:star',400);
INSERT INTO settings (key,value) VALUES
('currency','"USD"'),
('seeded','"2026-12-28T04:15:05.465Z"'),
('contact','{"email":"hello@example.com","phone":"+44 20 7946 0000","whatsapp":"+44 7700 900000","address":"1 Example Street\nLondon","hours":"Monday to Friday, 9 to 5"}'),
('social','{"instagram":"https://www.instagram.com/ceila.co","facebook":"https://facebook.com/ceila","tiktok":"","snapchat":"","pinterest":"","youtube":"","x":"","telegram":""}'),
('shipping','{"price":4.5,"note":"Two to four days"}'),
('orders','{"open":true,"says":"We will call or write to you to arrange payment and delivery."}');
INSERT INTO parts (id,stock,low,kept_in) VALUES
('pearl:white',1096,20,'Tin 1'),
('pearl:blush',200,20,'Tin 1'),
('glass:cherry',215,20,'Tin 2'),
('glass:blush',168,20,'Tin 2'),
('spacer:gold',28,20,'Tin 2'),
('heart:cherry',34,20,'Tin 2'),
('cherry:cherry',10,20,'Tin 2'),
('bow:gold',7,20,'Tin 2'),
('star:gold',-2,20,'Tin 2'),
('letter:white:A',-4,4,'Letter case'),
('letter:white:B',10,4,'Letter case'),
('letter:white:C',16,4,'Letter case'),
('letter:white:D',12,4,'Letter case'),
('letter:white:E',9,4,'Letter case'),
('letter:white:F',6,4,'Letter case'),
('letter:white:G',10,4,'Letter case'),
('letter:white:H',7,4,'Letter case'),
('letter:white:I',7,4,'Letter case'),
('letter:white:J',7,4,'Letter case'),
('letter:white:K',7,4,'Letter case'),
('letter:white:L',13,4,'Letter case'),
('letter:white:M',-3,4,'Letter case'),
('letter:white:N',13,4,'Letter case'),
('letter:white:O',19,4,'Letter case'),
('letter:white:P',9,4,'Letter case'),
('letter:white:Q',16,4,'Letter case'),
('letter:white:R',7,4,'Letter case'),
('letter:white:S',10,4,'Letter case'),
('letter:white:T',19,4,'Letter case'),
('letter:white:U',6,4,'Letter case'),
('letter:white:V',12,4,'Letter case'),
('letter:white:W',14,4,'Letter case'),
('letter:white:X',16,4,'Letter case'),
('letter:white:Y',1,4,'Letter case'),
('letter:white:Z',6,4,'Letter case');
INSERT INTO orders (id,number,key,source,state,paid,held,at,day,name,phone,address,note,own_note,goods,coupon,coupon_id,off,shipping,total,history) VALUES
(139,'CE-3H6F','an-order-for-the-checks-4','store','making',0,1,'2026-12-26T14:24:00.000Z','2026-12-26','Dima Example','+44 7700 900105','6 Example Street
Bath','Black ribbon if you have it','',5850,'SPRING10',1,585,450,5715,'[{"at":"2026-12-28T04:15:07.548Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.558Z","what":"Making"}]'),
(140,'CE-DY7K','an-order-for-the-checks-5','store','sent',1,1,'2026-12-24T15:24:00.000Z','2026-12-24','Rama Example','+44 7700 900106','7 Example Street
London','','',5800,NULL,NULL,0,450,6250,'[{"at":"2026-12-28T04:15:07.575Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.581Z","what":"Sent"},{"at":"2026-12-28T04:15:07.581Z","what":"Paid"}]'),
(141,'CE-NWRX','an-order-for-the-checks-6','store','done',1,1,'2026-12-19T16:24:00.000Z','2026-12-19','Emma Example','+44 7700 900107','8 Example Street
Hull','','',6500,'SPRING10',1,650,450,6300,'[{"at":"2026-12-28T04:15:07.593Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.600Z","what":"Done"},{"at":"2026-12-28T04:15:07.600Z","what":"Paid"}]'),
(142,'CE-7PDC','an-order-for-the-checks-7','store','cancelled',0,0,'2026-12-16T17:24:00.000Z','2026-12-16','Hala Example','+44 7700 900108','9 Example Street
Derby','','',2600,NULL,NULL,0,450,3050,'[{"at":"2026-12-28T04:15:07.616Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.621Z","what":"Cancelled"}]'),
(143,'CE-X799','an-order-for-the-checks-8','store','done',1,1,'2026-12-08T18:24:00.000Z','2026-12-08','Lina Example','+44 7700 900109','10 Example Street
London','','',8600,'WELCOME',2,500,450,8550,'[{"at":"2026-12-28T04:15:07.632Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.638Z","what":"Done"},{"at":"2026-12-28T04:15:07.638Z","what":"Paid"}]'),
(144,'CE-746W','an-order-for-the-checks-9','store','done',1,1,'2026-11-17T19:24:00.000Z','2026-11-17','Yara Example','+44 7700 900110','11 Example Street
London','','',3200,NULL,NULL,0,450,3650,'[{"at":"2026-12-28T04:15:07.657Z","what":"Order came in"},{"at":"2026-12-28T04:15:07.661Z","what":"Done"},{"at":"2026-12-28T04:15:07.661Z","what":"Paid"}]');
INSERT INTO order_lines (order_id,place,product_id,name,qty,was,price,photo_id,design,letters) VALUES
(139,0,11,'Pearl phone strap',1,3300,3300,'xOKbaqD24hjD','phone-strap.gold.g0p0p0p0g1p0p0p0D0I0M0A0g0p0p0p0g1p0p0p0g0','DIMA'),
(139,1,10,'Pearl bow earrings',1,3400,2550,'ZaEx4U2zSdqK',NULL,''),
(140,0,12,'Hand-painted cherry mug',2,2900,2900,'ikZNglEvhiZV',NULL,''),
(141,0,5,'Pearl and cherry necklace',1,6500,6500,'tXxneYjcqvy2','necklace.gold.p0p0p0p0g0p0p0m0g1m0p0p0s0E0M0M0A0c0s0p0b0p0m0g1m0p0p0g0p0p0p0p0','EMMA'),
(142,0,8,'Glass bead bracelet',1,2600,2600,'RrWVpRo0n3z2',NULL,''),
(143,0,NULL,'Bracelet',2,3400,3400,NULL,'bracelet.gold.p0p0p0p0m0g1m0g0L0I0N0A0g0m0g1m0p0p0p0p0','LINA'),
(143,1,1,'Cherry bag charm',1,2400,1800,'xHVEuHZfkSjV',NULL,''),
(144,0,9,'Cherry drop earrings',1,3200,3200,'vTCY4kvZuq3r',NULL,'');
INSERT INTO stock_log (id,at,product_id,part,change,after,why,order_number) VALUES
(1,'2026-12-28T04:15:06.076Z',1,NULL,200,200,'counted',NULL),
(2,'2026-12-28T04:15:06.081Z',6,NULL,200,200,'counted',NULL),
(3,'2026-12-28T04:15:06.087Z',3,NULL,200,200,'counted',NULL),
(4,'2026-12-28T04:15:06.093Z',10,NULL,200,200,'counted',NULL),
(5,'2026-12-28T04:15:06.099Z',9,NULL,200,200,'counted',NULL),
(6,'2026-12-28T04:15:06.105Z',12,NULL,200,200,'counted',NULL),
(7,'2026-12-28T04:15:06.111Z',13,NULL,200,200,'counted',NULL),
(8,'2026-12-28T04:15:06.119Z',8,NULL,200,200,'counted',NULL),
(9,'2026-12-28T04:15:06.126Z',12,NULL,-1,199,'broken',NULL),
(10,'2026-12-28T04:15:06.189Z',1,NULL,-1,199,'order','CE-QK7R'),
(11,'2026-12-28T04:15:06.200Z',9,NULL,-1,199,'order','CE-6PMF'),
(12,'2026-12-28T04:15:06.200Z',6,NULL,-2,198,'order','CE-6PMF');
INSERT INTO coupons (id,code,kind,value,from_day,until_day,least,times,is_on,note) VALUES
(1,'SPRING10','percent',10,NULL,'2027-01-17',NULL,NULL,1,'For the market in spring'),
(2,'WELCOME','amount',500,NULL,NULL,3000,50,1,'On the card in every parcel'),
(3,'FREESHIP','free-shipping',0,'2027-01-02','2027-01-09',NULL,NULL,1,''),
(4,'LASTYEAR','percent',20,NULL,'2026-11-28',NULL,NULL,1,'');
INSERT INTO news (id,kind,title,text,button_text,button_link,coupon,photo_id,from_day,until_day,is_on,look,created_at) VALUES
(1,'bar','Free gift wrap this week','Tell us in the note.','To the shop','/shop/',NULL,NULL,NULL,'2027-01-03',1,'cherry','2026-12-28T04:15:06.164Z'),
(2,'popup','A little something for you','Take 10% off your first strand.
The code works in the bag.','Make yours','/make/','SPRING10',NULL,NULL,'2027-01-17',1,'blush','2026-12-28T04:15:06.173Z'),
(3,'bar','Closed for the holidays','','','',NULL,NULL,'2027-01-27','2027-02-03',1,'blush','2026-12-28T04:15:06.178Z');
INSERT INTO views (day,page,n) VALUES
('2026-12-28','*',61),
('2026-12-28','/',49);
PRAGMA user_version = 3;
