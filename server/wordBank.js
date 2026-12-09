import { MORE } from './wordBankMore.js';

/* Word bank, grouped into packs the Room Master can switch on and off.
   A pair can sit in more than one pack. The 10 original pairs from the prototype are first. */

export const PACKS = [
  { id: 'classic', emoji: '🎲', name: 'Classic', desc: 'Everyday things, a bit of everything' },
  { id: 'genz', emoji: '💅', name: 'Gen-Z', desc: 'Slang, socials and internet life' },
  { id: 'food', emoji: '🍕', name: 'Food & Drinks', desc: 'Snacks, meals and sips' },
  { id: 'kids', emoji: '🧸', name: 'Kids-safe', desc: 'Family friendly, nothing awkward' },
  { id: 'spicy', emoji: '🌶️', name: 'Spicy', desc: 'Dating, parties and nights out (PG-13)' },
  { id: 'body', emoji: '🦴', name: 'Body Parts', desc: 'Elbows, eyelashes, burps and bruises' },
];
export const DEFAULT_PACKS = ['classic', 'genz', 'food'];

const P = (packs, category, majority, undercover) => ({ packs, category, majority, undercover });

const RAW = [
  /* the 10 original pairs */
  P(['classic', 'food', 'kids'], 'Food', 'Pizza', 'Burger'),
  P(['classic', 'kids'], 'Animals', 'Cat', 'Dog'),
  P(['classic', 'kids'], 'Transportation', 'Airplane', 'Helicopter'),
  P(['classic', 'food'], 'Drinks', 'Coffee', 'Tea'),
  P(['classic'], 'Technology', 'Laptop', 'Tablet'),
  P(['classic', 'kids'], 'Sports', 'Basketball', 'Volleyball'),
  P(['classic', 'kids'], 'Nature', 'Ocean', 'Lake'),
  P(['classic', 'kids'], 'Clothing', 'Sneakers', 'Boots'),
  P(['classic', 'kids'], 'Places', 'Beach', 'Swimming Pool'),
  P(['classic', 'kids'], 'Entertainment', 'Movie', 'TV Show'),

  /* party pack (added earlier) */
  P(['genz'], 'Gen-Z Slang', 'Rizz', 'Aura'),
  P(['genz'], 'Gen-Z Slang', 'Slay', 'Serve'),
  P(['genz'], 'Gen-Z Slang', 'Cringe', 'Awkward'),
  P(['genz'], 'Gen-Z Slang', 'Main character', 'Side character'),
  P(['genz'], 'Social Media', 'TikTok', 'YouTube Shorts'),
  P(['genz'], 'Social Media', 'Selfie', 'Photo dump'),
  P(['genz', 'kids'], 'Internet', 'Meme', 'GIF'),
  P(['genz'], 'Internet', 'Influencer', 'Streamer'),
  P(['genz'], 'Texting', 'Ghosting', 'Leaving on read'),
  P(['genz'], 'Texting', 'Group chat', 'Discord server'),
  P(['genz', 'food'], 'Drinks', 'Bubble tea', 'Iced coffee'),
  P(['genz', 'food'], 'Snacks', 'Hot Cheetos', 'Takis'),
  P(['genz', 'food'], 'Brunch', 'Avocado toast', 'Açaí bowl'),
  P(['food', 'kids'], 'Fast Food', 'Chicken nuggets', 'Chicken wings'),
  P(['classic', 'kids'], 'Animals', 'Capybara', 'Guinea pig'),
  P(['classic', 'kids'], 'Dogs', 'Corgi', 'Shiba Inu'),
  P(['genz', 'kids'], 'Video Games', 'Minecraft', 'Roblox'),
  P(['genz'], 'Fashion', 'Crocs', 'Slides'),
  P(['classic'], 'Comfy Clothes', 'Hoodie', 'Onesie'),
  P(['classic'], 'Hats', 'Bucket hat', 'Beanie'),
  P(['classic'], 'Music', 'Karaoke', 'Shower singing'),
  P(['classic'], 'Live Music', 'Concert', 'Music festival'),
  P(['classic', 'kids'], 'Hangouts', 'Sleepover', 'Camping trip'),
  P(['classic'], 'Spooky Fun', 'Escape room', 'Haunted house'),
  P(['classic', 'kids'], 'Awkward Moments', 'Sneeze', 'Hiccup'),
  P(['classic', 'genz'], 'Tech', 'AirPods', 'Headphones'),
  P(['classic', 'genz'], 'Tech Panic', 'Low battery', 'No Wi-Fi'),
  P(['classic'], 'Monsters', 'Zombie', 'Vampire'),
  P(['classic', 'kids'], 'Fantasy', 'Mermaid', 'Unicorn'),
  P(['classic', 'kids'], 'School', 'Group project', 'Pop quiz'),

  /* Food & Drinks */
  P(['food'], 'Japanese Food', 'Sushi', 'Ramen'),
  P(['food', 'kids'], 'Breakfast', 'Pancakes', 'Waffles'),
  P(['food', 'kids'], 'Condiments', 'Ketchup', 'Mustard'),
  P(['food'], 'Bakery', 'Donut', 'Bagel'),
  P(['food', 'kids'], 'Desserts', 'Ice cream', 'Frozen yogurt'),
  P(['food'], 'Mexican Food', 'Tacos', 'Burritos'),
  P(['food', 'kids'], 'Movie Snacks', 'Popcorn', 'Nachos'),
  P(['food'], 'French Bakery', 'Croissant', 'Baguette'),
  P(['food', 'kids'], 'Summer Drinks', 'Lemonade', 'Iced tea'),
  P(['food', 'kids'], 'Sweet Treats', 'Cupcake', 'Muffin'),
  P(['food'], 'Sides', 'Fries', 'Onion rings'),
  P(['food'], 'Noodles', 'Spaghetti', 'Pad thai'),

  /* Kids-safe */
  P(['kids'], 'Creatures', 'Dinosaur', 'Dragon'),
  P(['kids'], 'Heroes', 'Superhero', 'Wizard'),
  P(['kids'], 'Toys', 'Lego', 'Play-Doh'),
  P(['kids'], 'Sky Show', 'Rainbow', 'Fireworks'),
  P(['kids'], 'Cold Animals', 'Penguin', 'Polar bear'),
  P(['kids'], 'Costumes', 'Pirate', 'Ninja'),
  P(['kids'], 'Bouncy Fun', 'Trampoline', 'Bouncy castle'),
  P(['kids'], 'Art Class', 'Crayons', 'Markers'),
  P(['kids'], 'Building', 'Snowman', 'Sandcastle'),
  P(['kids'], 'Playground', 'Slide', 'Swing'),

  /* Spicy (PG-13) */
  P(['spicy'], 'Dating', 'Crush', 'Ex'),
  P(['spicy'], 'Dating', 'First date', 'Blind date'),
  P(['spicy'], 'Dating Apps', 'Tinder', 'Bumble'),
  P(['spicy'], 'Romance', 'Flirting', 'Teasing'),
  P(['spicy'], 'Morning After', 'Hangover', 'Food coma'),
  P(['spicy'], 'Romance', 'Kiss', 'Hug'),
  P(['spicy'], 'Night Out', 'Shots', 'Cocktails'),
  P(['spicy'], 'Drinks', 'Wine', 'Beer'),
  P(['spicy'], 'Night Out', 'Nightclub', 'Bar'),
  P(['spicy', 'genz'], 'Dating', 'Situationship', 'Talking stage'),
  P(['spicy', 'genz'], 'Dating', 'Red flag', 'The ick'),
  P(['spicy'], 'Late Night', 'Drunk text', 'Late night call'),
  P(['spicy'], 'Dating', 'Netflix and chill', 'Date night'),
  P(['spicy'], 'Social Media', 'Stalking their Instagram', 'Checking their Spotify'),
  P(['spicy'], 'Parties', 'Bachelor party', 'Wedding reception'),
  P(['spicy'], 'Romance', 'Love letter', 'Valentine card'),
];

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

/* Every pair gets a stable id so "already played" survives a server restart. */
export const WORD_BANK = [...RAW, ...MORE].map((p) => ({ ...p, id: slug(p.majority) + '--' + slug(p.undercover) }));

export const packSize = (id) => WORD_BANK.filter((p) => p.packs.includes(id)).length;
