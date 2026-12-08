// Shared pieces of the COURTAL-39 desktop mock-ups. Static design files, not part of the website build.
// Sample games come from kit/data/seed.json (SAMPLE_OPEN_GAMES, VENUES); the copy is the prototype's.
// Dates are computed from today in Europe/Bucharest, as AGENTS.md asks.

const IMG = "../../../kit/assets/images/";

const DAY_MS = 86400000;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today's calendar date in Bucharest, as a UTC midnight Date so day arithmetic is plain. */
function bucharestToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(`${parts}T00:00:00Z`);
}

const TODAY = bucharestToday();

/** Day `k` days from today: weekday, number and labels. */
function day(k) {
  const d = new Date(TODAY.getTime() + k * DAY_MS);
  const w = d.getUTCDay();
  const n = d.getUTCDate();
  const mon = MONTH_SHORT[d.getUTCMonth()];
  return {
    k,
    n,
    letter: WEEKDAY_SHORT[w][0],
    dow: WEEKDAY_SHORT[w].toUpperCase(),
    short: `${WEEKDAY_SHORT[w]} ${n} ${mon}`,
    long: `${WEEKDAY_LONG[w]} ${n} ${mon}`,
    tag:
      k === 0
        ? "Today"
        : k === 1
          ? `Tomorrow, ${WEEKDAY_SHORT[w]} ${n} ${mon}`
          : `${WEEKDAY_SHORT[w]} ${n} ${mon}`,
  };
}

/** SAMPLE_OPEN_GAMES from the seed, with the counts the cards show. */
const GAMES = [
  {
    id: "g1",
    img: "tennis.jpg",
    title: "Tennis doubles",
    venue: "Terenuri tenis Clujana",
    day: 1,
    time: "19:00",
    level: "Intermediate",
    taken: 3,
    total: 4,
  },
  {
    id: "g2",
    img: "football.jpg",
    title: "Football 6v6",
    venue: "Făget Sport Arena",
    day: 2,
    time: "20:30",
    level: "Intermediate",
    taken: 9,
    total: 12,
  },
  {
    id: "g3",
    img: "padel.jpg",
    title: "Padel doubles",
    venue: "Casa de Padel",
    day: 3,
    time: "18:00",
    level: "Beginner",
    taken: 2,
    total: 4,
  },
  {
    id: "g4",
    img: "tennis.jpg",
    title: "Tennis singles",
    venue: "Tenis Club „Ciprian Porumb”",
    day: 4,
    time: "10:00",
    level: "Advanced",
    taken: 1,
    total: 2,
  },
  {
    id: "g5",
    img: "football.jpg",
    title: "Football 5v5",
    venue: "CMC, teren sintetic",
    day: 5,
    time: "11:00",
    level: "Beginner",
    taken: 6,
    total: 10,
  },
];

const ICON = {
  logo: `<svg width="26" height="26" viewBox="0 0 100 100" aria-hidden="true"><path d="M76 16H42C27 16 17 26 17 41v18c0 15 10 25 25 25h34" fill="none" stroke="#11D513" stroke-width="14" stroke-linecap="round"/><circle cx="58" cy="50" r="18" fill="#FFFFFF"/><circle cx="58" cy="50" r="11" fill="#11D513"/></svg>`,
  logoSmall: `<svg width="19" height="19" viewBox="0 0 100 100" aria-hidden="true"><path d="M76 16H42C27 16 17 26 17 41v18c0 15 10 25 25 25h34" fill="none" stroke="#11D513" stroke-width="14" stroke-linecap="round"/><circle cx="58" cy="50" r="18" fill="#FFFFFF"/><circle cx="58" cy="50" r="11" fill="#11D513"/></svg>`,
  home: `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  courts: `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 5v14M3.5 12h17" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>`,
  games: `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M2.8 20c.8-3.4 3.2-5.3 6.2-5.3s5.4 1.9 6.2 5.3M16.5 5.5a3 3 0 0 1 0 6M18 14.8c1.8.5 3 1.9 3.4 4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  profile: `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4 21c1-4.3 4.1-6.8 8-6.8s7 2.5 8 6.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  chat: `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 19.5l1.2-3.6C4.3 14.6 3.5 12.9 3.5 11c0-3.9 3.8-7 8.5-7z" fill="none" stroke="#0F2E2A" stroke-width="2" stroke-linejoin="round"/></svg>`,
  alert: `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7.5v5.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1.4" fill="currentColor"/></svg>`,
  close: `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="#0F2E2A" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  chevronDown: `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="#0F2E2A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  chevronRight: `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="#8A9A97" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" fill="none" stroke="#0F2E2A" stroke-width="2"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="#0F2E2A" stroke-width="2"/></svg>`,
};

