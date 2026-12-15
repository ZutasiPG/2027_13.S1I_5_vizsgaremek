import { useEffect, useState, createContext, useContext } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, apiFirst, ENDPOINTS as E, normTrip, tripStops, loadWallet, discountCode, parseJwt, jwtId, seatTaken, seatLabel, seatId, wallet, addToWallet } from './api.js';

const Auth = createContext(null);
const ft = (n) => Math.round(n).toLocaleString('hu-HU') + ' Ft';
const dur = (a, b) => { if (!a || !b) return ''; const [h1, m1] = a.split(':'), [h2, m2] = b.split(':'); const m = (h2 * 60 + +m2) - (h1 * 60 + +m1); return `${Math.floor(m / 60)} ó ${m % 60} p`; };
const loadInfo = (p) => p >= 100 ? ['Betelt', 'red'] : p >= 80 ? ['Zsúfolt', 'red'] : p >= 50 ? ['Közepes', 'orange'] : ['Kevés utas', 'green'];
const Logo = ({ card }) => <Link to="/" className={`logo ${card ? 'card-logo' : ''}`}><img src="/logo.png" alt="TRANSIX" /></Link>;

function useFetch(fn, deps = []) {
  const [s, set] = useState({ data: null, loading: true, error: null });
  useEffect(() => {
    set({ data: null, loading: true, error: null });
    fn().then((data) => set({ data, loading: false, error: null })).catch((e) => set({ data: null, loading: false, error: e.message }));
  }, deps);
  return s;
}
const State = ({ s, empty, children }) => s.loading ? <p className="muted">Betöltés…</p>
  : s.error ? <p className="err" role="alert">Nem sikerült betölteni az adatokat. {s.error}</p>
  : !s.data?.length ? <p className="muted">{empty}</p> : children;

const cache = {};
const useSeats = (id) => {
  const [s, set] = useState(cache[id]);
  useEffect(() => {
    if (cache[id]) return;
    api(E.seats(id)).then((d) => { cache[id] = Array.isArray(d) ? d : []; set(cache[id]); }).catch(() => set([]));
  }, [id]);
  return s;
};
function Load({ id }) {
  const seats = useSeats(id); if (!seats?.length) return null;
  const free = seats.filter((x) => !seatTaken(x)).length, p = Math.round((1 - free / seats.length) * 100), [l, c] = loadInfo(p);
  return <><div className="row small"><span>{free ? `${free} szabad hely` : 'Nincs szabad hely'}</span><span className={c}>{l} {p}%</span></div><div className={`bar ${c}`}><i style={{ width: p + '%' }} /></div></>;
}
const useNotifs = (uid, k = 0) => useFetch(() => (uid ? api(E.notifs(uid)).then((d) => (Array.isArray(d) ? d : [])) : Promise.resolve([])), [uid, k]);

