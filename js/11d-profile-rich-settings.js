'use strict';
/* ============================================================================
   Rich full profile popout, DM profile panel extras and the extra User
   Settings pages shown in the screen recording (Account, Notifications,
   Server Boost, Subscriptions, Gift Inventory, Billing, Registered Games,
   Activity Privacy, Game Overlay, Connected Apps, Experiments, Build
   Overrides, Developer Options, System, Messaging Permissions).
   ========================================================================== */

/* ---------- Full profile popout (Board / Activity / Wishlist + mutuals) ---------- */
let rpUI = { tab: 'board' };
function rpServerList(id) {
  const shared = state.servers.filter((s) => s.members.includes(id));
  if (shared.length) return shared.slice(0, 4).map((s) => ({ name: s.name, count: s.members.length, color: s.color || '#5865f2', id: s.id, icon: String(s.icon || s.name[0]).slice(0, 2) }));
  return [
    { name: 'ChudCord Community', count: 12480, color: '#5865f2', icon: 'CC' },
    { name: 'Game Night', count: 5321, color: '#23a55a', icon: 'GN' },
    { name: 'Late Night Lounge', count: 2104, color: '#f59e0b', icon: 'LN' }
  ];
}
function rpFriendIds(id) {
  let ids = [...new Set([...(state.friends || []), ...state.servers.flatMap((s) => s.members)])].filter((x) => x !== id && x !== 'you' && getUser(x).name !== 'Deleted User');
  if (!ids.length) ids = Object.keys(USERS).filter((x) => x !== id);
  return ids.slice(0, 3);
}
function rpServerCardHtml(list) {
  if (!list.length) return '<p class="st-muted">No mutual servers yet.</p>';
  return list.map((s) => `<div class="rp-srv"><span class="rp-srv-ic" style="background:${esc(s.color)};--rc:${esc(s.color)}">${esc(s.icon)}</span><div><b>${esc(s.name)}</b><small>${esc(plural(s.count, 'Member'))}</small></div>${s.id ? `<button class="btn grey sm" type="button" data-rp-go-server="${esc(s.id)}">Open</button>` : ''}</div>`).join('');
}
function rpFriendsHtml(ids) {
  if (!ids.length) return '<p class="st-muted">No mutual friends yet.</p>';
  return ids.map((fid) => `<div class="rp-fr">${avatarHtml(fid, 32, { ring: 'var(--popout)' })}<div><b>${esc(getUser(fid).name)}</b><small>${esc(getUser(fid).username)}</small></div><button class="round" type="button" data-act="open-dm" data-uid="${esc(fid)}" data-tip="Message" aria-label="Message">${I.chat}</button></div>`).join('');
}
function rpBodyHtml(id, tab) {
  if (tab === 'activity') return stActivityTabHtml(id);
  if (tab === 'wishlist') return stWishlistTabHtml(id);
  return `<div class="st-wsec"><div class="st-wh"><span>Board</span></div>${stWidgetBoardHtml(id)}</div>`;
}
function richProfileHtml(id) {
  const u = getUser(id);
  const tab = rpUI.tab;
  const fids = rpFriendIds(id), srvs = rpServerList(id);
  return `<div class="prof-full" data-rp-uid="${esc(id)}">
    <div class="prof-full-left"><div class="prof-full-cardwrap">${profileCard(id, { panel: false })}</div></div>
    <div class="prof-full-right">
      <div class="rp-tabs"><button type="button" class="rp-tab${tab === 'board' ? ' on' : ''}" data-rptab="board">Board</button><button type="button" class="rp-tab${tab === 'activity' ? ' on' : ''}" data-rptab="activity">Activity</button><button type="button" class="rp-tab${tab === 'wishlist' ? ' on' : ''}" data-rptab="wishlist">Wishlist</button><span class="grow"></span><button class="ico-btn" type="button" data-rp-close aria-label="Close profile">${I.x}</button></div>
      <div class="rp-scroll">
        <div id="rpBody">${rpBodyHtml(id, tab)}</div>
        <div class="rp-mutual-sec"><h4>${fids.length} Mutual Friend${fids.length === 1 ? '' : 's'}</h4>${rpFriendsHtml(fids)}</div>
        <div class="rp-mutual-sec"><h4>${srvs.length} Mutual Server${srvs.length === 1 ? '' : 's'}</h4>${rpServerCardHtml(srvs)}</div>
        ${u.bio ? '' : ''}
      </div>
      <div class="rp-foot"><button class="btn grey sm" type="button" data-act="open-dm" data-uid="${esc(id)}">Message</button><span class="st-muted">${esc(u.username)}</span></div>
    </div>
  </div>`;
}
function openRichProfile(id, anchor, placement) {
  if (popoutIs('rich:' + id)) { closePopouts(); return; }
  rpUI.tab = 'board';
  const anchorEl = anchor && anchor.getBoundingClientRect ? anchor : null;
  const ar = anchorEl ? anchorEl.getBoundingClientRect() : { left: innerWidth / 2 - 40, top: 110, right: innerWidth / 2, bottom: 140, width: 40, height: 30 };
  const pl = placement || (ar.left > innerWidth * 0.55 ? 'left' : 'right');
  const el = openPopout(richProfileHtml(id), anchorEl || ar, pl, { key: 'rich:' + id, cls: 'rich-pop', gap: 14 });
  el.addEventListener('click', (ev) => {
    const tab = ev.target.closest('[data-rptab]');
    if (tab) {
      rpUI.tab = tab.dataset.rptab;
      const host = el.querySelector('#rpBody');
      if (host) host.innerHTML = rpBodyHtml(id, rpUI.tab);
      el.querySelectorAll('.rp-tab').forEach((b) => b.classList.toggle('on', b.dataset.rptab === rpUI.tab));
      return;
    }
    if (ev.target.closest('[data-rp-close]')) { closePopouts(); return; }
    const srv = ev.target.closest('[data-rp-go-server]');
    if (srv) { const s = serverById(srv.dataset.rpGoServer); if (s) { closePopouts(); closeProfileStudio(); selectServer(s.id); } return; }
    const dm = ev.target.closest('[data-act="open-dm"]');
    if (dm) { ev.stopPropagation(); closePopouts(); openDm(dm.dataset.uid); }
  });
  return el;
}
function dmProfileExtrasHtml(id) {
  const u = getUser(id);
  const ex = stUserExtras(id);
  const gameTiles = ex.games.slice(0, 4).map((n) => `<span class="dmx-game" title="${esc(n)}">${stGameTile(n, 'small')}</span>`).join('');
  return `<div class="dmx">
    <div class="dmx-sec"><h4>Game Collection</h4><div class="dmx-games">${gameTiles}<span class="dmx-more">+${Math.max(0, 4 - ex.games.length) + 6}</span></div></div>
    <div class="dmx-sec"><h4>Listening to Spotify</h4><div class="dmx-spot"><span class="dmx-album" style="background:linear-gradient(150deg,#2d3748,#1a202c)">🎵</span><div><b>${id === 'you' ? 'The Mirror Man' : 'Beautiful Girl'}</b><small>${id === 'you' ? 'Blade and Bath' : 'Sean Kingston'}</small><div class="dmx-bar"><i style="width:34%"></i></div><button class="btn link sm" type="button" data-act="toast" data-msg="Spotify is not connected in this demo.">Play on Spotify</button></div></div></div>
    <div class="dmx-sec"><div class="dmx-wh"><h4>Wishlist</h4><button class="btn link sm" type="button" data-act="rich-profile" data-uid="${esc(id)}">View All</button></div><div class="dmx-wish">${STUDIO_WISHLIST_SUGGEST.slice(0, 4).map(([n, e, c]) => `<span class="dmx-wish-tile" style="--wc:${esc(c)}" title="${esc(n)}"><span class="emoji">${e}</span></span>`).join('')}</div></div>
    <button class="btn grey full dmx-view" type="button" data-act="rich-profile" data-uid="${esc(id)}">View Full Profile</button>
  </div>`;
}