function rail(active) {
  const item = (id, label) =>
    `<button class="rail-item" ${active === id ? 'aria-current="page"' : ""}>${ICON[id]}<span>${label}</span></button>`;
  return `<nav class="rail glass" aria-label="Main">
    <div class="rail-logo" aria-label="Courtal">${ICON.logo}</div>
    ${item("home", "Home")}${item("courts", "Courts")}${item("games", "Games")}${item("profile", "Profile")}
  </nav>`;
}

function bugPill() {
  return `<button class="bug-pill glass">${ICON.alert}Something not working?</button>`;
}

/** Desktop only: the close button in the top right corner of a panel or dialog. */
function closeButton(style = "") {
  return `<button class="panel-close glass" aria-label="Close" style="${style}">${ICON.close}</button>`;
}

function dots(taken, total) {
  return Array.from({ length: total }, (_, i) => `<span class="dot${i < taken ? " on" : ""}"></span>`).join(
    "",
  );
}

function gameCard(g, { selected = false } = {}) {
  const d = day(g.day);
  return `<div class="card game-card${selected ? " selected" : ""}">
    <div class="top">
      <img class="thumb" src="${IMG}${g.img}" alt="">
      <span style="flex:1;min-width:0"><span class="title">${g.title}</span><span class="venue">${g.venue}</span></span>
      <span class="date-tile" aria-label="${d.long}, ${g.time}">
        <span class="tile"><span class="dow">${d.dow}</span><span class="num">${d.n}</span></span>
        <span class="time">${g.time}</span>
      </span>
    </div>
    <div class="bottom">
      <div>
        <div style="display:flex;align-items:center;gap:10px"><div class="dots">${dots(g.taken, g.total)}</div><span class="muted">${g.taken} of ${g.total}</span></div>
        <div style="font-size:13px;font-weight:600;margin-top:6px">${g.level}</div>
      </div>
      <button class="btn-small btn-fresh">Join</button>
    </div>
  </div>`;
}

function homeColumn() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Bucharest", hour: "numeric" }).format(new Date()),
  );
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `<main class="column" style="padding-top:58px">
    <div class="map"><img src="${IMG}cluj-light.svg" alt=""></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
      <div class="glass" style="display:flex;align-items:center;gap:8px;height:40px;padding:0 14px 0 6px;border-radius:12px">
        <span style="width:28px;height:28px;border-radius:8px;background:#0F2E2A;display:flex;align-items:center;justify-content:center">${ICON.logoSmall}</span>
        <span style="font-size:14px;font-weight:600">Cluj-Napoca</span>
      </div>
      <button class="glass" aria-label="Chats, 1 unread" style="position:relative;width:44px;height:44px;border-radius:50%;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer">${ICON.chat}
        <span style="position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#11D513;color:#0F2E2A;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #FAFAF7">1</span>
      </button>
    </div>
    <div style="height:168px"></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
      <span style="font-size:15px;font-weight:500;color:#5B6E6A">${greeting}, Iarina</span>
      <button class="glass" aria-haspopup="menu" style="display:flex;align-items:center;gap:6px;height:36px;padding:0 10px 0 12px;border-radius:12px;font-size:14px;font-weight:600;cursor:pointer">All sports${ICON.chevronDown}</button>
    </div>
    <h1 class="hero">Find your game.</h1>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <button class="btn btn-primary">Find a match</button>
      <button class="btn btn-dark">Organise a game</button>
    </div>
    <h2 class="section-title" style="margin:30px 0 10px">Your requests</h2>
    <div class="card" style="display:flex;align-items:center;gap:12px;padding:12px">
      <span style="flex:none;width:46px;height:46px;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;background:#11D513">2</span>
      <span style="flex:1;min-width:0">
        <span style="display:block;font-size:16px;font-weight:600">Football, intermediate</span>
        <span style="display:block;font-size:13px;font-weight:500;color:#5B6E6A;margin-top:2px">Sat and Sun at any time</span>
        <span style="display:block;font-size:12px;font-weight:600;color:#0E8A10;margin-top:3px">2 matches, request open</span>
      </span>
      <button class="btn-small btn-quiet">Cancel</button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin:28px 0 10px">
      <h2 class="section-title">Open games near you</h2>
      <button style="border:0;background:none;font-size:15px;font-weight:500;cursor:pointer;padding:10px 0;text-decoration:underline;text-underline-offset:3px">See all</button>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-bottom:40px">
      ${GAMES.slice(0, 4)
        .map((g) => gameCard(g))
        .join("")}
    </div>
  </main>`;
}

/** Renders a page: `build()` returns the HTML for the body. */
function render(build) {
  document.body.insertAdjacentHTML("afterbegin", build());
}

// The pages call these from their own scripts.
Object.assign(window, { rail, bugPill, closeButton, homeColumn, render });