function Header() {
  const { user, logout } = useContext(Auth); const [open, setOpen] = useState(false); const nav = useNavigate();
  const n = useNotifs(user.id); const unread = (n.data || []).filter((x) => !(x.isRead ?? x.read)).length;
  const ini = (user.name || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return <header className="hdr"><div className="wrap row">
    <Logo /><nav>{[['/kereses', 'Járatkereső'], ['/berletek', 'Bérletek'], ['/jegyeim', 'Jegyeim']].map(([to, l]) => <NavLink key={to} to={to}>{l}</NavLink>)}</nav>
    <button className="bell" aria-label="Értesítések" onClick={() => nav('/jegyeim?tab=4')}>🔔{unread > 0 && <i>{unread}</i>}</button>
    <div className="user" onClick={() => setOpen(!open)}><span className="av">{ini}</span>
      <div><b>{user.name}</b><small>{user.discount ? 'Kedvezményes utas' : 'Utas'}</small></div>⌄
      {open && <div className="menu"><button onClick={logout}>Kijelentkezés</button></div>}</div>
  </div></header>;
}

function Footer() {
  return <footer className="wrap ftr"><div><Logo /><p>Utazás egyszerűen, egész Magyarországon.</p></div>
    <div><b>Utazás</b><Link to="/kereses">Járatkereső</Link><Link to="/berletek">Bérletek</Link><Link to="/jegyeim">Jegyeim</Link></div>
    <div><b>Segítség</b><a>Kapcsolat</a><a>Gyakori kérdések</a><a>Akadálymentesség</a></div><small>© 2026 TRANSIX</small></footer>;
}

function SearchBox({ init = {} }) {
  const nav = useNavigate(); const [f, setF] = useState({ from: init.from || '', to: init.to || '', date: init.date || new Date().toLocaleDateString('sv-SE') });
  const stops = useFetch(() => api(E.stops).catch(() => []));
  const names = [...new Set((stops.data || []).flatMap((x) => [x.city, x.name]).filter(Boolean))];
  const go = (e) => { e.preventDefault(); nav('/kereses?' + new URLSearchParams(f)); };
  return <form className="sbox" onSubmit={go}><datalist id="stops">{names.map((n) => <option key={n} value={n} />)}</datalist>
    <label>Honnan<input list="stops" value={f.from} placeholder="Város vagy megálló" onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
    <button type="button" className="swap" onClick={() => setF({ ...f, from: f.to, to: f.from })}>⇆</button>
    <label>Hová<input list="stops" value={f.to} placeholder="Város vagy megálló" onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
    <label>Dátum<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
    <button className="btn">Keresés</button></form>;
}

const disc = (t, student) => (student ? t.price / 2 : t.price);
function Price({ t, student }) {
  if (!t.price) return <div className="price"><small>Az ár nem ismert</small></div>;
  return <div className="price">{student && <><s>{ft(t.price)}</s><em>−50% kedvezmény</em></>}<b>{ft(disc(t, student))}</b></div>;
}
const rsCache = {};
const routeStops = (id) => rsCache[id] ?? (rsCache[id] = api(E.routeStops(id))
  .then((d) => (Array.isArray(d) ? d : d?.stops ?? []).map((r) => ({ ...(r.stop || {}), ...r, stopId: r.stopId ?? r.stop?.id ?? r.id })).sort((a, b) => (a.stopOrder ?? 0) - (b.stopOrder ?? 0)))
  .catch((e) => { delete rsCache[id]; throw e; }));
const useTrips = () => useFetch(async () => {
  const arr = (d) => (Array.isArray(d) ? d : []);
  const [tr, fares, routes, stops] = await Promise.all([apiFirst(E.tripsPublic, E.trips), apiFirst(E.faresPublic, E.fares).catch(() => []), api(E.routes).catch(() => []), api(E.stops).catch(() => [])]);
  const sm = Object.fromEntries(arr(stops).map((x) => [x.id, x])), rm = Object.fromEntries(arr(routes).map((r) => [r.id, r]));
  const ids = [...new Set(arr(tr).map((t) => t.routeId ?? t.route?.id).filter(Boolean))]; let stopsError = '';
  const rs = Object.fromEntries(await Promise.all(ids.map((id) => routeStops(id).then((d) => [id, d]).catch((e) => { stopsError ||= e.message; return [id, []]; }))));
  const out = arr(tr).map((t) => {
    const r = rm[t.routeId ?? t.route?.id], n = normTrip(r ? { ...t, route: { ...r, ...(t.route || {}) } } : t, fares);
    const own = rs[t.routeId ?? t.route?.id]; if (own?.length) n.stops = own;
    n.stops = n.stops.map((x) => ({ ...(sm[x.stopId] || {}), ...x, stopId: x.stopId }));
    const f = n.stops[0], l = n.stops.at(-1);
    if (f) {
      n.from = f.city || f.name || n.from; n.to = l.city || l.name || n.to; n.fromStop = f.name; n.toStop = l.name;
      n.km = l.distanceFromStartKm ?? n.km; n.price = fares.find?.((x) => n.km >= x.minKm && n.km <= x.maxKm)?.basePrice ?? n.price;
    }
    return { ...n, fares, raw: t };
  }).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  out.stopsError = stopsError; return out;
});
const sameDay = (t, d) => !d || t.day === d;
const hm = (d) => d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });

