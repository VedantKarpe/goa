// Example pins for the people we would like on the map: hotels, parties, builders, stories, adverts. Every one is an
// example and says so: "Your hotel here", never a made-up business, set down on a village's own point rather than on
// somebody's building. The cards say what a real pin would do. On in development and in the test version
// (vite build --mode trial), as the clouds are (skies.ts).
import type { Spot } from './spots';

export const PARTNERS_ON = import.meta.env.DEV || import.meta.env.MODE === 'trial';
/** Where "I want this pin" goes: a full link (https://wa.me/…, mailto:…, a form). Empty: the button is left out. */
export const CONTACT = 'https://www.instagram.com/goabuilder/';
export const PARTNER_COL = '#8be36b';

/** [id, icon, kind, title, village, lat, lon, what it is for, what the pin does] */
const LIST: [string, string, string, string, string, number, number, string, string[]][] = [
  ['hotel', '🏨', 'Hotel', 'Your hotel here', 'Majorda', 15.31325, 73.91039, 'Guests see where they will stay before they book.',
    ['Your name and pin on the map of Goa', 'They walk up to it in 3D, and see how near the beach is', 'A button to your own booking page']],
  ['party', '🪩', 'Party', 'Your party here', 'Vagator', 15.59857, 73.74081, 'Tonight, this weekend or New Year: people see what is on and where.',
    ["Shows in What's on, for the dates you give", 'A link to your tickets or guest list', 'It leaves the map by itself when it is over']],
  ['builder', '🏗️', 'Builder', 'Your project here', 'Dona Paula', 15.4582, 73.80387, 'Buyers walk round the neighbourhood from wherever they are.',
    ['Your project at its real spot on the map', 'What is around it: the beach, the church, the market', 'A button to call you or see the plans']],
  ['story', '📖', 'Story', 'Your story here', 'Chandor', 15.26143, 74.044, 'A house, a family, a recipe, a feast. Goa is made of these.',
    ['Your story, pinned where it happened', 'Your name on it', 'Free, for anyone with a Goan story to tell']],
  ['ad', '📣', 'Advert', 'Your advert here', 'Ponda', 15.40103, 74.0064, 'Seen by people who are already looking at Goa.',
    ['Your brand on a pin, in the town you choose', 'A card with your words and your link', 'Always marked as an advert']],
  ['shack', '🍤', 'Shack or restaurant', 'Your shack here', 'Agonda', 15.0411, 73.98824, 'Hungry people find you, on the right beach.',
    ['Your pin on your own stretch of sand', 'Your menu and opening hours', 'WhatsApp and call buttons']],
  ['wedding', '💒', 'Wedding venue', 'Your venue here', 'Cavelossim', 15.18456, 73.94563, 'Couples far away can look around before they fly down.',
    ['Your venue on the map, with what is near it', 'They fly over it and see the setting', 'A button to ask for a date']],
  ['homestay', '🏡', 'Homestay', 'Your homestay here', 'Bicholim', 15.59018, 73.94578, 'For the Goa away from the beaches.',
    ['Your home on the map, next to the big names', 'The temples, farms and lakes close by', 'A button to message you']],
  ['tour', '🛶', 'Tours and trips', 'Your trip here', 'Sanguem', 15.22827, 74.15127, 'Boats, treks, spice farms, dives.',
    ['Your starting point on the map', 'The places on the way', 'A link to book a seat']],
];

export const PARTNERS: Spot[] = PARTNERS_ON ? LIST.map(([id, icon, kind, name, where, lat, lon, line, gives]) =>
  ({ id: `example-${id}`, layer: 'partners', pin: `partner-${id}`, name, icon, colour: PARTNER_COL, kind, where, line, facts: [], gives, lat, lon, rank: 4.5 })) : [];
