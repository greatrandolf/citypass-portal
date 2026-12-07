/** Static assets for the physical ID card (the city's official backgrounds, both 591x1004). */

/**
 * Front background (Magellan's Cross kiosk and vendors, already washed light, no fade).
 * Metro resolves an image `require` to an asset module ID.
 */
export const ID_CARD_FRONT_BACKGROUND: number = require('@/assets/images/id-card/card-front.webp');

/** Back background: chapel photo band at the top, flat light blue below. */
export const ID_CARD_BACK_BACKGROUND: number = require('@/assets/images/id-card/card-back.jpg');
