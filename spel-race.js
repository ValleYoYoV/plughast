/* ===========================================================
   SPEL 2 — KUNGARACET (3D)
   Rak motorväg i perspektiv. Allt ritas ur kamerans synvinkel:
   ju längre bort något är, desto mindre och närmare horisonten.
   Frågan står ovanför banan, svaren på skyltar i tre körfält,
   och runt omkring kör annan trafik som du får köra om.
   =========================================================== */

const R_BRED = 640;          // canvasens inre storlek (skalas med css)
const R_HOJD = 420;

const R_SEG_L    = 90;       // längd på en vägbit i världsenheter
const R_RITA     = 180;      // hur många vägbitar som ritas framåt
const R_SYN      = R_SEG_L * R_RITA;   // så långt man ser
const R_VAGHALVA = 720;      // vägens halva bredd i världsenheter
const R_KAM_H    = 820;      // kamerans höjd över vägbanan
const R_FOV      = 80;       // synfält i grader — smalare = läsbarare skyltar
const R_KAM_DJUP = 1 / Math.tan((R_FOV / 2) * Math.PI / 180);

/* Horisonten hamnar alltid mitt i bilden: en punkt oändligt långt
   bort projiceras dit, oavsett hur högt kameran sitter. */
const R_HORISONT = R_HOJD / 2;

/* Bilens plats framför kameran. Eftersom vägen är rak och plan är
   bilens läge på skärmen konstant — därför kan den aldrig hoppa. */
const R_BIL_Z    = R_KAM_H * R_KAM_DJUP * 1.15;

const R_FALT  = 3;
const R_ANTAL = 15;          // frågor per omgång
const R_PORT_AVST = 12000;   // hur långt bort en ny skyltport sätts

const R_START_FART = 1400;   // världsenheter per sekund
const R_FART_UPP   = 140;    // snabbare för varje rätt
const R_MAX_FART   = 2800;

const R_TRAFIK_MAX  = 5;     // bilar på vägen samtidigt
const R_TRAFIK_FRI  = 1900;  // fritt utrymme runt porten — ingen bil får stå där
const R_OMKORNING   = 25;    // bonuspoäng för en omkörning

let rCanvas = null, rCtx = null;
let rOmgang = [], rIndex = 0, rPoang = 0, rStreak = 0, rLiv = 3;
let rMissade = [], rLugnt = false;
let rLage = "kor";           // "kor" | "facit" | "slut"
let rFart = R_START_FART, rMeter = 0;
let rPos = 0;                // bilens plats längs vägen
let rBilFalt = 1, rBilX = 0; // målfält och faktisk x i vägenheter (-1..1)
let rLutning = 0;            // bilens lutning när den byter fil
let rPort = null;            // { z, alternativ:[{text,ratt}] }
let rNatur = [], rTrafik = [], rNastaBil = 0;
let rKrockBlink = 0;
let rSistTid = 0, rLoopId = null;

/* körfältens mitt i vägenheter: -2/3, 0, 2/3 */
function rFaltMitt(i){ return (i + 0.5) / R_FALT * 2 - 1; }
function rLerp(a, b, t){ return a + (b - a) * t; }
function rKlamp(v, lo, hi){ return v < lo ? lo : v > hi ? hi : v; }

/* ---------- perspektivet ----------
   z är avståndet framför kameran. Allt annat följer av det. */
function rSkala(z){ return R_KAM_DJUP / Math.max(z, 1); }
function rYVid(z){ return R_HORISONT + rSkala(z) * R_KAM_H * R_HOJD / 2; }
function rVagHalvaVid(z){ return rSkala(z) * R_VAGHALVA * R_BRED / 2; }
function rXVid(z, offset){ return R_BRED / 2 + offset * rVagHalvaVid(z); }

