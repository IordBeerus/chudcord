/*
 * chudcord settings.
 *
 * server: the address of your chudcord chat server, for example
 *   'https://chudcord.onrender.com'. Leave it empty when the server itself
 *   hosts this page (it then uses the same address). With no reachable server
 *   the app runs offline in the browser.
 */
window.CHUDCORD = {
  server: '',
  // Keys for live GIF search in the GIF picker. Giphy is the live provider.
  // Google shut down the public Tenor API on June 30, 2026, so Tenor only
  // stays as an optional fallback for an old key. With no working key the
  // offline GIF library is used. When you run the ChudCord server, set
  // GIPHY_KEY on the server instead; the key then stays off the browser.
  //   Giphy key: https://developers.giphy.com/dashboard/
  // This key is visible to anyone who opens the page or the single file.
  tenorKey: '',
  giphyKey: 'EtPPpbRaIa9CCaTgcGFarHkIMEppQNyU'
};