/* ---------- User Settings extra pages ---------- */
const VSET_GROUPS = {
  account: [['account-info', 'Account Info'], ['account-security', 'Password & Security'], ['account-status', 'Account Status'], ['account-family', 'Family Center']],
  notifications: [['notifications-overview', 'Overview'], ['notifications-sounds', 'Sounds'], ['notifications-badges', 'Badges'], ['notifications-email', 'Email'], ['notifications-advanced', 'Advanced']],
  connected: [['connected-connections', 'Connections'], ['connected-authorized', 'Authorized Apps']]
};
function videoSettingsSubnav(sec) {
  let group = VSET_GROUPS[sec];
  if (!group && sec === 'account-info') group = VSET_GROUPS.account;
  if (!group && sec.startsWith('notifications-')) group = VSET_GROUPS.notifications;
  if (!group && sec.startsWith('connected-')) group = VSET_GROUPS.connected;
  if (!group) return '';
  return `<div class="set-subnav">${group.map(([k, l]) => `<button type="button" class="set-subitem${settingsSec === k || (k === 'account-info' && settingsSec === 'account') || (k === 'notifications-overview' && settingsSec === 'notifications') || (k === 'connected-connections' && settingsSec === 'connected') ? ' on' : ''}" data-sec="${k}">${l}</button>`).join('')}</div>`;
}
function vsetRow(title, sub, ctrl) { return `<div class="set-row"><div class="sr-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${ctrl}</div>`; }
function vsetTog(key, on) { const val = vsetPref(key, on); return `<button type="button" class="toggle${val ? ' on' : ''}" role="switch" aria-checked="${val ? 'true' : 'false'}" data-vset-tog="${key}" aria-label="Toggle"></button>`; }
function vsetPref(key, def) {
  const d = stData();
  d.prefs = d.prefs || {};
  return key in d.prefs ? !!d.prefs[key] : !!def;
}
function videoSettingsBody(sec) {
  const d = stData();
  const p = state.config.profile;
  if (sec === 'account' || sec === 'account-info') {
    const confirmed = !!d.ageConfirmed;
    return `<h2>Account Info</h2>
      <div class="vs-info">
        <div class="vs-line"><span>Username</span><div><b>${esc(p.username)}</b><button class="btn grey sm" type="button" data-sec="profiles">Edit</button></div></div>
        <div class="vs-line"><span>Email</span><div><b>•••••••••@gmail.com <a data-set-act="reveal-email">Reveal</a></b><button class="btn grey sm" type="button" data-set-act="demo">Edit</button></div></div>
        <div class="vs-line"><span>Phone Number</span><div><b>You haven't added a phone number yet.</b><button class="btn grey sm" type="button" data-set-act="demo">Add</button></div></div>
      </div>
      <h2>Password &amp; Security</h2>
      <div class="vs-info">
        <div class="vs-line"><span>Password</span><div><button class="btn grey sm" type="button" data-set-act="demo">Edit</button></div></div>
        <div class="vs-line"><span>Multi-Factor Authentication</span><div><b class="vs-link">Enabled ${I.chevRight}</b></div></div>
        <div class="vs-line"><span>Logged-in Devices</span><div><b class="vs-link">4 devices ${I.chevRight}</b></div></div>
      </div>
      <h2>Account Status</h2>
      <div class="vs-note">${I.help}<span>Age groups determine if you can access content and settings meant for adults. Otherwise, Discord works the same. See your age group below.</span><button class="ico-btn" type="button" data-set-act="demo">${I.x}</button></div>
      <div class="vs-age"><span class="vs-age-ic">👤</span><div><b>Age Group</b><p>${confirmed ? 'Your age group is confirmed. You can access content and settings meant for adults.' : 'Your age group hasn\'t been confirmed yet, so some content and settings meant for adults aren\'t available until you confirm you\'re an adult.'}</p></div><span class="vs-age-state">${confirmed ? 'Adult' : 'Unconfirmed'}</span><button class="btn sm" type="button" data-set-act="confirm-age">${confirmed ? 'Confirmed' : 'Confirm Age'}</button></div>
      <div class="vs-actions"><button class="btn sm" type="button" data-act="edit-profile">Open Edit Profile</button><button class="btn grey sm" type="button" data-sec="profiles">Classic Profile Settings</button></div>`;
  }
  if (sec === 'account-security') {
    return `<h2>Password &amp; Security</h2>${vsetRow('Password', 'Last changed 3 months ago.', '<button class="btn grey sm" type="button" data-set-act="demo">Change Password</button>')}
      ${vsetRow('Multi-Factor Authentication', 'Protect your account with an extra step at login.', '<button class="btn grey sm" type="button" data-set-act="demo">Manage</button>')}
      ${vsetRow('Logged-in Devices', '4 devices are signed in to this demo account.', '<button class="btn grey sm" type="button" data-set-act="demo">View Devices</button>')}
      ${vsetRow('Recovery Codes', 'View or regenerate your backup codes.', '<button class="btn grey sm" type="button" data-set-act="demo">View Codes</button>')}`;
  }
  if (sec === 'account-status') {
    const confirmed = !!d.ageConfirmed;
    return `<h2>Account Status</h2>
      <div class="vs-note">${I.help}<span>Age groups determine if you can access content and settings meant for adults. Otherwise, Discord works the same. See your age group below.</span></div>
      <div class="vs-age"><span class="vs-age-ic">👤</span><div><b>Age Group</b><p>${confirmed ? 'Your age group is confirmed. You can access content and settings meant for adults.' : 'Your age group hasn\'t been confirmed yet, so some content and settings meant for adults aren\'t available until you confirm you\'re an adult.'}</p></div><span class="vs-age-state">${confirmed ? 'Adult' : 'Unconfirmed'}</span><button class="btn sm" type="button" data-set-act="confirm-age">${confirmed ? 'Confirmed' : 'Confirm Age'}</button></div>
      ${vsetRow('Standing', 'Good standing. No active warnings or restrictions.', '<span class="vs-pill ok">Good standing</span>')}`;
  }
  if (sec === 'account-family') {
    return `<h2>Family Center</h2><p class="hint" style="margin-bottom:14px">Family Center helps you support your teen's experience on Discord.</p>
      <div class="vs-card"><span class="vs-card-ic">👨‍👩‍👧</span><div><b>Connected Families</b><p>You have not connected to a family yet. A parent or guardian can set up Family Center from their account.</p></div><button class="btn grey sm" type="button" data-set-act="demo">Learn More</button></div>`;
  }
  if (sec === 'notifications' || sec === 'notifications-overview') {
    return `<h2>Notifications</h2><h3 class="vs-h">Overview</h3>
      ${vsetRow('Enable Desktop Notifications', "If you're looking for per-channel or per-server notifications, right-click the desired server icon and select Notification Settings.", vsetTog('notif-desktop', true))}
      ${vsetRow('Enable Taskbar Flashing', 'Flashes the app in your taskbar when you have new notifications.', vsetTog('notif-taskbar', true))}
      <div class="vs-notify-when">Notify me when...</div>
      ${vsetRow('People I know start streaming in small servers', '', vsetTog('notif-streams', false))}
      ${vsetRow('A friend and I reach a friendship anniversary', '', vsetTog('notif-anniv', false))}
      ${vsetRow('Friends come online', '', vsetTog('notif-online', false))}
      ${vsetRow('A server has an upcoming event', '', vsetTog('notif-event', false))}
      ${vsetRow('Friends update their profile', '', vsetTog('notif-profile', false))}
      <div class="set-row"><div class="sr-t"><b>Someone reacts to my messages</b></div><select class="input vs-select" data-vset-select="reactions"><option>All Messages</option><option>Only @mentions</option><option>Nothing</option></select></div>
      <h3 class="vs-h">Sounds</h3>
      ${vsetRow('Enable 🎅 Winter Sound Pack', 'Play festive sounds for notifications during December.', vsetTog('notif-sounds', true))}
      ${vsetRow('New Message', '<a class="vs-link" data-set-act="test-sound">Preview Sound</a>', vsetTog('notif-msg-sound', true))}`;
  }
  if (sec === 'notifications-sounds') {
    return `<h2>Notifications</h2><h3 class="vs-h">Sounds</h3>
      ${vsetRow('Enable 🎅 Winter Sound Pack', 'Play festive sounds for notifications during December.', vsetTog('notif-sounds', true))}
      ${vsetRow('Message', '<a class="vs-link" data-set-act="test-sound">Preview Sound</a>', vsetTog('notif-msg-sound', true))}
      ${vsetRow('Deafen', '<a class="vs-link" data-set-act="test-sound">Preview Sound</a>', vsetTog('notif-deaf-sound', true))}
      ${vsetRow('Mute', '<a class="vs-link" data-set-act="test-sound">Preview Sound</a>', vsetTog('notif-mute-sound', true))}
      ${vsetRow('User Join', '<a class="vs-link" data-set-act="test-sound">Preview Sound</a>', vsetTog('notif-join-sound', true))}`;
  }
  if (sec === 'notifications-badges') {
    return `<h2>Notifications</h2><h3 class="vs-h">Badges</h3>
      ${vsetRow('Enable Unread Message Badge', 'Show a red badge on the app icon for unread messages.', vsetTog('notif-badge', true))}
      ${vsetRow('Enable Mention Badge', 'Show a red badge only for mentions.', vsetTog('notif-mention-badge', false))}`;
  }
  if (sec === 'notifications-email') {
    return `<h2>Notifications</h2><h3 class="vs-h">Email</h3>
      ${vsetRow('Announcements and updates', 'Receive occasional email updates about new features.', vsetTog('notif-email-news', false))}
      ${vsetRow('Friend requests', 'Get an email when someone sends you a friend request.', vsetTog('notif-email-fr', false))}`;
  }
  if (sec === 'notifications-advanced') {
    return `<h2>Notifications</h2><h3 class="vs-h">Advanced</h3>
      ${vsetRow('Notification Overrides', 'Mute or customize notifications per server or channel from the channel menus.', '<button class="btn grey sm" type="button" data-set-act="demo">Manage</button>')}
      ${vsetRow('Delivery', 'Send notifications through your browser while this tab is in the background.', vsetTog('notif-delivery', true))}`;
  }
  if (sec === 'serverboost') {
    const list = state.servers.slice(0, 4);
    return `<h2>Server Boost</h2>
      <div class="vs-boost-hero"><div><h3>💎 Server Boosts</h3><p>Boosting a server unlocks perks for everyone in that server. You can manage your Boosts here (add, subtract, cancel — just beware the 7 day cooldown).</p></div>
        <div class="vs-boost-video"><span>How do Boosts work?</span><div class="vs-video-art">💎🎉</div></div></div>
      <div class="vs-nitro-banner"><span class="vs-nb-ic">💎</span><div><b>Get 2 Boosts with Nitro!</b><small>Nitro users get 2 Boosts included with their membership.</small></div><button class="btn sm vs-get-nitro" type="button" data-set-act="open-nitro-hub">Get Nitro</button></div>
      <h3 class="vs-h2">These servers could use a Boost</h3>
      ${list.map((s) => `<div class="vs-srv-row"><span class="vs-srv-ic" style="background:${esc(s.color || '#5865f2')}">${esc(String(s.icon || s.name[0]).slice(0, 2))}</span><div><b>${esc(s.name)}</b><small>💎 ${s.boosts || 0} Boosts • Level ${(s.boosts || 0) >= 14 ? 3 : (s.boosts || 0) >= 7 ? 2 : (s.boosts || 0) >= 2 ? 1 : 0}</small></div><span class="grow"></span><button class="btn grey sm" type="button" data-set-act="boost-server" data-sid="${esc(s.id)}">Boost this server</button></div>`).join('')}
      <table class="vs-perks"><thead><tr><th>Perks</th><th>Level 1<small>2 Boosts</small></th><th>Level 2<small>7 Boosts</small></th><th>Level 3<small>14 Boosts</small></th></tr></thead><tbody>
        <tr><td>Emoji Slots</td><td>100</td><td>150</td><td>250</td></tr><tr><td>Sticker Slots</td><td>15</td><td>30</td><td>60</td></tr><tr><td>Soundboard Slots</td><td>24</td><td>36</td><td>48</td></tr><tr><td>Upload Size</td><td>50 MB</td><td>100 MB</td><td>500 MB</td></tr><tr><td>Stream Quality</td><td>720p</td><td>1080p</td><td>4K</td></tr>
      </tbody></table>`;
  }
  if (sec === 'subscriptions') {
    return `<h2>Subscriptions</h2><div class="vs-empty"><div class="vs-empty-ic">🧾</div><b>No active subscriptions</b><p>You do not have any Nitro or Server Boost subscriptions in this demo.</p><button class="btn sm" type="button" data-set-act="open-nitro-hub">Explore Nitro</button></div>`;
  }
  if (sec === 'gifts') {
    const sent = d.giftingSent || 0;
    const tiers = [['Patron', '1x', '💜'], ['Champion', '2x', '💗'], ['Luminary', '5x', '🌟'], ['Icon', '10x', '🏅'], ['Hero', '20x', '🦸'], ['Legend', '50x', '👑']];
    return `<h2>Gift Inventory</h2>
      <div class="vs-redeem"><input class="input" id="giftCode" placeholder="Redeem Code" aria-label="Gift code" autocomplete="off"><button class="btn sm" type="button" data-set-act="redeem-code">Redeem</button></div>
      <div class="vs-gift-badge"><div class="vs-gb-head"><span class="vs-gb-ic">🎁</span><div><b>The Gifting Badge</b><p>Gifting is a way to show your friends how much you care! Gift Nitro to a friend to level up your badge.</p></div></div>
        <div class="vs-gb-tiers">${tiers.map(([n, x, e]) => `<div class="vs-gb-tier"><span class="emoji">${e}</span><b>${n}</b><small>${x} Gifted</small></div>`).join('')}</div>
        <div class="vs-gb-foot"><span>You have sent <b>${sent}</b> gift${sent === 1 ? '' : 's'}.</span><button class="btn sm vs-gift-send" type="button" data-set-act="send-gift">Send a Gift</button></div></div>
      <h3 class="vs-h2">Gifts I Purchased</h3>
      <p class="hint">${sent ? `You sent ${sent} gift${sent === 1 ? '' : 's'} (demo preview). No payment was made.` : 'There are no gifts.'}</p>`;
  }
  if (sec === 'billing') {
    return `<h2>Billing</h2><div class="vs-empty"><div class="vs-empty-ic">💳</div><b>No payment methods</b><p>ChudCord is a fan-made demo. No billing details are stored and nothing can be purchased.</p><button class="btn sm" type="button" data-set-act="open-shop-hub">Open Shop</button></div>`;
  }
  if (sec === 'nitro') {
    return `<h2>Nitro</h2><div class="vs-nitro-banner big"><span class="vs-nb-ic">🚀</span><div><b>Nitro</b><small>Animated avatars, profile themes, 2 Server Boosts and more. Free to preview in this demo.</small></div><button class="btn sm vs-get-nitro" type="button" data-set-act="open-nitro-hub">Open Nitro Home</button></div>`;
  }
  if (sec === 'registered') {
    const games = STUDIO_GAMES.slice(0, 8);
    return `<h2>Registered Games</h2><h3 class="vs-h">Current Game</h3>
      <div class="vs-current-game"><span class="vs-cg-ic">🎮</span><div><b>No game detected</b><p>If you want to be able to see information about your games on your profile, you'll need to add them here.</p></div><button class="btn grey sm" type="button" data-set-act="add-game">Add It!</button></div>
      <div class="vs-added-head"><h3 class="vs-h2">Added Games</h3><span class="hint">${d.games.length} games</span></div>
      ${games.map((g) => { const on = d.games.includes(g.n); return `<div class="vs-game-row">${stGameTile(g.n)}<div><b>${esc(g.n)}</b><small>${on ? 'Displayed on your profile' : 'Added on this device'}</small></div><span class="grow"></span><button type="button" class="toggle${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-set-act="toggle-game" data-game="${esc(g.n)}" aria-label="Toggle ${esc(g.n)}"></button></div>`; }).join('')}`;
  }
  if (sec === 'activity') {
    return `<h2>Activity Privacy</h2>${vsetRow('Share your activity with others', 'Show what you are playing or listening to on your profile and in the member list.', vsetTog('act-share', true))}
      ${vsetRow('Display current activity as a status message', 'Let friends see what you are doing in real time.', vsetTog('act-status', true))}
      ${vsetRow('Share activity from games I have added', 'Only games in Registered Games appear in your activity.', vsetTog('act-games', true))}
      ${vsetRow('Share activity from Spotify', 'Show the song you are listening to.', vsetTog('act-spotify', true))}`;
  }
  if (sec === 'overlay') {
    return `<h2>Game Overlay</h2>${vsetRow('Enable in-game overlay', 'Access chats, voice and stream controls from inside games. Demo only.', vsetTog('overlay-on', false))}
      ${vsetRow('Overlay notifications', 'Show notification toasts over games.', vsetTog('overlay-toasts', true))}
      <div class="field"><label>Overlay Lock Keybind</label><select class="input"><option>Shift + &#96;</option><option>Ctrl + Shift + I</option><option>Alt + Z</option></select></div>`;
  }
  if (sec === 'connected' || sec === 'connected-connections') {
    const conns = d.connections;
    const extra = Array.isArray(d.extraConns) ? d.extraConns : [];
    return `<h2>Connected Apps</h2><p class="hint" style="margin-bottom:12px">Connect your accounts to show them on your profile and sign in faster.</p>
      ${conns.concat(extra).map((c, i) => `<div class="vs-conn-card"><div class="vs-conn-head"><span class="vs-conn-ic">${c.service === 'Twitch' ? '🎮' : c.service === 'X' ? '𝕏' : c.service === 'Spotify' ? '🎵' : c.service === 'Steam' ? '🕹️' : '🔗'}</span><div><b>${esc(c.handle)}</b><small>${esc(c.service)}</small></div><span class="grow"></span><button class="ico-btn" type="button" data-set-act="remove-connection" data-conn="${i}" aria-label="Remove connection">${I.x}</button></div>
        <div class="vs-conn-meta"><span>${esc(c.meta || 'Connected')}</span><button class="btn grey sm" type="button" data-set-act="demo">Refresh</button></div>
        <div class="set-row"><div class="sr-t"><b>Display on profile</b></div>${vsetTog('conn-display-' + i, true)}</div>
        <div class="set-row"><div class="sr-t"><b>Display details on profile</b></div>${vsetTog('conn-details-' + i, i !== 1)}</div></div>`).join('')}
      <div class="vs-actions"><button class="btn sm" type="button" data-sec="connected-authorized">Authorized Apps</button></div>`;
  }
  if (sec === 'connected-authorized') {
    return `<h2>Authorized Apps</h2><p class="hint" style="margin-bottom:12px">These include third-party services you've given permission to access your Discord account. You can review what each app can do and revoke access anytime.</p>
      <label class="set-search vs-app-search">${I.search}<input placeholder="Search installed apps" aria-label="Search installed apps" id="vsAuthSearch"></label>
      <div class="vs-auth-app"><div class="vs-auth-head"><span class="vs-auth-ic">☀️</span><div><b>Solar</b><small>Authorized on 11/7/2026</small></div><span class="grow"></span><button class="btn grey sm" type="button" data-set-act="demo">${I.more}</button></div>
        <div class="vs-auth-row"><span>About and Policies</span>${I.chevRight}</div><div class="vs-auth-row"><span>Permissions<small>2 Permissions enabled</small></span>${I.chevRight}</div></div>`;
  }
  if (sec === 'experiments') {
    const rows = ['2026-12-account-popout-cleanup', '2026-12-account-popout-hide-badges-menu-item', '2026-12-amp-up-your-profile-negative-test', '2026-12-beer-claw', '2026-12-call-live-reporting-v1', '2026-12-clear-fetching-offer-cache', '2026-12-community-account-link-onboarding', '2026-12-contextual-mention-badge-colors', '2026-12-custom-typing-indicator-desktop', '2026-12-dcf-skip-rearbitration-on-unchanged-pool-removal'];
    return `<h2>Experiments</h2>
      <div class="vs-warn"><h3>Hold on!!</h3><p>Experiments are unreleased Discord features. They might not work, or even break your client or get your account disabled.</p><p>Only use experiments if you know what you're doing. ChudCord does not enable any experiments from this page; the list is shown for reference only.</p><b>You cannot use server-side features like checking the "Send to Client" box.</b></div>
      <div class="vs-inst-id"><span>Installation ID: 1562614935098359848</span><a class="vs-link" data-set-act="copy" data-copy="1562614935098359848">Copy</a></div>
      <label class="set-search vs-app-search">${I.search}<input placeholder="Search experiments" aria-label="Search experiments" id="vsExpSearch"></label>
      <div class="vs-exp-list">${rows.map((r) => `<div class="vs-exp-row"><div><b>${esc(r)}</b><small>${esc(r)}</small></div><span>User</span></div>`).join('')}</div>`;
  }
  if (sec === 'builds') {
    return `<h2>Build Overrides</h2><p class="hint" style="margin-bottom:14px">These are advanced settings that let you override the build that is loaded for your client.</p>
      <h3 class="vs-h2">Current Build</h3>
      <div class="vs-build-card"><span class="vs-build-ic">🖥️</span><div><b>Discord</b><small>stable 694462 (b49602c) • 1.0.9272 x64 (100892)</small></div><button class="btn grey sm" type="button" data-set-act="copy" data-copy="stable 694462 (b49602c) • 1.0.9272 x64 (100892)">Copy</button></div>
      <h3 class="vs-h2">Manual Override</h3>
      <div class="field"><label for="vsBuildSel">Select a build</label><select class="input" id="vsBuildSel"><option>Choose a build…</option><option>Stable (default)</option><option>PTB</option><option>Canary</option></select></div>
      ${vsetRow('Enabled', 'Use the selected build instead of the stable build when you restart.', vsetTog('build-manual', false))}
      <h3 class="vs-h2">Recent Builds</h3><p class="hint">You have no recent builds overrides in this demo.</p>
      <h3 class="vs-h2">Share an Override</h3><p class="hint">Share this link with others to let them use your build override.</p>
      <div class="vs-copy-row"><input class="input" readonly value="https://chudcord.example/override/stable" aria-label="Override link"><button class="btn grey sm" type="button" data-set-act="copy" data-copy="https://chudcord.example/override/stable">Copy</button></div>`;
  }
  if (sec === 'devopts') {
    return `<h2>Developer Options</h2>${vsetRow('Developer Mode', 'Adds "Copy ID" options to menus.', vsetTog('dev-mode', !!(state.config.advanced && state.config.advanced.devMode)))}
      ${vsetRow('Show DevTools on startup', 'Demo only.', vsetTog('dev-devtools', false))}
      ${vsetRow('Log API requests', 'Demo only. Nothing is sent anywhere.', vsetTog('dev-logs', false))}`;
  }
  if (sec === 'system') {
    return `<h2>System</h2>${vsetRow('Hardware Acceleration', 'Use your GPU to render the app. Demo only.', vsetTog('sys-hwa', true))}
      ${vsetRow('Enable Game Activity', 'Detect games you are playing.', vsetTog('sys-activity', true))}
      ${vsetRow('Open Discord on startup', 'Demo only.', vsetTog('sys-startup', false))}
      <div class="field"><label>System Language</label><select class="input"><option>English (US)</option><option>English (UK)</option><option>Deutsch</option><option>日本語</option></select></div>`;
  }
  if (sec === 'messaging') {
    return `<h2>Messaging Permissions</h2>${vsetRow('Allow direct messages from server members', 'When off, you will not receive DMs from server members you have not added as a friend.', vsetTog('msg-dms', true))}
      ${vsetRow('Allow messages from friends', '', vsetTog('msg-friends', true))}
      ${vsetRow('Filter explicit images', 'Demo only.', vsetTog('msg-filter', true))}`;
  }
  return null;
}
function videoSettingsAction(act, el) {
  const d = stData();
  switch (act) {
    case 'confirm-age': d.ageConfirmed = true; stSave(); if (settingsEl) drawSettings(); toast('Age group confirmed. You are in the Adult age group.', '✅'); return true;
    case 'boost-server': { const s = serverById(el.dataset.sid); if (s) { closeSettings(); if (typeof openServerBoosts === 'function') openServerBoosts(s.id); } return true; }
    case 'open-nitro-hub': closeSettings(); openHub('nitro'); return true;
    case 'open-shop-hub': closeSettings(); openShop(); return true;
    case 'redeem-code': { const inp = settingsEl && settingsEl.querySelector('#giftCode'); const v = inp ? inp.value.trim() : ''; toast(v ? 'That gift code is not valid in this demo.' : 'Enter a gift code first.', '🎁'); return true; }
    case 'send-gift': openGiftNitroModal(); return true;
    case 'add-game': return true;
    case 'toggle-game': { const g = el.dataset.game; if (d.games.includes(g)) d.games = d.games.filter((x) => x !== g); else d.games.push(g); stSave(); if (settingsEl) drawSettings(); return true; }
    case 'remove-connection': {
      const i = Number(el.dataset.conn);
      if (i < d.connections.length) d.connections.splice(i, 1);
      else if (Array.isArray(d.extraConns)) d.extraConns.splice(i - d.connections.length, 1);
      stSave(); if (settingsEl) drawSettings(); return true;
    }
    case 'copy': { const v = el.dataset.copy || ''; if (typeof copyText === 'function') copyText(v, 'Copied!'); return true; }
    case 'vtog': {
      const k = el.dataset.key;
      d.prefs = d.prefs || {};
      d.prefs[k] = !vsetPref(k, false);
      stSave();
      el.classList.toggle('on', d.prefs[k]);
      el.setAttribute('aria-checked', String(d.prefs[k]));
      if (k === 'build-manual') toast(d.prefs[k] ? 'Manual build override enabled (demo).' : 'Manual build override disabled.', '🛠️');
      return true;
    }
    case 'warn-exp': return true;
    default: return false;
  }
}
/* App launcher / gift helpers also wired from Settings pages */
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t && t.id === 'vsAuthSearch') {
    const q = String(t.value || '').trim().toLowerCase();
    document.querySelectorAll('.vs-auth-app').forEach((el) => { el.hidden = !!q && !el.textContent.toLowerCase().includes(q); });
  }
  if (t && t.id === 'vsExpSearch') {
    const q = String(t.value || '').trim().toLowerCase();
    document.querySelectorAll('.vs-exp-row').forEach((el) => { el.hidden = !!q && !el.textContent.toLowerCase().includes(q); });
  }
});
document.addEventListener('click', (ev) => {
  const addGame = ev.target.closest && ev.target.closest('[data-set-act="add-game"]');
  if (addGame) {
    const layer = openModal({
      title: 'Add Game', sub: 'Pick a game to add to your Registered Games list.',
      body: `<div class="field"><label for="vsGamePick">Game</label><select class="input" id="vsGamePick">${STUDIO_GAMES.slice(0, 8).map((g) => `<option value="${esc(g.n)}">${g.e} ${esc(g.n)}</option>`).join('')}</select></div>`,
      foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="vsGameAdd">Add Game</button>`,
      onMount(l) {
        l.querySelector('#vsGameAdd').addEventListener('click', () => {
          const n = l.querySelector('#vsGamePick').value, d = stData();
          if (!d.games.includes(n)) d.games.push(n);
          stSave(); closeModal(l); if (settingsEl) drawSettings(); toast(n + ' added to Registered Games.', '🎮');
        });
      }
    });
    layer.classList.add('st-modal-layer');
  }
  const vt = ev.target.closest && ev.target.closest('[data-vset-tog]');
  if (vt && settingsEl) {
    const k = vt.dataset.vsetTog, d = stData();
    const cur = vt.getAttribute('aria-checked') === 'true';
    d.prefs = d.prefs || {};
    d.prefs[k] = !cur;
    stSave();
    vt.classList.toggle('on', d.prefs[k]);
    vt.setAttribute('aria-checked', String(d.prefs[k]));
  }
});