/* bilens mått på skärmen — konstanta, räknas ut en gång */
const R_BIL_Y     = rYVid(R_BIL_Z);
const R_BIL_HALVA = rVagHalvaVid(R_BIL_Z);
const R_BIL_B     = R_BIL_HALVA * 0.4;

/* ---------- start ---------- */
function startaRace(fragor){
  rCanvas = $("r-canvas");
  rCtx = rCanvas.getContext ? rCanvas.getContext("2d") : null;
  rCanvas.width = R_BRED;
  rCanvas.height = R_HOJD;

  rOmgang  = fragor;
  rIndex   = 0;
  rPoang   = 0;
  rStreak  = 0;
  rLiv     = 3;
  rMissade = [];
  rLugnt   = lugntLage();
  rFart    = R_START_FART;
  rMeter   = 0;
  rPos     = 0;
  rBilFalt = 1;
  rBilX    = rFaltMitt(1);
  rLutning = 0;
  rKrockBlink = 0;
  rLage    = "kor";

  rNaturStart();
  rTrafik = [];
  rNastaBil = 1.2;

  visa("race");
  rLaddaFraga();
  rSistTid = 0;
  if (rLoopId) cancelAnimationFrame(rLoopId);
  // om urvalet var tomt har rLaddaFraga redan avslutat loppet
  if (rLage === "kor") rLoopId = requestAnimationFrame(rLoop);
}

function rLaddaFraga(){
  if (rIndex >= rOmgang.length || (!rLugnt && rLiv <= 0)) { rSlut(); return; }
  const f = rOmgang[rIndex];

  // tre alternativ som får plats på en skylt: det rätta + två andra
  const ratt = f.s[f.r];
  const ovriga = blanda(f.s.filter((x, i) => i !== f.r && x.length <= MAX_SKYLT)).slice(0, R_FALT - 1);
  const alternativ = blanda([{ text: ratt, ratt: true }].concat(
    ovriga.map(t => ({ text: t, ratt: false }))
  ));

  rPort = { z: rPos + R_PORT_AVST, alternativ };
  rTrafikFlyttaUndan();

  $("r-raknare").textContent = `Fråga ${rIndex + 1} av ${rOmgang.length}`;
  $("r-kalla").classList.toggle("gomd", !f.n);
  $("r-fragetext").textContent = f.f;
  $("r-facit").innerHTML = "";
  $("r-facit").className = "gomd";
  $("r-vidare").classList.add("gomd");
  rLage = "kor";
  rHud();
}

/* ---------- loopen ---------- */
function rLoop(ts){
  const dt = rSistTid ? Math.min((ts - rSistTid) / 1000, 0.05) : 0;
  rSistTid = ts;

  if (rLage === "kor" && dt > 0){
    rPos += rFart * dt;
    rMeter += rFart * dt / 70;
    if (rKrockBlink > 0) rKrockBlink -= dt;

    // bilen glider mot sitt körfält och lutar mjukt åt det hållet
    const mal = rFaltMitt(rBilFalt);
    rBilX += (mal - rBilX) * Math.min(dt * 7, 1);
    rLutning = rLerp(rLutning, rKlamp((mal - rBilX) * 1.6, -0.11, 0.11), Math.min(dt * 8, 1));

    rNaturSteg();
    rTrafikSteg(dt);

    if (rPort && rPort.z - rPos <= R_BIL_Z) rPassera();
    rHud();
  }

  rRita();
  if (rLage !== "slut") rLoopId = requestAnimationFrame(rLoop);
}

