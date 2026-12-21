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
  // Keys for live GIF search in the GIF picker. Giphy is the live provider,
  // with Klipy as a second provider and an old Tenor key as an optional
  // fallback (Google shut down the public Tenor API on June 30, 2026).
  // Klipy asks that requests come from the end-user browser, so its key is
  // only used here, not on the server. With no working key the offline GIF
  // library is used. When you run the ChudCord server, set GIPHY_KEY on the
  // server instead; the key then stays off the browser.
  //   Giphy key: https://developers.giphy.com/dashboard/
  //   Klipy key: https://partner.klipy.com/
  // These keys are visible to anyone who opens the page or the single file.
  tenorKey: '',
  giphyKey: 'EtPPpbRaIa9CCaTgcGFarHkIMEppQNyU',
  klipyKey: 'w6TwkcecYXqZ3bLgRD0Qjz9NF7I45YEGhVHbAIkfSpQ4RRS3oXxf0k344Egx42Sz'
};