function segment(t, q) {
  const st = t.stops.length ? t.stops : [{ city: t.from }, { city: t.to }];
  const i = q.from ? st.findIndex((x) => matchStop(x, q.from)) : 0; if (i < 0) return null;
  const j = q.to ? st.findIndex((x, k) => k > i && matchStop(x, q.to)) : st.length - 1; if (j < 0) return null;
  const a = st[i], b = st[j], base = new Date(t.date), full = i === 0 && j === st.length - 1;
  const at = (x, fallback) => (x.travelTimeMinutes != null && !isNaN(base) ? hm(new Date(base.getTime() + x.travelTimeMinutes * 60000)) : fallback);
  const km = a.distanceFromStartKm != null && b.distanceFromStartKm != null ? b.distanceFromStartKm - a.distanceFromStartKm : t.km;
  const fare = t.fares?.find((f) => km >= f.minKm && km <= f.maxKm);
  return full ? t : {
    ...t, from: a.city || a.name, to: b.city || b.name, fromStop: a.name, toStop: b.name, km,
    dep: i === 0 ? t.dep : at(a, t.dep), arr: j === st.length - 1 ? t.arr : at(b, t.arr), price: fare?.basePrice ?? t.price, segFrom: a, segTo: b
  };
}
const matchStop = (stop, q) => !q || [stop.city, stop.name].some((v) => v?.toLowerCase().includes(q.toLowerCase()));

function Home() {
  const { user } = useContext(Auth); const s = useTrips();
  const today = new Date().toLocaleDateString('sv-SE'), ok = (s.data || []).filter((t) => t.status !== 'Törölt'), up = ok.filter((t) => t.day >= today);
  const list = s.data && (up.length ? up : ok).slice(0, 6);
  return <>
    <section className="hero"><div className="wrap"><span className="pill">Utazás újragondolva</span>
      <h1>Utazz okosabban. Jegy, helyfoglalás, élő követés – egy helyen.</h1>
      <p>Távolsági autóbuszos utazás egyszerűen, kiszámíthatóan és biztonságosan.</p></div></section>
    <div className="wrap lift"><SearchBox /></div>
    <section className="wrap sec"><h2>Közelgő, kiemelt járatok</h2>
      <State s={{ ...s, data: list }} empty="Jelenleg nincs elérhető járat."><div className="hscroll">{list?.map((t) =>
        <div className="card tcard" key={t.id}>
          <div className="row"><span className="line">{t.line}</span><span className="tag">{t.status}</span></div>
          <h3>{t.from} › {t.to}</h3><div className="times"><b>{t.dep}</b><small>{dur(t.dep, t.arr)}</small><b>{t.arr}</b></div>
          <div className="row small"><span>{t.km ? `${t.km} km` : ''}</span></div><Load id={t.id} />
          <div className="row"><Price t={t} student={user.discount} /><Link className="btn ghost" to={`/kereses?from=${t.from}&to=${t.to}&date=${t.day}`}>Részletek</Link></div></div>)}</div></State></section>
    <section className="wrap sec center"><h2>Hogyan működik?</h2><div className="steps">
      {[['Keress', 'Add meg az úticélod és válassz járatot.'], ['Foglalj', 'Válassz helyet, majd fizess biztonságosan.'], ['Utazz QR-kóddal', 'Mutasd fel a digitális jegyed felszálláskor.']].map(([h, p], i) =>
        <div key={h}><small>0{i + 1}</small><h3>{h}</h3><p>{p}</p></div>)}</div></section></>;
}