/* ---------- när bilen når skyltarna ---------- */
function rPassera(){
  const f = rOmgang[rIndex];
  const falt = rKlamp(Math.round((rBilX + 1) / 2 * R_FALT - 0.5), 0, R_FALT - 1);
  const valt = rPort.alternativ[falt];
  const korrekt = valt && valt.ratt;

  rLage = "facit";
  const facit = $("r-facit");

  if (korrekt){
    rStreak++;
    const multi  = rStreak >= 10 ? 4 : rStreak >= 6 ? 3 : rStreak >= 3 ? 2 : 1;
    const vunnet = (100 + Math.round(rFart / 140)) * multi;
    rPoang += vunnet;
    rFart = Math.min(rFart + R_FART_UPP, R_MAX_FART);
    facit.className = "facit bra";
    facit.innerHTML = `<span class="poang">+${vunnet}</span><b>✔ Rätt väg!</b><p>${f.o}</p>`;
    flygPoang("+" + vunnet, true);
  } else {
    rStreak = 0;
    if (!rLugnt) rLiv--;
    rFart = R_START_FART;
    rMissade.push({ fraga: f.f, ratt: f.s[f.r], forkl: f.o });
    facit.className = "facit dalig";
    facit.innerHTML = `<b>💥 Fel fält!</b><p><b>Rätt svar:</b> ${f.s[f.r]}<br>${f.o}</p>`;
  }

  rIndex++;
  const sista = rIndex >= rOmgang.length || (!rLugnt && rLiv <= 0);
  const v = $("r-vidare");
  v.textContent = sista ? "Se resultatet →" : "Kör vidare →";
  v.classList.remove("gomd");
  v.focus({ preventScroll: true });
  rHud();
}

function rVidare(){
  if (rLage !== "facit") return;
  rLaddaFraga();
}

function rHud(){
  $("r-poang").textContent = rPoang;
  $("r-fart").textContent  = Math.round(rFart / 16) + " km/h";
  $("r-meter").textContent = Math.round(rMeter) + " m";
  $("r-liv").textContent   = rLugnt
    ? "∞"
    : ("❤️".repeat(Math.max(rLiv, 0)) + "🖤".repeat(Math.max(3 - rLiv, 0)));
}

/* ---------- styrning ---------- */
function rStyr(riktning){
  if (rLage !== "kor") return;
  rBilFalt = rKlamp(rBilFalt + riktning, 0, R_FALT - 1);
}
function rSiktaPaX(klientX){
  if (rLage !== "kor" || !rCanvas) return;
  const ruta = rCanvas.getBoundingClientRect();
  if (!ruta.width) return;
  const x = (klientX - ruta.left) / ruta.width * R_BRED;
  const u = rKlamp((x - R_BRED / 2) / R_BIL_HALVA, -1, 1);
  rBilFalt = rKlamp(Math.floor((u + 1) / 2 * R_FALT), 0, R_FALT - 1);
}

/* ---------- träd och buskar längs vägen ---------- */
function rNyNatur(z){
  const buske = Math.random() < 0.35;
  return {
    z: z,
    typ: buske ? "buske" : "trad",
    offset: (Math.random() < 0.5 ? -1 : 1) * (1.7 + Math.random() * 2.8),
    s: buske ? 0.17 + Math.random() * 0.1 : 0.3 + Math.random() * 0.22,
  };
}
function rNaturStart(){
  rNatur = [];
  for (let i = 0; i < 80; i++) rNatur.push(rNyNatur(rPos + Math.random() * R_SYN));
}
function rNaturSteg(){
  for (let i = 0; i < rNatur.length; i++){
    if (rNatur[i].z - rPos < 60) rNatur[i] = rNyNatur(rPos + R_SYN - Math.random() * 400);
  }
}

/* ---------- trafiken ----------
   En trafikbil får aldrig stå nära porten när spelaren kommer dit.
   Då slipper vi både orättvisa blockeringar och att bilarnas
   beteende skulle avslöja vilket körfält som är rätt. */
function rIVagen(z, fart){
  if (!rPort) return false;
  const tid = (rPort.z - R_BIL_Z - rPos) / rFart;
  if (tid <= 0) return false;
  return Math.abs(z + fart * tid - rPort.z) < R_TRAFIK_FRI;
}

