const BASE = import.meta.env.VITE_API_URL || '';
export const ENDPOINTS = {
  login: '/api/Auth/login',
  register: '/api/Auth/register',
  users: '/api/Users',
  user: (id) => `/api/Users/${id}`,
  wallet: (id) => `/api/Users/${id}/wallet`,
  trips: '/api/Trips',
  routes: '/api/Routes',
  routeStops: (id) => `/api/Routes/${id}/stops`,
  stops: '/api/Stops',
  fares: '/api/FareRates',
  passTypes: '/api/PassTypes',
  passTypesPublic: '/api/PassTypes/active',
  faresPublic: '/api/FareRates/public',
  tripsPublic: '/api/Trips/public',
  buyPass: '/api/Passes/buy',
  buyTicket: '/api/Tickets/buy',
  reserve: '/api/Reservations/reserve',
  seats: (tripId) => `/api/Reservations/seats/${tripId}`,
  notifs: (uid) => `/api/Notifications/user/${uid}`,
  readNotif: (id) => `/api/Notifications/${id}/read`,
};

export class ApiError extends Error {
  constructor(message, { status, path, method, detail } = {}) {
    super(message);
    Object.assign(this, { status, path, method, detail });
  }
}

const serverText = (data) => {
  if (!data) return '';
  if (typeof data === 'string') return data.length < 300 && !data.trim().startsWith('<') ? data.trim() : '';
  const errs = data.errors && Object.entries(data.errors).map(([k, v]) => `${k}: ${[].concat(v).join(' ')}`).join('; ');
  return data.message || data.error || errs || data.title || '';
};

const HU = (status, path, text, hadToken) => {
  const login = /auth\/login/i.test(path);
  switch (status) {
    case 400: return text || 'A szerver elutasította a kérést (hibás adat).';
    case 401: return login ? 'A bejelentkezés sikertelen: az e-mail cím vagy a jelszó nem megfelelő.' : hadToken ? 'A bejelentkezés érvényét vesztette, jelentkezz be újra.' : 'Ehhez a művelethez bejelentkezés szükséges.';
    case 403: return 'A szerver megtagadta a hozzáférést ehhez a művelethez ezzel a fiókkal.';
    case 404: return text ? `A szerver nem találta: ${text}` : 'A szerver nem adott vissza adatot erre a kérésre (a bejegyzés nem létezik, vagy a végpont nem érhető el).';
    case 409: return text || 'A szerver ütközést jelzett.';
    case 429: return 'A szerver túl sok kérést kapott, próbáld újra később.';
    default: return status >= 500 ? `A szerver belső hibát jelzett${text ? `: ${text}` : '.'}` : text || `A szerver ismeretlen hibát jelzett (${status}).`;
  }
};

export async function api(path, { method = 'GET', body } = {}) {
  const tk = localStorage.getItem('transix_token');
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: `Bearer ${tk}` }) },
    });
  } catch {
    throw new ApiError('A kérés nem jutott el a szerverig, vagy nem érkezett rá válasz (hálózati hiba).', { path, method, detail: 'hálózati hiba' });
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (res.status === 401 && tk && !/auth\/login/i.test(path)) window.dispatchEvent(new Event('transix-logout'));
  if (!res.ok) throw new ApiError(`${HU(res.status, path, serverText(data), !!tk)} [${res.status} · ${method} ${path}]`, { status: res.status, path, method, detail: serverText(data) });
  return data?.data ?? data;
}

export function parseJwt(t) {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
  } catch {
    return {};
  }
}

export const jwtId = (c) => {
  if (!c || typeof c !== 'object') return null;
  const direct = c.nameid ?? c.userId ?? c.UserId ?? c.id ?? c.Id ?? c['http://schemas.xmlsoap.org/ws/2005/08/identity/claims/nameidentifier'];
  if (direct != null && !isNaN(+direct)) return +direct;
  if (c.sub != null && !isNaN(+c.sub)) return +c.sub;
  const key = Object.keys(c).find((k) => /(nameidentifier|userid|^id$)/i.test(k) && !isNaN(+c[k]));
  return key ? +c[key] : null;
};

const walk = (o, fn, d = 0) => {
  if (!o || typeof o !== 'object' || d > 6) return;
  fn(o);
  (Array.isArray(o) ? o : Object.values(o)).forEach((v) => walk(v, fn, d + 1));
};