function BusPlan({ seats, sel, onSel }) {
  const per = Math.max(...seats.map((x) => x.colNum ?? 0), 0) || 4;
  const pos = seats.map((x, i) => ({ x, r: x.rowNum ?? Math.floor(i / per) + 1, c: x.colNum ?? (i % per) + 1 }));
  const cols = [...new Set(pos.map((p) => p.c))].sort((a, b) => a - b), rows = [...new Set(pos.map((p) => p.r))].sort((a, b) => a - b);
  const aisleAfter = cols[Math.ceil(cols.length / 2) - 1], first = rows[0];
  const gridCol = (c) => cols.indexOf(c) + 1 + (c > aisleAfter ? 1 : 0);
  return <div className="bus">
    <div className="bus-front"><span className="wheel" title="Sofőr">◎</span><span className="door">Ajtó</span></div>
    <div className="bus-grid" style={{ gridTemplateColumns: cols.map((c) => (c === aisleAfter ? '1fr 22px' : '1fr')).join(' ') }}>
      {pos.map(({ x, r, c }) => {
        const taken = seatTaken(x), on = sel && seatId(sel) === seatId(x);
        return <button key={seatId(x)} type="button" disabled={taken} title={`${seatLabel(x)}. ülés${x.isWindow ? ' · ablak mellett' : ''}${x.isAccessible || r === first ? ' · akadálymentes' : ''}`}
          className={`seat ${taken ? 'taken' : ''} ${on ? 'on' : ''} ${x.isWindow ? 'win' : ''}`} style={{ gridRow: rows.indexOf(r) + 1, gridColumn: gridCol(c) }} onClick={() => onSel(x)}>
          <i />{taken ? '✕' : seatLabel(x)}</button>;
      })}
    </div>
    <div className="bus-back" />
  </div>;
}

function SeatModal({ t, q, onClose }) {
  const { user, ensureUserId } = useContext(Auth); const nav = useNavigate();
  const seats = useSeats(t.id); const [sel, setSel] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const confirm = async () => {
    if (done) return nav('/jegyeim');
    setBusy(true); setErr(''); let step = 'a jegy megvásárlása', tk, ticketId;
    try {
      const uid = await ensureUserId();
      const a = t.segFrom ?? t.stops[0], b = t.segTo ?? t.stops.at(-1);
      if (!a?.stopId || !b?.stopId) throw new Error('a járat megállói nem ismertek (az API nem adta vissza az útvonal megállóit)');
      tk = await api(E.buyTicket, { method: 'POST', body: { userId: uid, tripId: t.id, startStopId: a.stopId, endStopId: b.stopId } });
      ticketId = tk?.id ?? tk?.ticketId;
      if (!ticketId) throw new Error('az API nem adta vissza a jegy azonosítóját');
      const entry = { id: ticketId, code: tk?.ticketCode ?? tk?.code ?? '', trip: t, price: tk?.price ?? disc(t, user.discount), boughtAt: new Date().toISOString() };
      step = `az ülés lefoglalása (a jegy már megvan: ${entry.code || '#' + ticketId})`;
      await api(E.reserve, { method: 'POST', body: { ticketId, tripId: t.id, seatId: seatId(sel) } });
      delete cache[t.id]; addToWallet(uid, 'tickets', { ...entry, seat: seatLabel(sel) }); nav('/jegyeim');
    } catch (e) {
      if (ticketId) { addToWallet(user.id, 'tickets', { id: ticketId, code: tk?.ticketCode ?? '', trip: t, price: tk?.price ?? disc(t, user.discount), boughtAt: new Date().toISOString() }); setDone(true); delete cache[t.id]; }
      setErr(`Sikertelen ${step}: ${e.message}${ticketId ? ' A jegy megtalálható a Jegyeim oldalon, ülés nélkül.' : ''}`); setBusy(false);
    }
  };
  return <div className="modal" onClick={onClose}><div className="card mbox" onClick={(e) => e.stopPropagation()}>
    <h3>{t.from} → {t.to} · {t.dep}</h3><p className="muted">Válassz ülőhelyet</p>
    {!seats ? <p className="muted">Betöltés…</p> : !seats.length ? <p className="err">Ehhez a járathoz nincs ülőhely-adat.</p> :
      <><BusPlan seats={seats} sel={sel} onSel={setSel} /><div className="legend"><span><i className="seat free" />Szabad</span><span><i className="seat taken" />Foglalt</span><span><i className="seat on" />A te helyed</span></div></>}
    {err && <p className="err">{err}</p>}
    <div className="row"><button className="btn ghost" onClick={onClose}>Mégse</button><button className="btn" disabled={(!sel && !done) || busy} onClick={confirm}>{busy ? 'Vásárlás…' : done ? 'Jegyeim megnyitása' : (t.price ? `Fizetés · ${ft(disc(t, user.discount))}` : 'Fizetés')}</button></div></div></div>;
}