const R_TRAFIKFARGER = [
  ["#4a7fb5", "#36608c"], ["#d8b43f", "#a8862a"], ["#5e9e5a", "#447a42"],
  ["#e4e0d6", "#b8b2a4"], ["#7b6aa8", "#5b4d80"], ["#cf7140", "#a2532b"],
];

function rNyTrafikbil(){
  const falt = Math.floor(Math.random() * R_FALT);
  const fart = 300 + Math.random() * 320;
  let z = rPos + 9000 + Math.random() * 5000;
  for (let n = 0; n < 4 && rIVagen(z, fart); n++) z += R_TRAFIK_FRI;
  if (rIVagen(z, fart)) return null;          // hittade ingen lucka, vänta
  const f = R_TRAFIKFARGER[Math.floor(Math.random() * R_TRAFIKFARGER.length)];
  return { z, falt, fart, x: rFaltMitt(falt), farg: f[0], mork: f[1], passerad: false };
}

function rTrafikSteg(dt){
  for (let i = rTrafik.length - 1; i >= 0; i--){
    const b = rTrafik[i];
    b.z += b.fart * dt;

    // omkörd? bonus om man kör förbi, smäll om man kör in i den
    const rel = b.z - rPos;
    if (!b.passerad && rel <= R_BIL_Z){
      b.passerad = true;
      if (Math.abs(b.x - rBilX) < 0.3){
        rKrock();
      } else {
        rPoang += R_OMKORNING;
        flygPoang("+" + R_OMKORNING, true);
      }
    }
    if (rel < -600) rTrafik.splice(i, 1);
  }

  rNastaBil -= dt;
  if (rNastaBil <= 0 && rTrafik.length < R_TRAFIK_MAX){
    rNastaBil = 1 + Math.random() * 1.6;
    const ny = rNyTrafikbil();
    if (ny) rTrafik.push(ny);
  }
}

/* när frågan byts flyttar vi undan bilar som skulle hamna vid porten */
function rTrafikFlyttaUndan(){
  rTrafik.forEach(b => {
    for (let n = 0; n < 6 && rIVagen(b.z, b.fart); n++) b.z += R_TRAFIK_FRI;
  });
}

function rKrock(){
  rFart = Math.max(R_START_FART, rFart * 0.5);
  rKrockBlink = 0.45;
  flygPoang("💥 Smäll!", false);
}

/* ---------- ritning ---------- */
function rRita(){
  const c = rCtx;
  if (!c) return;   // jsdom har ingen canvas – spelet funkar ändå, det syns bara inte

  rRitaHimmel();
  rRitaVag();

  // allt som står på eller vid vägen ritas bakifrån och fram
  const saker = [];
  rNatur.forEach(n => saker.push({ z: n.z - rPos, rita: () => rRitaNatur(n) }));
  rTrafik.forEach(b => saker.push({ z: b.z - rPos, rita: () => rRitaTrafik(b) }));
  if (rPort) saker.push({ z: rPort.z - rPos, rita: () => rRitaPort() });
  saker.push({ z: 7000, rita: () => rRitaDis() });   // disen ligger på sitt eget djup
  saker.sort((a, b) => b.z - a.z);
  saker.forEach(s => { if (s.z > 40) s.rita(); });

  rRitaBil();
}