export const deepFind = (o, keys) => {
  let r;
  walk(o, (x) => {
    if (r === undefined && !Array.isArray(x)) {
      for (const k of keys) if (x[k] != null) { r = x[k]; break; }
    }
  });
  return r;
};

export const tripStops = (t) => {
  let best = [];
  walk(t, (x) => {
    if (Array.isArray(x) && x[0] && typeof x[0] === 'object' && 'stopOrder' in x[0] && x.length > best.length) best = x;
  });
  return [...best].sort((a, b) => a.stopOrder - b.stopOrder).map((r) => ({ ...(r.stop || {}), ...r, stopId: r.stopId ?? r.stop?.id }));
};

const STATUS = ['Tervezett', 'Úton', 'Befejezett', 'Törölt', 'Késik'];
const STATUS_KEY = { scheduled: 0, intransit: 1, completed: 2, cancelled: 3, delayed: 4 };
export const tripStatus = (s) => (typeof s === 'number' ? STATUS[s] : STATUS[STATUS_KEY[String(s ?? '').toLowerCase()]] ?? (s ? s : 'Tervezett'));

const DISC = { fullprice: 0, student: 1, pensioner: 2, disabled: 3 };
export const discountCode = (v) => (typeof v === 'number' ? v : DISC[String(v ?? '').toLowerCase()] ?? (+v || 0));

export function normTrip(t, fares) {
  const stops = tripStops(t), first = stops[0], last = stops.at(-1);
  let from = first?.city || first?.name, to = last?.city || last?.name;
  if (!from) {
    const nm = deepFind(t, ['routeName', 'name']);
    if (typeof nm === 'string') {
      const p = nm.split(/\s*(?:-|–|→|>)\s*/);
      from = p[0];
      to = p.at(-1);
    }
  }
  const km = last?.distanceFromStartKm ?? deepFind(t, ['distanceKm']);
  const fare = fares?.find((f) => km >= f.minKm && km <= f.maxKm);
  const dep = new Date(t.scheduledDeparture), arr = new Date(t.scheduledArrival);
  const hm = (d) => (isNaN(d) ? '' : d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }));
  return {
    id: t.id,
    line: deepFind(t, ['routeNumber']) ?? 'M',
    from,
    to,
    stops,
    fromStop: first?.name,
    toStop: last?.name,
    dep: hm(dep),
    arr: hm(arr),
    date: t.scheduledDeparture,
    day: isNaN(dep) ? '' : dep.toLocaleDateString('sv-SE'),
    km,
    price: fare?.basePrice ?? t.price ?? 0,
    delay: deepFind(t, ['delayMinutes']) ?? 0,
    status: tripStatus(t.status),
    plate: deepFind(t, ['licensePlate']) ?? '',
  };
}

export const seatId = (s) => s.seatId ?? s.id;
export const seatTaken = (s) => s.isOccupied ?? s.isReserved ?? s.reserved ?? s.isTaken ?? (s.isAvailable != null ? !s.isAvailable : false);
export const seatLabel = (s) => s.seatNumber ?? s.number ?? s.label ?? s.id;

const key = (uid) => `transix_wallet_${uid}`;
export const wallet = (uid) => JSON.parse(localStorage.getItem(key(uid)) || '{"tickets":[],"passes":[]}');
export const addToWallet = (uid, kind, item) => {
  const w = wallet(uid);
  w[kind].unshift(item);
  localStorage.setItem(key(uid), JSON.stringify(w));
};

const tryApi = (p) => api(p).catch(() => null);
const deepArrays = (o, field) => {
  const out = [];
  (function w(x, d = 0) {
    if (!x || typeof x !== 'object' || d > 5) return;
    if (Array.isArray(x)) {
      if (x[0] && typeof x[0] === 'object' && field in x[0]) out.push(...x);
      else x.forEach((v) => w(v, d + 1));
    } else Object.values(x).forEach((v) => w(v, d + 1));
  })(o);
  return out;
};