function Search() {
  const { user } = useContext(Auth); const [q] = useSearchParams(); const query = Object.fromEntries(q);
  const [maxP, setMaxP] = useState(10000); const [modal, setModal] = useState(null); const s = useTrips();
  const list = (s.data || []).filter((t) => t.status !== 'Törölt' && sameDay(t, query.date)).map((t) => segment(t, query)).filter((t) => t && disc(t, user.discount) <= maxP);
  return <>
    <div className="subbar"><div className="wrap"><SearchBox init={query} /></div></div>
    <section className="wrap sec"><h1>{query.from || 'Összes'} → {query.to || 'járat'}</h1>
      <p className="muted">{s.data ? `${list.length} járat` : ''} · 1 utas{user.discount && ' · kedvezmény'}</p>
      <div className="grid2"><aside className="card filt"><h3>Szűrés</h3><b>Max. ár: {ft(maxP)}</b>
        <input type="range" min="500" max="10000" step="100" value={maxP} onChange={(e) => setMaxP(+e.target.value)} /></aside>
        <div>{user.discount && <div className="note">Kedvezmény alkalmazva – az árak már tartalmazzák az 50%-ot.</div>}
          <State s={{ ...s, data: s.data && list }} empty="Nincs a keresésnek megfelelő járat ezen a napon. Próbálj más dátumot vagy úticélt.">
            {list.map((t) => <div className="card trow" key={t.id}>
              <div className="row"><span className="line">{t.line}</span><div className="grow"><b>{t.from} → {t.to}</b><small>{t.date && new Date(t.date).toLocaleDateString('hu-HU', { dateStyle: 'medium' })} · Közvetlen járat {t.plate && `· ${t.plate}`}</small></div><span className="tag">{t.status}</span></div>
              <div className="row"><div className="times big"><b>{t.dep}</b><small>{dur(t.dep, t.arr)}</small><b>{t.arr}{t.delay > 0 && <em className="delay">+{t.delay} perc</em>}</b></div>
                <small className="meta">{t.km ? `${t.km} km` : ''}</small>
                <div className="end"><Price t={t} student={user.discount} /><button className="btn" disabled={['Befejezett', 'Törölt'].includes(t.status)} onClick={() => setModal(t)}>Jegyvásárlás</button></div></div><Load id={t.id} /></div>)}
          </State>
          {s.data && !list.length && <details className="card dbg"><summary>Technikai részletek</summary>
            <p>{s.data.length} járat érkezett az API-ból, ebből {s.data.filter((t) => t.stops.length).length} esetében ismert az útvonal megállói. Dátumok: {[...new Set(s.data.map((t) => t.day))].slice(0, 8).join(', ') || '–'}.</p>
            <p>{s.data.stopsError && <>Az útvonalak megállóinak lekérése sikertelen volt: {s.data.stopsError} </>}Az első járat mezői: {s.data[0] ? Object.keys(s.data[0].raw).join(', ') : '–'}</p></details>}</div></div></section>
    {modal && <SeatModal t={modal} q={query} onClose={() => setModal(null)} />}</>;
}