/* ---------- himmel, moln och berg ---------- */
function rRitaHimmel(){
  const c = rCtx;
  const h = c.createLinearGradient(0, 0, 0, R_HORISONT + 20);
  h.addColorStop(0, "#9fd4f0");
  h.addColorStop(1, "#dcf0fb");
  c.fillStyle = h;
  c.fillRect(0, 0, R_BRED, R_HORISONT + 20);

  // sol: matt skiva, ingen glöd
  c.fillStyle = "#ffe9a8";
  c.beginPath(); c.arc(R_BRED - 95, 52, 26, 0, Math.PI * 2); c.fill();

  // berg i fjärran — rullar långsamt förbi
  const bx = -(rPos * 0.004) % 190;
  c.fillStyle = "#a9c6b4";
  c.beginPath();
  c.moveTo(-120, R_HORISONT + 2);
  for (let i = -1; i <= 8; i++){
    const px = bx + i * 95;
    c.lineTo(px, R_HORISONT + 2 - (28 + ((i + 9) * 37 % 5) * 9));
    c.lineTo(px + 48, R_HORISONT + 2);
  }
  c.lineTo(R_BRED + 120, R_HORISONT + 2);
  c.closePath(); c.fill();

  // moln
  c.fillStyle = "#ffffff";
  const moln = [[80, 44, 20], [250, 30, 15], [430, 55, 24], [560, 34, 17]];
  moln.forEach(([mx, my, ms]) => {
    const varv = R_BRED + 160;
    const px = ((mx - rPos * 0.012) % varv + varv) % varv - 80;
    c.beginPath();
    c.arc(px, my, ms, 0, Math.PI * 2);
    c.arc(px + ms * 0.9, my + ms * 0.2, ms * 0.75, 0, Math.PI * 2);
    c.arc(px - ms * 0.9, my + ms * 0.25, ms * 0.65, 0, Math.PI * 2);
    c.fill();
  });

  // marken under horisonten, så himlen aldrig lyser igenom
  c.fillStyle = "#83b56b";
  c.fillRect(0, R_HORISONT, R_BRED, R_HOJD - R_HORISONT);
}

/* ---------- vägen ----------
   Ritas i skivor, längst bort först. Varje skiva är en trapets
   som blir bredare ju närmare kameran den ligger. */
function rRitaVag(){
  const c = rCtx;
  const rest = rPos % R_SEG_L;

  for (let n = R_RITA; n >= 1; n--){
    const zN = n * R_SEG_L - rest;          // skivans närmaste kant
    const zF = zN + R_SEG_L;                // och bortre kant
    if (zN < 110) continue;

    const i = Math.round((rPos + zN) / R_SEG_L);
    const ljus = Math.floor(i / 3) % 2 === 0;

    const yN = rYVid(zN), yF = rYVid(zF);
    const wN = rVagHalvaVid(zN), wF = rVagHalvaVid(zF);
    const mitt = R_BRED / 2;

    // gräs
    c.fillStyle = ljus ? "#8cbd74" : "#83b56b";
    c.fillRect(0, yF, R_BRED, yN - yF + 1);

    // kantremsor
    const kN = wN / 6, kF = wF / 6;
    c.fillStyle = ljus ? "#efeadd" : "#c7c0b0";
    rPolygon(mitt - wN - kN, yN, mitt - wN, yN, mitt - wF, yF, mitt - wF - kF, yF);
    rPolygon(mitt + wN + kN, yN, mitt + wN, yN, mitt + wF, yF, mitt + wF + kF, yF);

    // vägbana
    c.fillStyle = ljus ? "#9b9b95" : "#94948e";
    rPolygon(mitt - wN, yN, mitt + wN, yN, mitt + wF, yF, mitt - wF, yF);

    // streckade körfältslinjer
    if (ljus){
      c.fillStyle = "#efeadd";
      for (let k = 1; k < R_FALT; k++){
        const u = k / R_FALT * 2 - 1;
        const lN = Math.max(wN / 30, 0.4), lF = Math.max(wF / 30, 0.4);
        rPolygon(mitt + wN * u - lN, yN, mitt + wN * u + lN, yN,
                 mitt + wF * u + lF, yF, mitt + wF * u - lF, yF);
      }
    }

    // vägräcke: små stolpar som rusar förbi och ger fart åt bilden
    if (i % 2 === 0 && wN > 6){
      const stolpH = wN * 0.14, stolpB = Math.max(wN * 0.022, 0.6);
      c.fillStyle = "#d8d3c6";
      c.fillRect(mitt - wN - kN - stolpB, yN - stolpH, stolpB * 2, stolpH);
      c.fillRect(mitt + wN + kN - stolpB, yN - stolpH, stolpB * 2, stolpH);
    }
  }
}