const TK = { 0: 'active', 1: 'used', 2: 'expired', 3: 'cancelled', purchased: 'active', validated: 'used', expired: 'expired', cancelled: 'cancelled', '': 'active' };
const PS = { 0: 'active', 1: 'expired', 2: 'revoked', active: 'active', expired: 'expired', revoked: 'revoked', '': 'active' };
const MON = (s) => {
  const m = s.match(/(\d{4})\.(\d{2})\.(\d{2})\.\s*(\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00` : null;
};

export async function loadWallet(user, trips = []) {
  const uid = user.id, byId = Object.fromEntries(trips.map((t) => [t.id, t]));
  const [wl, tk, ps, nt] = await Promise.all([
    tryApi(ENDPOINTS.wallet(uid)),
    tryApi(`/api/Tickets/user/${uid}`),
    tryApi(`/api/Passes/user/${uid}`),
    tryApi(ENDPOINTS.notifs(uid)),
  ]);
  const out = { tickets: [], passes: [], serverTickets: wl !== null || tk !== null, serverPasses: wl !== null || ps !== null, notifOk: nt !== null }, seen = new Set();
  const addT = (x) => { if (!x.code || seen.has(x.code)) return; seen.add(x.code); out.tickets.push(x); };
  const pick = (o, names) => { for (const k of Object.keys(o || {})) if (names.includes(k.toLowerCase()) && Array.isArray(o[k])) return o[k]; return null; };
  const wTickets = Array.isArray(wl) ? deepArrays(wl, 'ticketCode') : pick(wl, ['tickets', 'jegyek']) ?? deepArrays(wl, 'ticketCode');
  const wPasses = Array.isArray(wl) ? deepArrays(wl, 'passCode') : pick(wl, ['passes', 'userpasses', 'berletek']) ?? deepArrays(wl, 'passCode');
  const stopName = (trip, id, r, side) => {
    const s = trip.stops?.find((x) => x.stopId === id);
    return s ? s.city || s.name : r[side]?.city || r[side]?.name || r[`${side}Name`] || r[side === 'startStop' ? 'from' : 'to'];
  };
  const mapT = (r) => {
    const trip = byId[r.tripId ?? r.trip?.id] ?? {}, raw = r.trip ?? r;
    const date = r.scheduledDeparture ?? r.departure ?? trip.date ?? deepFind(raw, ['scheduledDeparture', 'departureTime']);
    return {
      id: r.id,
      code: r.ticketCode ?? r.code,
      status: TK[r.status ?? ''] ?? 'active',
      price: r.price ?? null,
      boughtAt: r.createdAt,
      seat: r.seatNumber ?? r.seat ?? deepFind(r, ['seatNumber']),
      trip: {
        ...trip,
        id: r.tripId ?? trip.id,
        line: trip.line ?? deepFind(raw, ['routeNumber']),
        date,
        from: stopName(trip, r.startStopId, r, 'startStop') ?? trip.from,
        to: stopName(trip, r.endStopId, r, 'endStop') ?? trip.to,
      },
    };
  };
  [...wTickets, ...deepArrays(tk, 'ticketCode')].forEach((r) => addT(mapT(r)));
  [...wPasses, ...deepArrays(ps, 'passCode')].forEach((r) => out.passes.push({
    id: r.id,
    code: r.passCode ?? r.code,
    name: r.passType?.name ?? r.passTypeName ?? r.name ?? `Bérlet #${r.passTypeId}`,
    status: PS[r.status ?? ''] ?? 'active',
    validFrom: r.validFrom,
    validUntil: r.validUntil,
  }));
  if (wl === null) (Array.isArray(nt) ? nt : []).forEach((n) => {
    const m = /megvásároltuk:\s*(.+?)\s*→\s*(.+?),\s*a\(z\)\s*(\d+)\s*járatra,\s*indulás:\s*(.+?)\s*Jegykód:\s*(\w[\w-]*)/.exec(n.message || '');
    if (!m) return;
    const cancelled = (nt || []).some((x) => (x.message || '').includes(m[5]) && /lemondva/i.test(x.title || ''));
    const trip = byId[+m[3]] ?? { id: +m[3] };
    addT({ id: m[5], code: m[5], status: cancelled ? 'cancelled' : 'active', price: null, boughtAt: n.createdAt, trip: { ...trip, from: m[1], to: m[2], date: trip.date ?? MON(m[4]) } });
  });
  const w = wallet(uid);
  w.tickets.forEach((x) => addT({ ...x, status: 'active' }));
  w.passes.forEach((p) => {
    if (!out.passes.some((q) => q.code && q.code === p.code)) {
      out.passes.push({ ...p, status: 'active', validUntil: new Date(new Date(p.validFrom).getTime() + p.durationDays * 864e5).toISOString() });
    }
  });
  return out;
}

export const apiFirst = async (...paths) => {
  let err;
  for (const p of paths) {
    try { return await api(p); } catch (e) { err = e; }
  }
  throw err;
};