const catName = (c) => ({ 1: 'Diák', 2: 'Nyugdíjas', 3: 'Kedvezményes' }[discountCode(c)] ?? '');
function Passes() {
  const { user, ensureUserId } = useContext(Auth); const s = useFetch(() => apiFirst(E.passTypesPublic, E.passTypes)); const [msg, setMsg] = useState('');
  const buy = async (p) => {
    try {
      const uid = await ensureUserId();
      await api(E.buyPass, { method: 'POST', body: { userId: uid, passTypeId: p.id, validFrom: new Date().toISOString() } });
      addToWallet(uid, 'passes', { ...p, validFrom: new Date().toISOString() });
      setMsg(`${p.name} megvásárolva – megtalálod a Jegyeim oldalon.`);
    } catch (e) {
      setMsg(`A(z) ${p.name} megvásárlása nem sikerült: ${e.message}`);
    }
  };
  const list = (s.data || []).filter((p) => p.isActive !== false && p.isActive !== 0);
  return <section className="wrap sec center"><h1>Válaszd ki a neked megfelelő bérletet</h1><p className="muted">Korlátlan belföldi utazás, egyetlen digitális QR-kóddal.</p>
    {msg && <p className="note">{msg}</p>}
    <State s={{ ...s, data: s.data && list }} empty="Jelenleg nincs elérhető bérlet."><div className="passes">{list.map((p) => <div className="card pass" key={p.id}>
      {catName(p.targetDiscount) && <span className="tag">{catName(p.targetDiscount)}</span>}<h3>{p.name}</h3><p className="muted">Korlátlan utazás a TRANSIX belföldi járatain.</p>
      <b className="big">{ft(p.price)}</b><small>{p.durationDays} nap érvényesség</small>
      <button className="btn" onClick={() => buy(p)}>Megvásárolom</button></div>)}</div></State></section>;
}

function Tickets() {
  const { user } = useContext(Auth); const [q] = useSearchParams(); const [tab, setTab] = useState(+(q.get('tab') || 0)); const [k, setK] = useState(0);
  const tr = useTrips(); const n = useNotifs(user.id, k);
  const wl = useFetch(() => (tr.loading || !user.id ? new Promise(() => {}) : loadWallet(user, tr.data || [])), [tr.loading, user.id, k]);
  const all = wl.data?.tickets || [], passes = wl.data?.passes || [], now = Date.now();
  const past = (x) => x.trip?.date && new Date(x.trip.date).getTime() < now - 6 * 36e5;
  const up = all.filter((x) => x.status === 'active' && !past(x)), used = all.filter((x) => x.status === 'used' || (x.status === 'active' && past(x)) || x.status === 'expired'), canc = all.filter((x) => x.status === 'cancelled');
  const read = async (x) => { if (!(x.isRead ?? x.read)) { await api(E.readNotif(x.id), { method: 'PUT' }).catch(() => {}); setK(k + 1); } };
  const tabs = [['Közelgő', up.length], ['Felhasznált', 0], ['Lemondott', 0], ['Bérletek', passes.filter((p) => p.status === 'active').length], ['Értesítések', (n.data || []).filter((x) => !(x.isRead ?? x.read)).length]];
  const tk = (list, empty, badge) => !list.length ? <p className="muted">{wl.data?.serverTickets ? empty : 'Ebben a nézetben nincs megjeleníthető jegy.'}</p> : list.map((x) => <div className="card ticket" key={x.code || x.id}>
    <div className="stub"><b>{x.trip?.line || '▦'}</b><span>▦</span></div>
    <div className="grow"><h3>{x.trip?.from} → {x.trip?.to} <span className={`tag ${badge === 'Aktív' ? 'green' : ''}`}>{badge}</span></h3>
      <small>{x.trip?.date && new Date(x.trip.date).toLocaleString('hu-HU', { dateStyle: 'full', timeStyle: 'short' })}</small>
      <p>{x.seat && `${x.seat}. ülés · `}{x.price != null && ft(x.price)}{x.code && <code> · {x.code}</code>}</p></div></div>);
  const loading = wl.loading || tr.loading;
  return <section className="wrap sec"><div className="row"><div><h1>Jegyeim és bérleteim</h1><p className="muted">Minden utazási dokumentumod egy helyen.</p></div><Link className="btn" to="/kereses">Új utazás</Link></div>
    <div className="tabs">{tabs.map(([l, c], i) => <button key={l} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{l}{c > 0 && <i>{c}</i>}</button>)}</div>
    {wl.error && <p className="err" role="alert">A jegyek betöltése nem sikerült. {wl.error}</p>}
    {tab < 4 && wl.data && !wl.data.serverTickets && <p className="note">A jegyeid listáját az API-ból nem tudtam lekérdezni, ezért csak az értesítésekből visszaállítható és az ebben a böngészőben vásárolt jegyek láthatók – a lista hiányos lehet.</p>}
    {tab < 4 && loading && <p className="muted">Betöltés…</p>}
    {!loading && tab === 0 && tk(up, 'Nincs közelgő jegyed. Keress egy járatot!', 'Aktív')}
    {!loading && tab === 1 && tk(used, 'Még nincs felhasznált jegyed.', 'Felhasznált')}
    {!loading && tab === 2 && tk(canc, 'Nincs lemondott jegyed.', 'Lemondva')}
    {!loading && tab === 3 && (!passes.length ? <p className="muted">{wl.data?.serverPasses ? 'Nincs bérleted.' : 'A bérleteidet az API-ból nem tudtam lekérdezni, ezért csak az ebben a böngészőben vásároltak látszanak – itt egy sincs.'}</p> : passes.map((p, i) => <div className="card ticket" key={p.code || i}><div className="stub"><span>▦</span></div>
      <div className="grow"><h3>{p.name} <span className={`tag ${p.status === 'active' ? 'green' : ''}`}>{p.status === 'active' ? 'Aktív' : 'Lejárt'}</span></h3>
        <small>{p.validFrom && new Date(p.validFrom).toLocaleDateString('hu-HU')} – {p.validUntil && new Date(p.validUntil).toLocaleDateString('hu-HU')}{p.code && <code> · {p.code}</code>}</small></div></div>))}
    {tab === 4 && <State s={n} empty="Nincs értesítésed.">{n.data?.map((x) => <div key={x.id} className={`card notif ${(x.isRead ?? x.read) ? '' : 'new'}`} onClick={() => read(x)}>
      <b>{x.title || x.message || x.text}</b>{x.title && <p>{x.message || x.text}</p>}<small>{x.createdAt && new Date(x.createdAt).toLocaleString('hu-HU')}</small></div>)}</State>}
  </section>;
}