function rPolygon(x1, y1, x2, y2, x3, y3, x4, y4){
  const c = rCtx;
  c.beginPath();
  c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4);
  c.closePath(); c.fill();
}

/* ljus dis vid horisonten — binder ihop berg, träd och väg */
function rRitaDis(){
  const c = rCtx;
  const g = c.createLinearGradient(0, R_HORISONT - 26, 0, R_HORISONT + 64);
  g.addColorStop(0,    "rgba(206,231,243,0.7)");
  g.addColorStop(0.45, "rgba(206,231,243,0.32)");
  g.addColorStop(1,    "rgba(206,231,243,0)");
  c.fillStyle = g;
  c.fillRect(0, R_HORISONT - 26, R_BRED, 90);
}

/* ---------- träd och buskar ---------- */
function rRitaNatur(n){
  const c = rCtx;
  const z = n.z - rPos;
  const w = rVagHalvaVid(z);
  const br = n.s * w;
  const x = rXVid(z, n.offset);
  const y = rYVid(z);
  if (br < 2.2 || x < -220 || x > R_BRED + 220) return;

  if (n.typ === "buske"){
    c.fillStyle = "#6fae5c";
    c.beginPath(); c.ellipse(x, y - br * 0.4, br * 0.9, br * 0.55, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#7fbd69";
    c.beginPath(); c.ellipse(x - br * 0.3, y - br * 0.6, br * 0.5, br * 0.35, 0, 0, Math.PI * 2); c.fill();
  } else {
    const h = br * 2.6;
    c.fillStyle = "rgba(60,80,50,0.18)";
    c.beginPath(); c.ellipse(x + br * 0.3, y, br * 0.9, br * 0.22, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#8a6440";
    c.fillRect(x - br * 0.12, y - h * 0.42, br * 0.24, h * 0.42);
    c.fillStyle = "#5f9b4e";
    c.beginPath(); c.arc(x, y - h * 0.62, br * 0.82, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#6fae5c";
    c.beginPath(); c.arc(x - br * 0.28, y - h * 0.78, br * 0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#7fbd69";
    c.beginPath(); c.arc(x + br * 0.3, y - h * 0.72, br * 0.45, 0, Math.PI * 2); c.fill();
  }
}

/* ---------- skyltporten med svaren ---------- */
function rRitaPort(){
  const c = rCtx;
  const z = rPort.z - rPos;
  const w = rVagHalvaVid(z);
  const y = rYVid(z);
  if (w < 2) return;

  rPort.alternativ.forEach((alt, i) => {
    const mitt   = rXVid(z, rFaltMitt(i));
    const tavlaB = w * 0.6;
    const tavlaH = tavlaB * 0.95;
    const stolpH = w * 1.0;
    const topp   = y - stolpH - tavlaH;

    // stolpar
    c.fillStyle = "#8a6440";
    const sb = Math.max(tavlaB * 0.04, 0.7);
    c.fillRect(mitt - tavlaB * 0.3 - sb, topp + tavlaH, sb * 2, stolpH);
    c.fillRect(mitt + tavlaB * 0.3 - sb, topp + tavlaH, sb * 2, stolpH);

    // skylttavla
    c.fillStyle = "#f6ead1";
    c.strokeStyle = "#c08a2b";
    c.lineWidth = Math.max(tavlaB * 0.035, 1);
    rRundadRuta(mitt - tavlaB / 2, topp, tavlaB, tavlaH, tavlaB * 0.09);
    c.fill(); c.stroke();

    // text — bara när skylten hunnit bli läsbar
    const platsB = tavlaB * 0.88;
    const platsH = tavlaH * 0.86;
    const maxPx  = tavlaH * 0.38;
    let px = maxPx;
    let rader = rBrytText(alt.text, platsB, px);

    // tre rader får inte plats med full textstorlek — krymp tills de gör det
    for (let pass = 0; pass < 3; pass++){
      const passar = Math.min(maxPx, platsH / (rader.length * 1.18));
      if (Math.abs(passar - px) < 0.15) break;
      px = passar;
      rader = rBrytText(alt.text, platsB, px);
    }
    if (px < 6) return;

    // ett långt ord som "Breitenfeld" går inte att bryta — krymp i sidled också
    let bredast = 0;
    rader.forEach(rad => { bredast = Math.max(bredast, c.measureText(rad).width); });
    if (bredast > platsB) px *= platsB / bredast;

    c.fillStyle = "#3a2c1c";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold " + px.toFixed(1) + "px Segoe UI, system-ui, sans-serif";
    const radh = px * 1.18;
    rader.forEach((rad, j) => {
      c.fillText(rad, mitt, topp + tavlaH / 2 - (rader.length - 1) * radh / 2 + j * radh);
    });
  });
}

/* ---------- bilarna ----------
   Samma form ritas för spelaren och för trafiken, bara olika stor,
   så en bil långt bort ser ut som samma bil fast mindre. */
function rRitaFordon(x, markY, b, farg, mork, lut){
  const c = rCtx;
  const h = b * 0.82;

  c.save();
  c.translate(x, markY);
  if (lut) c.rotate(lut);

  // skugga på asfalten
  c.fillStyle = "rgba(40,50,35,0.28)";
  c.beginPath(); c.ellipse(0, -b * 0.03, b * 0.56, b * 0.12, 0, 0, Math.PI * 2); c.fill();

  // bakhjul
  c.fillStyle = "#2f2f2f";
  rRundadRuta(-b * 0.52, -h * 0.46, b * 0.17, h * 0.44, b * 0.04); c.fill();
  rRundadRuta( b * 0.35, -h * 0.46, b * 0.17, h * 0.44, b * 0.04); c.fill();

  // underrede: lite smalare upptill, det ger djup åt formen
  const kropp = c.createLinearGradient(-b * 0.5, 0, b * 0.5, 0);
  kropp.addColorStop(0,    mork);
  kropp.addColorStop(0.28, farg);
  kropp.addColorStop(0.72, farg);
  kropp.addColorStop(1,    mork);
  c.fillStyle = kropp;
  rPolyRund([
    [-b * 0.5,  -h * 0.1], [ b * 0.5,  -h * 0.1],
    [ b * 0.45, -h * 0.62], [-b * 0.45, -h * 0.62],
  ], b * 0.09);
  c.fill();

  // tak och bakruta
  c.fillStyle = kropp;
  rPolyRund([
    [-b * 0.43, -h * 0.58], [ b * 0.43, -h * 0.58],
    [ b * 0.33, -h * 1.02], [-b * 0.33, -h * 1.02],
  ], b * 0.08);
  c.fill();

  // takets ljusa ovansida
  c.fillStyle = "rgba(255,255,255,0.22)";
  rPolyRund([
    [-b * 0.33, -h * 1.02], [ b * 0.33, -h * 1.02],
    [ b * 0.3,  -h * 0.94], [-b * 0.3,  -h * 0.94],
  ], b * 0.03);
  c.fill();

  // bakrutan
  c.fillStyle = "#b6d6e6";
  rPolyRund([
    [-b * 0.33, -h * 0.66], [ b * 0.33, -h * 0.66],
    [ b * 0.27, -h * 0.96], [-b * 0.27, -h * 0.96],
  ], b * 0.05);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.35)";
  rPolyRund([
    [-b * 0.3, -h * 0.9], [-b * 0.05, -h * 0.9],
    [-b * 0.12, -h * 0.68], [-b * 0.28, -h * 0.68],
  ], b * 0.03);
  c.fill();

  // stötfångare, lyktor och skylt
  c.fillStyle = "rgba(0,0,0,0.22)";
  rRundadRuta(-b * 0.48, -h * 0.17, b * 0.96, h * 0.1, b * 0.03); c.fill();
  c.fillStyle = "#ffcf72";
  rRundadRuta(-b * 0.46, -h * 0.42, b * 0.2, h * 0.14, b * 0.03); c.fill();
  rRundadRuta( b * 0.26, -h * 0.42, b * 0.2, h * 0.14, b * 0.03); c.fill();
  if (b > 40){
    c.fillStyle = "#efeadd";
    rRundadRuta(-b * 0.11, -h * 0.38, b * 0.22, h * 0.1, b * 0.02); c.fill();
  }

  c.restore();
}

function rRitaTrafik(bil){
  const z = bil.z - rPos;
  const w = rVagHalvaVid(z);
  const b = w * 0.4;
  if (b < 2) return;
  rRitaFordon(rXVid(z, bil.x), rYVid(z), b, bil.farg, bil.mork, 0);
}

function rRitaBil(){
  const x = R_BRED / 2 + rBilX * R_BIL_HALVA;
  const skak = Math.sin(rPos / 260) * (rFart / R_MAX_FART) * 1.4;
  const blinkar = rKrockBlink > 0 && Math.floor(rKrockBlink * 14) % 2 === 0;
  rRitaFordon(x, R_BIL_Y + skak, R_BIL_B,
    blinkar ? "#e8e2d6" : "#c4482f",
    blinkar ? "#b5afa2" : "#8f3220",
    rLutning);
}

/* ---------- former ---------- */
function rRundadRuta(x, y, b, h, r){
  const c = rCtx;
  r = Math.max(Math.min(r, b / 2, h / 2), 0);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + b, y,     x + b, y + h, r);
  c.arcTo(x + b, y + h, x,     y + h, r);
  c.arcTo(x,     y + h, x,     y,     r);
  c.arcTo(x,     y,     x + b, y,     r);
  c.closePath();
}

/* polygon med rundade hörn — används till bilens trapetsformer */
function rPolyRund(p, r){
  const c = rCtx;
  c.beginPath();
  for (let i = 0; i < p.length; i++){
    const fore  = p[(i - 1 + p.length) % p.length];
    const nu    = p[i];
    const efter = p[(i + 1) % p.length];
    if (i === 0) c.moveTo((fore[0] + nu[0]) / 2, (fore[1] + nu[1]) / 2);
    c.arcTo(nu[0], nu[1], (nu[0] + efter[0]) / 2, (nu[1] + efter[1]) / 2, r);
  }
  c.closePath();
}

/* dela upp en text på flera rader så den får plats på skylten */
function rBrytText(text, maxBredd, px){
  const c = rCtx;
  c.font = "bold " + px.toFixed(1) + "px Segoe UI, system-ui, sans-serif";
  const ord = text.split(" ");
  const rader = [];
  let rad = "";
  ord.forEach(o => {
    const test = rad ? rad + " " + o : o;
    if (c.measureText(test).width > maxBredd && rad){ rader.push(rad); rad = o; }
    else rad = test;
  });
  if (rad) rader.push(rad);
  return rader.slice(0, 3);
}

/* ---------- slut ---------- */
function rSlut(){
  rLage = "slut";
  if (rLoopId){ cancelAnimationFrame(rLoopId); rLoopId = null; }
  visaResultat({
    spel: "race",
    namn: "Kungaracet",
    rubrik: (!rLugnt && rLiv <= 0) ? "💥 Du körde av vägen!" : "🏁 Loppet är kört!",
    poang: rPoang,
    ratt: rIndex - rMissade.length,
    totalt: rIndex,
    missade: rMissade,
    spelaIgen: () => startaRace(blanda(valjPoolRace()).slice(0, R_ANTAL)),
  });
}