function Login() {
  const { login } = useContext(Auth); const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState('');
  const submit = async (e) => { e.preventDefault(); setErr(''); try { await login(f); } catch (x) { setErr(x.message); } };
  return <div className="login"><div className="lside"><Logo card /><h1>Minden utazásod egy biztonságos helyen.</h1><p>Jegyek, bérletek, helyfoglalások és valós idejű információk egyetlen fiókban.</p></div>
    <form className="lform" onSubmit={submit}><h2>Üdv újra!</h2><p className="muted">Jelentkezz be a jegyeid és utazásaid eléréséhez.</p>
      <label>Email<input type="email" required value={f.email} placeholder="pelda@email.hu" onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label>Jelszó<input type="password" required value={f.password} placeholder="Add meg a jelszavad" onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
      {err && <p className="err">{err}</p>}<button className="btn">Bejelentkezés</button>
      <p className="muted center">Még nincs fiókod? <Link className="link" to="/regisztracio">Regisztráció</Link></p></form></div>;
}

function Register() {
  const { login } = useContext(Auth);
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirm: '', student: false });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password.length < 6) return setErr('A jelszó legalább 6 karakter legyen.');
    if (f.password !== f.confirm) return setErr('A két jelszó nem egyezik.');
    setBusy(true);
    try {
      await api(E.register, { method: 'POST', body: { email: f.email, password: f.password, firstName: f.firstName, lastName: f.lastName, phone: f.phone, discountCategory: f.student ? 1 : 0 } });
      await login({ email: f.email, password: f.password });
    } catch (x) { setErr(`A regisztráció nem sikerült: ${x.message}`); } finally { setBusy(false); }
  };
  return <div className="login"><div className="lside"><Logo card /><h1>Hozd létre a TRANSIX fiókodat.</h1><p>Egy fiókkal veheted meg a jegyeidet és bérleteidet.</p></div>
    <form className="lform" onSubmit={submit}><h2>Regisztráció</h2>
      <div className="two"><label>Vezetéknév<input required value={f.lastName} placeholder="Kovács" onChange={set('lastName')} /></label>
        <label>Keresztnév<input required value={f.firstName} placeholder="Anna" onChange={set('firstName')} /></label></div>
      <label>Email<input type="email" required value={f.email} placeholder="pelda@email.hu" onChange={set('email')} /></label>
      <label>Telefonszám<input type="tel" value={f.phone} placeholder="+36 30 123 4567" onChange={set('phone')} /></label>
      <label>Jelszó<input type="password" required value={f.password} placeholder="Legalább 6 karakter" onChange={set('password')} /></label>
      <label>Jelszó újra<input type="password" required value={f.confirm} onChange={set('confirm')} /></label>
      <label className="check"><input type="checkbox" checked={f.student} onChange={set('student')} />Diák vagyok (50% kedvezmény)</label>
      {err && <p className="err">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'Fiók létrehozása…' : 'Fiók létrehozása'}</button>
      <p className="muted center">Van már fiókod? <Link className="link" to="/belepes">Bejelentkezés</Link></p></form></div>;
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('transix_user') || 'null'));
  const nav = useNavigate();
  const logout = () => { localStorage.removeItem('transix_token'); localStorage.removeItem('transix_user'); setUser(null); nav('/belepes'); };
  useEffect(() => { window.addEventListener('transix-logout', logout); return () => window.removeEventListener('transix-logout', logout); }, []);

  const resolveUser = async (token, email, role) => {
    let id = jwtId(parseJwt(token));
    let u = {};
    if (id) {
      try { u = (await api(E.user(id))) || {}; } catch {}
    }
    if (!id || typeof id !== 'number') {
      try {
        const list = await api(E.users);
        const found = (Array.isArray(list) ? list : []).find((x) => x.email?.toLowerCase() === email?.toLowerCase());
        if (found) { u = found; id = +found.id; }
      } catch {}
    }
    if (!id) throw new Error('Nem sikerült azonosítani a felhasználói fiókot (hiányzó userId).');
    return {
      id: +id,
      email,
      role,
      name: [u.lastName, u.firstName].filter(Boolean).join(' ') || email,
      discount: discountCode(u.discountCategory) > 0,
    };
  };

  const ensureUserId = async () => {
    if (user?.id && typeof user.id === 'number') return user.id;
    const tk = localStorage.getItem('transix_token');
    if (!tk || !user?.email) { logout(); throw new Error('Lejárt munkamenet, jelentkezz be újra.'); }
    const fixed = await resolveUser(tk, user.email, user.role);
    localStorage.setItem('transix_user', JSON.stringify(fixed));
    setUser(fixed);
    return fixed.id;
  };

  useEffect(() => {
    if (user && (!user.id || typeof user.id !== 'number')) {
      ensureUserId().catch(() => {});
    }
  }, [user]);

  const login = async ({ email, password }) => {
    const r = await api(E.login, { method: 'POST', body: { email, password } });
    localStorage.setItem('transix_token', r.token);
    const nu = await resolveUser(r.token, r.email ?? email, r.role);
    localStorage.setItem('transix_user', JSON.stringify(nu));
    setUser(nu);
    nav('/');
  };

  if (!user) return <Auth.Provider value={{ login }}><Routes><Route path="/regisztracio" element={<Register />} /><Route path="*" element={<Login />} /></Routes></Auth.Provider>;
  return <Auth.Provider value={{ user, logout, ensureUserId }}><Header /><main>
    <Routes><Route path="/" element={<Home />} /><Route path="/kereses" element={<Search />} /><Route path="/berletek" element={<Passes />} />
      <Route path="/jegyeim" element={<Tickets />} /><Route path="*" element={<Navigate to="/" />} /></Routes></main><Footer /></Auth.Provider>;
}