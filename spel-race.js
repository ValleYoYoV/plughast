/* ===========================================================
   SPEL 2 — KUNGARACET (äkta 3D)

   En liten 3D-motor: allt i världen är lådor med riktiga hörn i
   meter, som projiceras genom en kamera och ritas bakifrån och
   fram. Därför ser man sidorna på bilarna när man kör om dem.

   Världen mäts i METER. z = framåt, x = i sidled, y = uppåt.
   =========================================================== */

/* ---------- vägen och världen ---------- */
const R_FALT     = 3;
const R_FALT_B   = 3.9;                        // körfältsbredd (lite bredare än verkligt, ger plats åt större skyltar)
const R_VAG_H    = R_FALT * R_FALT_B / 2;      // halv vägbredd, 5.4 m
const R_SYN      = 420;                        // så långt man ser
const R_ANTAL    = 15;                         // frågor per omgång
const R_PORT_AVST = 200;                       // skylten sätts 200 m fram

const R_START_FART = 28;     // m/s = 101 km/h
const R_FART_UPP   = 2.6;
const R_MAX_FART   = 44;     // 158 km/h

const R_TRAFIK_MAX = 1;      // en trafikbil i taget pa vagen
const R_TRAFIK_FRI = 32;     // meter fritt runt skylten
const R_OMKORNING  = 25;
const R_OSARBAR    = 2;      // sekunder utan risk efter en krock
const R_TRAFIK_LUCKA = 35;   // meter mellan två trafikbilar, så aldrig fler än ett körfält är upptaget

/* ---------- kameran ---------- */
const R_KAM_BAK  = 13;       // kameran ligger så här långt bakom bilen
const R_KAM_H    = 5.2;      // och så här högt över vägen — brant nedåtvinkel
const R_KAM_FOLJ = 0.65;     // hur mycket kameran följer med i sidled
const R_FOV      = 54;       // vågrätt synfält — smalare zoomar in och gör skyltarna läsbara längre bort

let rB = 960, rH = 540;      // canvasens pixelstorlek (ändras i helskärm)
let rF = 1, rHorY = 1;       // brännvidd och horisontens y
let rKamX = 0, rKamY = R_KAM_H, rKamZ = 0;

/* ---------- speltillstånd ---------- */
let rCanvas = null, rCtx = null;
let rOmgang = [], rIndex = 0, rPoang = 0, rStreak = 0, rLiv = 3;
let rMissade = [], rLugnt = false;
let rLage = "kor";           // "kor" | "facit" | "slut"
let rFart = R_START_FART, rMeter = 0;
let rPos = 0;                // bilens plats längs vägen, i meter
let rBilFalt = 1, rBilX = 0; // målfält och faktisk x i meter
let rLutning = 0;
let rPort = null;            // { z, alternativ:[{text,ratt}] }
let rTrafik = [], rNatur = [], rNastaBil = 0;
let rOsarbar = 0, rSkakning = 0, rKrockar = 0;
let rSistTid = 0, rLoopId = null;
let rSistaTextPx = 0;        // textstorleken på senast ritade skylt, i bildpunkter

function rFaltX(i){ return (i - (R_FALT - 1) / 2) * R_FALT_B; }
function rLerp(a, b, t){ return a + (b - a) * t; }
function rKlamp(v, lo, hi){ return v < lo ? lo : v > hi ? hi : v; }

/* ===========================================================
   3D-MOTORN
   =========================================================== */

function rSattStorlek(b, h){
  rB = Math.max(320, Math.round(b));
  rH = Math.max(200, Math.round(h));
  rF = (rB / 2) / Math.tan(R_FOV / 2 * Math.PI / 180);
  rHorY = rH * 0.13;         // horisonten högt upp: mest väg, lite himmel
}

/* mät upp canvasen efter hur stor den faktiskt är på skärmen */
function rMatCanvas(){
  if (!rCanvas) return;
  const dpr = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, 2);
  const cb = rCanvas.clientWidth  || 0;
  const ch = rCanvas.clientHeight || 0;
  const b = cb > 0 ? Math.round(cb * dpr) : 960;
  const h = ch > 0 ? Math.round(ch * dpr) : 540;
  if (rCanvas.width !== b || rCanvas.height !== h){
    rCanvas.width = b;
    rCanvas.height = h;
  }
  rSattStorlek(b, h);
}

/* en punkt i världen -> en punkt på skärmen */
function rProj(x, y, z){
  const dz = z - rKamZ;
  if (dz <= 0.3) return null;
  const s = rF / dz;
  return { x: rB / 2 + (x - rKamX) * s, y: rHorY - (y - rKamY) * s };
}

/* färg gånger ljusstyrka, med minne så det inte räknas om varje bildruta */
const rFargMinne = new Map();
function rSkugga(hex, k){
  const nyckel = hex + k;
  let v = rFargMinne.get(nyckel);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  const b = Math.min(255, Math.round((n & 255) * k));
  v = "rgb(" + r + "," + g + "," + b + ")";
  rFargMinne.set(nyckel, v);
  return v;
}

/* En yta: klipps mot närplanet så att saker man kör förbi inte
   slår knut på sig själva när de passerar kameran. */
function rYta(punkter, farg, ljus){
  const c = rCtx;
  const nara = rKamZ + 0.6;
  const kvar = [];
  for (let i = 0; i < punkter.length; i++){
    const a = punkter[i], b = punkter[(i + 1) % punkter.length];
    const da = a[2] - nara, db = b[2] - nara;
    if (da >= 0) kvar.push(a);
    if ((da >= 0) !== (db >= 0)){
      const t = da / (da - db);
      kvar.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  if (kvar.length < 3) return;

  c.beginPath();
  for (let i = 0; i < kvar.length; i++){
    const p = rProj(kvar[i][0], kvar[i][1], kvar[i][2]);
    if (!p) return;
    if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
  }
  c.closePath();
  c.fillStyle = ljus === 1 ? farg : rSkugga(farg, ljus);
  c.fill();
}

/* Nattljus. Allt är mörkt utom det strålkastarna når, och de når
   bara en bit framåt i den egna körriktningen. Värdet rundas till
   tjugondelar så färgminnet inte svämmar över. */
function rNattljus(l){
  if (l.lys) return 1;
  if (l.egen) return 0.8;                       // egna bilen, upplyst av stan
  let k = 0.44;
  const dz = l.z - rPos;
  if (dz > 0 && dz < 62 && Math.abs(l.x - rBilX) < 9.5){
    k += 0.52 * (1 - dz / 62);
  }
  return Math.round(k * 20) / 20;
}

/* En låda. Bara de sidor kameran faktiskt kan se ritas, och
   eftersom en låda är konvex kan de aldrig skymma varandra. */
function rRitaLada(l){
  const x0 = l.x - l.bx, x1 = l.x + l.bx;
  const y0 = l.y - l.by, y1 = l.y + l.by;
  const z0 = l.z - l.bz, z1 = l.z + l.bz;
  if (z1 < rKamZ + 0.6) return;

  // en lysande yta (lykta, reflexskylt) tar ingen skuggning alls
  const n = rNattljus(l);
  const t = 1.14 * n, sx = 0.82 * n, sv = 0.7 * n, f1 = 0.95 * n, f2 = 0.88 * n;
  if (rKamY > y1) rYta([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]], l.f, t);
  if (rKamX > x1) rYta([[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]], l.f, sx);
  if (rKamX < x0) rYta([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]], l.f, sv);
  if (rKamZ < z0) rYta([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]], l.f, f1);
  if (rKamZ > z1) rYta([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], l.f, f2);
}

let rLador = [];
let rByggerEgen = false;     // sant medan spelarens egen bil byggs
function rLada(x, y, z, bx, by, bz, f, extra){
  const l = { x, y, z, bx, by, bz, f };
  if (rByggerEgen) l.egen = 1;
  if (extra) Object.assign(l, extra);
  rLador.push(l);
}

/* ===========================================================
   MODELLER
   =========================================================== */

/* en bil byggd av lådor: kaross, kupé med rutor, fyra hjul och lyktor */
const R_RUTA = "#5d7585";   // rutor speglar natthimlen
function rModellBil(cx, cz, farg, mork){
  rLada(cx, 0.78, cz,        0.9,  0.38, 2.2,  farg);         // kaross
  rLada(cx, 0.42, cz,        0.92, 0.1,  2.1,  mork);         // kjol i skuggan
  rLada(cx, 1.3,  cz + 0.15, 0.8,  0.32, 1.2,  farg);         // kupé
  rLada(cx, 1.63, cz + 0.15, 0.74, 0.03, 1.1,  mork);         // tak

  // rutor: tunna plattor utanpå kupén
  rLada(cx, 1.33, cz - 1.07, 0.62, 0.22, 0.03, R_RUTA);       // bakruta
  rLada(cx - 0.82, 1.33, cz + 0.2, 0.03, 0.2, 0.75, R_RUTA);  // sidorutor
  rLada(cx + 0.82, 1.33, cz + 0.2, 0.03, 0.2, 0.75, R_RUTA);

  const hjul = "#262626";
  rLada(cx - 0.88, 0.33, cz - 1.45, 0.12, 0.33, 0.36, hjul);
  rLada(cx + 0.88, 0.33, cz - 1.45, 0.12, 0.33, 0.36, hjul);
  rLada(cx - 0.88, 0.33, cz + 1.45, 0.12, 0.33, 0.36, hjul);
  rLada(cx + 0.88, 0.33, cz + 1.45, 0.12, 0.33, 0.36, hjul);

  rLada(cx - 0.62, 0.85, cz - 2.24, 0.24, 0.13, 0.03, "#ff4530", { lys: 1 });  // baklyktor
  rLada(cx + 0.62, 0.85, cz - 2.24, 0.24, 0.13, 0.03, "#ff4530", { lys: 1 });
  rLada(cx, 0.52, cz - 2.23, 0.3, 0.09, 0.03, "#d9d4c6");                      // nummerskylt
  rLada(cx - 0.62, 0.8, cz + 2.24, 0.24, 0.13, 0.03, "#fff3cf", { lys: 1 });   // strålkastare
  rLada(cx + 0.62, 0.8, cz + 2.24, 0.24, 0.13, 0.03, "#fff3cf", { lys: 1 });
}

/* ett träd: stam och två klossar krona */
function rModellTrad(tx, tz, s){
  rLada(tx, 0.9 * s, tz, 0.17 * s, 0.9 * s, 0.17 * s, "#2b2320");
  rLada(tx, 2.6 * s, tz, 1.3 * s,  1.0 * s, 1.3 * s,  "#24392a");
  rLada(tx, 3.7 * s, tz, 0.85 * s, 0.6 * s, 0.85 * s, "#2c4531");
}

/* skyltportalen: en balk tvärs över vägen med tavlorna hängande
   under, och stolpar bara i vägrenen — som en riktig vägportal */
function rModellPort(){
  const z = rPort.z;
  const balkY = 5.6, tavlaB = 1.85, tavlaH = 1.45, tavlaY = 3.75;
  const stolpX = R_VAG_H + 0.7;

  rLada(-stolpX, balkY / 2, z, 0.16, balkY / 2, 0.16, "#4c4a46");
  rLada( stolpX, balkY / 2, z, 0.16, balkY / 2, 0.16, "#4c4a46");
  rLada(0, balkY, z, stolpX + 0.16, 0.18, 0.14, "#56534e");

  rPort.alternativ.forEach((alt, i) => {
    const cx = rFaltX(i);
    // tavlorna är reflexskyltar: de lyser upp i strålkastarljuset
    rLada(cx, tavlaY, z, tavlaB, tavlaH, 0.07, "#f3ead3",
      { lys: 1, text: alt.text, tx: cx, ty: tavlaY, tz: z - 0.08, tb: tavlaB, th: tavlaH });
  });
}

/* ===========================================================
   SPELET
   =========================================================== */

function startaRace(fragor){
  rCanvas = $("r-canvas");
  rCtx = rCanvas.getContext ? rCanvas.getContext("2d") : null;
  rMatCanvas();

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
  rBilX    = rFaltX(1);
  rLutning = 0;
  rOsarbar = 0;
  rSkakning = 0;
  rKrockar = 0;
  rLage    = "kor";

  rNaturStart();
  rTrafik = [];
  rNastaBil = 0.8;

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

  const ratt = f.s[f.r];
  const ovriga = blanda(f.s.filter((x, i) => i !== f.r && x.length <= MAX_SKYLT)).slice(0, R_FALT - 1);
  const alternativ = blanda([{ text: ratt, ratt: true }].concat(
    ovriga.map(t => ({ text: t, ratt: false }))
  ));

  rPort = { z: rPos + R_PORT_AVST, alternativ };
  rTrafikFlyttaUndan();

  // körfältstavlan: samma text som på skyltarna, men alltid läsbar
  const pilar = ["◀ Vänster", "▲ Mitten", "▶ Höger"];
  $("r-falttavla").innerHTML = alternativ.map((a, i) =>
    `<div class="faltval"><span class="faltpil">${pilar[i]}</span><b>${a.text}</b></div>`).join("");
  rSistFalt = -1;

  $("r-raknare").textContent = `Fråga ${rIndex + 1} av ${rOmgang.length}`;
  $("r-kalla").classList.toggle("gomd", !f.n);
  $("r-fragetext").textContent = f.f;
  $("r-facit").innerHTML = "";
  $("r-facit").className = "gomd";
  $("r-vidare").classList.add("gomd");
  rLage = "kor";
  rHud();
}

function rLoop(ts){
  const dt = rSistTid ? Math.min((ts - rSistTid) / 1000, 0.05) : 0;
  rSistTid = ts;

  if (rLage === "kor" && dt > 0){
    rPos += rFart * dt;
    rMeter += rFart * dt;
    if (rOsarbar > 0) rOsarbar -= dt;
    if (rSkakning > 0) rSkakning = Math.max(0, rSkakning - dt * 2.2);

    const mal = rFaltX(rBilFalt);
    rBilX += (mal - rBilX) * Math.min(dt * 6, 1);
    rLutning = rLerp(rLutning, rKlamp((mal - rBilX) * 0.09, -0.1, 0.1), Math.min(dt * 8, 1));

    rNaturSteg();
    rTrafikSteg(dt);

    if (rLage === "kor" && rPort && rPort.z - rPos <= 0) rPassera();
    rHud();
  }

  // kameran ligger bakom bilen och följer med en bit i sidled
  rKamZ = rPos - R_KAM_BAK;
  rKamY = R_KAM_H + (rSkakning > 0 ? Math.sin(rSkakning * 48) * rSkakning * 0.35 : 0);
  rKamX = rLerp(rKamX, rBilX * R_KAM_FOLJ, dt ? Math.min(dt * 5, 1) : 1);

  rRita();
  if (rLage !== "slut") rLoopId = requestAnimationFrame(rLoop);
}

function rPassera(){
  const f = rOmgang[rIndex];
  let falt = 0, bast = 1e9;
  for (let i = 0; i < R_FALT; i++){
    const d = Math.abs(rFaltX(i) - rBilX);
    if (d < bast){ bast = d; falt = i; }
  }
  const valt = rPort.alternativ[falt];
  const korrekt = valt && valt.ratt;

  rLage = "facit";
  const facit = $("r-facit");

  if (korrekt){
    rStreak++;
    const multi  = rStreak >= 10 ? 4 : rStreak >= 6 ? 3 : rStreak >= 3 ? 2 : 1;
    const vunnet = (100 + Math.round(rFart)) * multi;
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

let rSistFalt = -1;
/* Poäng, fart, sträcka och liv ritas numera direkt i bilden
   (rRitaMatare). Här blir det bara körfältstavlan kvar. */
function rHud(){
  if (rBilFalt === rSistFalt) return;
  rSistFalt = rBilFalt;
  const t = $("r-falttavla");
  for (let i = 0; i < t.children.length; i++) t.children[i].classList.toggle("har", i === rBilFalt);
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
  const x = (klientX - ruta.left) / ruta.width * rB;
  let bast = 1, bastD = 1e9;
  for (let i = 0; i < R_FALT; i++){
    const p = rProj(rFaltX(i), 0, rPos);
    if (!p) continue;
    const d = Math.abs(p.x - x);
    if (d < bastD){ bastD = d; bast = i; }
  }
  rBilFalt = bast;
}

/* ---------- helskärm ---------- */
function rHelskarm(){
  const vy = $("vy-race");
  if (document.fullscreenElement) document.exitFullscreen();
  else if (vy.requestFullscreen) vy.requestFullscreen().catch(() => {});
}

/* ---------- träd längs vägen ---------- */
function rNyttTrad(z){
  return {
    z: z,
    x: (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 17),
    s: 0.8 + Math.random() * 0.7,
  };
}
function rNaturStart(){
  rNatur = [];
  for (let i = 0; i < 26; i++) rNatur.push(rNyttTrad(rPos + Math.random() * R_SYN));
}
function rNaturSteg(){
  for (let i = 0; i < rNatur.length; i++){
    if (rNatur[i].z < rKamZ + 2) rNatur[i] = rNyttTrad(rPos + R_SYN - Math.random() * 40);
  }
}

/* ---------- trafiken ----------
   Ingen trafikbil får vara nära skylten när spelaren kommer dit.
   Då blir ingen blockerad, och bilarnas körning avslöjar inget
   om vilket körfält som är rätt. */
function rIVagen(z, fart){
  if (!rPort) return false;
  const tid = (rPort.z - rPos) / rFart;
  if (tid <= 0) return false;
  return Math.abs(z + fart * tid - rPort.z) < R_TRAFIK_FRI;
}

const R_TRAFIKFARGER = [
  ["#4a7fb5", "#2f527a"], ["#d8b43f", "#9c7f2b"], ["#5e9e5a", "#3f6e3c"],
  ["#dcd7cb", "#a9a496"], ["#7b6aa8", "#54487a"], ["#cf7140", "#95502c"],
];

/* två bilar bredvid varandra skulle kunna stänga av två körfält på en
   gång — håll alltid luft mellan dem så det finns en väg förbi */
function rTrangt(z){
  return rTrafik.some(b => Math.abs(b.z - z) < R_TRAFIK_LUCKA);
}

function rNyTrafikbil(){
  const falt = Math.floor(Math.random() * R_FALT);
  const fart = 7 + Math.random() * 8;          // 25–54 km/h, en långtradare i uppförsbacke
  let z = rPos + 110 + Math.random() * 80;
  for (let n = 0; n < 5 && (rIVagen(z, fart) || rTrangt(z)); n++) z += 45;
  if (rIVagen(z, fart) || rTrangt(z)) return null;
  const f = R_TRAFIKFARGER[Math.floor(Math.random() * R_TRAFIKFARGER.length)];
  return { z, falt, fart, x: rFaltX(falt), farg: f[0], mork: f[1], passerad: false };
}

function rTrafikSteg(dt){
  for (let i = rTrafik.length - 1; i >= 0; i--){
    const b = rTrafik[i];
    b.z += b.fart * dt;

    // krock: samma körfält och överlappande i längdled
    if (rOsarbar <= 0 && Math.abs(b.x - rBilX) < 1.8 && Math.abs(b.z - rPos) < 4.4){
      rTrafik.splice(i, 1);
      rKrock();
      if (rLage === "slut") return;
      continue;
    }

    if (!b.passerad && b.z < rPos){
      b.passerad = true;
      rPoang += R_OMKORNING;
      flygPoang("+" + R_OMKORNING, true);
    }
    if (b.z < rKamZ - 14) rTrafik.splice(i, 1);
  }

  rNastaBil -= dt;
  if (rNastaBil <= 0 && rTrafik.length < R_TRAFIK_MAX){
    rNastaBil = 1.5 + Math.random() * 1.8;
    const ny = rNyTrafikbil();
    if (ny) rTrafik.push(ny);
  }
}

function rTrafikFlyttaUndan(){
  rTrafik.forEach(b => {
    for (let n = 0; n < 6 && rIVagen(b.z, b.fart); n++) b.z += R_TRAFIK_FRI * 1.5;
  });
}

function rKrock(){
  rKrockar++;
  rFart = R_START_FART;
  rStreak = 0;
  rSkakning = 1;
  rOsarbar = R_OSARBAR;
  if (!rLugnt) rLiv--;
  flygPoang("💥 KROCK!", false);
  rHud();
  if (!rLugnt && rLiv <= 0) rSlut();
}

/* ===========================================================
   RITNING
   =========================================================== */

function rRita(){
  const c = rCtx;
  if (!c) return;   // jsdom utan canvas - spelet funkar, det syns bara inte

  rMatCanvas();
  rRitaNatthimmel();
  rRitaVag();
  rStralkastare();

  // allt som star i varlden samlas som lador och ritas bakifran och fram
  rLador = [];
  rNatur.forEach(t => { if (t.z - rKamZ < 220) rModellTrad(t.x, t.z, t.s); });
  rVagkant();
  rTrafik.forEach(b => rModellBil(b.x, b.z, b.farg, b.mork));
  if (rPort) rModellPort();
  if (!(rOsarbar > 0 && Math.floor(rOsarbar * 12) % 2 === 0)){
    rByggerEgen = true;
    rModellBil(rBilX, rPos, "#c4482f", "#8f3220");
    rByggerEgen = false;
  }

  rLador.sort((a, b) => (b.z - rKamZ) - (a.z - rKamZ));
  for (let i = 0; i < rLador.length; i++){
    rRitaLada(rLador[i]);
    if (rLador[i].text) rRitaSkyltText(rLador[i]);
  }

  if (rSkakning > 0.02) rRitaKrockblink();
  rRitaMatare();
}

/* ---------- natthimmel med stjarnor och en stad i fjarran ---------- */
let rStjarnor = null;
function rByggStjarnor(){
  rStjarnor = [];
  for (let i = 0; i < 90; i++){
    rStjarnor.push({ fx: Math.random(), fy: Math.random(),
                     r: 0.4 + Math.random() * 1.1, a: 0.25 + Math.random() * 0.6 });
  }
}

/* Stadssiluetten ritas en gang till en egen bild och klistras sedan in
   tva ganger per bildruta - annars blir det hundratals fonsterrutor att
   fylla varje gang. */
let rStad = null, rStadSk = 0, rStadBredd = 0;
function rByggStad(sk){
  const h = Math.round(230 * sk);
  let bredd = 0;
  const hus = [];
  while (bredd < 2000 * sk){
    const b = (55 + Math.random() * 120) * sk;
    hus.push({ x: bredd, b: b, h: (45 + Math.random() * 165) * sk });
    bredd += b + (5 + Math.random() * 24) * sk;
  }
  const duk = document.createElement("canvas");
  duk.width = Math.max(1, Math.round(bredd));
  duk.height = h;
  const d = duk.getContext ? duk.getContext("2d") : null;
  if (!d) return;
  hus.forEach(hu => {
    d.fillStyle = "#141a2c";
    d.fillRect(hu.x, h - hu.h, hu.b, hu.h);
    d.fillStyle = "#ffd98a";
    const steg = 15 * sk, rb = 6 * sk, rh = 8 * sk;
    for (let fy = h - hu.h + 10 * sk; fy < h - 10 * sk; fy += steg){
      for (let fx = hu.x + 8 * sk; fx < hu.x + hu.b - 10 * sk; fx += steg){
        if (Math.random() < 0.33){
          d.globalAlpha = 0.35 + Math.random() * 0.5;
          d.fillRect(fx, fy, rb, rh);
        }
      }
    }
    d.globalAlpha = 1;
  });
  rStad = duk;
  rStadSk = sk;
  rStadBredd = duk.width;
}

function rRitaNatthimmel(){
  const c = rCtx;
  const sk = rB / 960;

  // natthimmel, ljusare narmast horisonten av stadens ljus
  const g = c.createLinearGradient(0, 0, 0, rHorY + 6);
  g.addColorStop(0,    "#070b1c");
  g.addColorStop(0.55, "#121a35");
  g.addColorStop(1,    "#39405e");
  c.fillStyle = g;
  c.fillRect(0, 0, rB, rHorY + 6);

  if (!rStjarnor) rByggStjarnor();
  c.fillStyle = "#ffffff";
  rStjarnor.forEach(st => {
    const y = st.fy * rHorY;
    if (y > rHorY - 6) return;
    c.globalAlpha = st.a;
    c.fillRect(st.fx * rB, y, st.r * sk + 0.6, st.r * sk + 0.6);
  });
  c.globalAlpha = 1;

  // staden rullar forbi langsamt
  if (!rStad || Math.abs(rStadSk - sk) > 0.08) rByggStad(sk);
  if (rStad && rStadBredd > 0){
    let x = -((rPos * 0.45 * sk) % rStadBredd);
    for (; x < rB; x += rStadBredd) c.drawImage(rStad, x, rHorY + 4 - rStad.height);
  }

  // marken
  c.fillStyle = "#13161d";
  c.fillRect(0, rHorY, rB, rH - rHorY);
}

/* ---------- vagbanan i morker ---------- */
function rRitaVag(){
  const nara = rKamZ + 1.5, fjarran = rKamZ + R_SYN;

  rYta([[-R_VAG_H - 2.6, 0, fjarran], [R_VAG_H + 2.6, 0, fjarran],
        [R_VAG_H + 2.6, 0, nara],     [-R_VAG_H - 2.6, 0, nara]], "#2a2a30", 1);
  rYta([[-R_VAG_H, 0.01, fjarran], [R_VAG_H, 0.01, fjarran],
        [R_VAG_H, 0.01, nara],     [-R_VAG_H, 0.01, nara]], "#1e1e23", 1);

  [-1, 1].forEach(sida => {
    const x = sida * (R_VAG_H - 0.25);
    rYta([[x - 0.1, 0.02, fjarran], [x + 0.1, 0.02, fjarran],
          [x + 0.1, 0.02, nara],    [x - 0.1, 0.02, nara]], "#cfcabb", 1);
  });

  const start = Math.floor(nara / 12) * 12;
  for (let k = 1; k < R_FALT; k++){
    const x = -R_VAG_H + k * R_FALT_B;
    for (let z = start; z < nara + 240; z += 12){
      if (z + 3 < nara) continue;
      rYta([[x - 0.09, 0.02, z + 3], [x + 0.09, 0.02, z + 3],
            [x + 0.09, 0.02, z],     [x - 0.09, 0.02, z]], "#cfcabb", 1);
    }
  }
}

/* Stralkastarljuset: en ljuskagla malad pa asfalten framfor bilen.
   Ritas efter vagen men fore allt annat, sa bilar i ljuset syns. */
function rStralkastare(){
  const c = rCtx;
  const a = rProj(rBilX - 1.1, 0.03, rPos + 2);
  const b = rProj(rBilX + 1.1, 0.03, rPos + 2);
  const d = rProj(rBilX + 7.5, 0.03, rPos + 58);
  const e = rProj(rBilX - 7.5, 0.03, rPos + 58);
  if (!a || !b || !d || !e) return;

  const g = c.createLinearGradient(0, d.y, 0, a.y);
  g.addColorStop(0,   "rgba(255,240,200,0)");
  g.addColorStop(0.5, "rgba(255,240,200,0.07)");
  g.addColorStop(1,   "rgba(255,243,210,0.2)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y);
  c.closePath(); c.fill();
}

/* ---------- vagkanten: betongbarriar och gatlyktor ---------- */
function rVagkant(){
  const start = Math.floor((rKamZ + 2) / 8) * 8;
  for (let z = start; z < rKamZ + 150; z += 8){
    [-1, 1].forEach(sida => {
      const x = sida * (R_VAG_H + 1.5);
      rLada(x, 0.45, z + 4, 0.28, 0.45, 4, "#3b3a3c");
      rLada(x, 0.88, z + 4, 0.3,  0.03, 4, "#6a6762");
    });
  }

  // gatlyktor var fyrtionde meter, omvaxlande sida
  const l0 = Math.floor((rKamZ + 10) / 40) * 40;
  for (let z = l0; z < rKamZ + 200; z += 40){
    const sida = (Math.round(z / 40) % 2 === 0) ? -1 : 1;
    const x = sida * (R_VAG_H + 2.6);
    rLada(x, 4.2, z, 0.12, 4.2, 0.12, "#33322f");
    rLada(x - sida * 0.9, 8.3, z, 0.9, 0.08, 0.1, "#33322f");
    rLada(x - sida * 1.7, 8.15, z, 0.35, 0.12, 0.25, "#ffe7a8", { lys: 1 });
    rLjuspol(x - sida * 1.7, z, 7.5);
  }
}

/* ljuscirkel pa marken under en gatlykta */
function rLjuspol(x, z, radie){
  const c = rCtx;
  const m = rProj(x, 0.04, z);
  const kant = rProj(x + radie, 0.04, z);
  if (!m || !kant) return;
  const rx = Math.abs(kant.x - m.x);
  if (rx < 2 || m.y < rHorY) return;
  const ry = rx * 0.34;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0,   "rgba(255,226,160,0.22)");
  g.addColorStop(0.6, "rgba(255,226,160,0.08)");
  g.addColorStop(1,   "rgba(255,226,160,0)");
  c.save();
  c.translate(m.x, m.y);
  c.scale(1, ry / rx);
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill();
  c.restore();
}

/* ---------- matarna i bild, som i forlagan ---------- */
function rRitaMatare(){
  const c = rCtx;
  const sk = Math.max(rB / 960, 0.8);
  const p = 14 * sk;
  const etikett = "700 " + (11 * sk).toFixed(0) + "px Segoe UI, system-ui, sans-serif";
  const varde   = "800 " + (22 * sk).toFixed(0) + "px Segoe UI, system-ui, sans-serif";
  c.textBaseline = "top";

  c.textAlign = "left";
  c.fillStyle = "#e0ab4a"; c.font = etikett; c.fillText("POÄNG", p, p);
  c.fillStyle = "#f3ead3"; c.font = varde;   c.fillText(String(rPoang), p, p + 17 * sk);
  c.fillStyle = "#e0ab4a"; c.font = etikett; c.fillText("LIV", p, p + 54 * sk);
  c.fillStyle = rLiv <= 1 ? "#ff7a5e" : "#f3ead3";
  c.font = varde;
  c.fillText(rLugnt ? "∞" : ("♥".repeat(Math.max(rLiv, 0)) || "—"), p, p + 71 * sk);

  c.textAlign = "right";
  const hx = rB - p;
  c.fillStyle = "#e0ab4a"; c.font = etikett; c.fillText("HASTIGHET", hx, p);
  c.fillStyle = "#f3ead3"; c.font = varde;   c.fillText(Math.round(rFart * 3.6) + " km/h", hx, p + 17 * sk);
  c.fillStyle = "#e0ab4a"; c.font = etikett; c.fillText("STRÄCKA", hx, p + 54 * sk);
  c.fillStyle = "#f3ead3"; c.font = varde;   c.fillText(Math.round(rMeter) + " m", hx, p + 71 * sk);
  c.textBaseline = "alphabetic";
}

/* texten på en skyltplatta: plattan är vänd rakt mot kameran,
   så dess framsida blir en rektangel på skärmen */
function rRitaSkyltText(l){
  const c = rCtx;
  const a = rProj(l.tx - l.tb, l.ty + l.th, l.tz);
  const b = rProj(l.tx + l.tb, l.ty - l.th, l.tz);
  if (!a || !b) return;
  const bredd = b.x - a.x, hojd = b.y - a.y;
  if (bredd < 14 || hojd < 7) return;

  const platsB = bredd * 0.93, platsH = hojd * 0.88;
  const maxPx = hojd * 0.46;
  let px = maxPx;
  let rader = rBrytText(l.text, platsB, px);
  for (let pass = 0; pass < 3; pass++){
    const passar = Math.min(maxPx, platsH / (rader.length * 1.1));
    if (Math.abs(passar - px) < 0.15) break;
    px = passar;
    rader = rBrytText(l.text, platsB, px);
  }
  if (px < 5.5) return;

  let bredast = 0;
  rader.forEach(rad => { bredast = Math.max(bredast, c.measureText(rad).width); });
  if (bredast > platsB) px *= platsB / bredast;

  rSistaTextPx = px;          // sparas så testriggen kan mäta läsbarheten
  c.fillStyle = "#33281a";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold " + px.toFixed(1) + "px Segoe UI, system-ui, sans-serif";
  const radh = px * 1.1;
  const mx = a.x + bredd / 2, my = a.y + hojd / 2;
  rader.forEach((rad, j) => {
    c.fillText(rad, mx, my - (rader.length - 1) * radh / 2 + j * radh);
  });
}

function rRitaKrockblink(){
  const c = rCtx;
  c.fillStyle = "rgba(220,70,40," + (rSkakning * 0.3).toFixed(3) + ")";
  c.fillRect(0, 0, rB, rH);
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
  if (rLage === "slut") return;
  rLage = "slut";
  if (rLoopId){ cancelAnimationFrame(rLoopId); rLoopId = null; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});

  const slutkord = rKrockar > 0 && rLiv <= 0;
  visaResultat({
    spel: "race",
    namn: "Kungaracet",
    rubrik: slutkord ? "🚗💥 Totalkvaddad!"
          : (!rLugnt && rLiv <= 0) ? "💥 Du körde av vägen!"
          : "🏁 Loppet är kört!",
    poang: rPoang,
    ratt: rIndex - rMissade.length,
    totalt: rIndex,
    missade: rMissade,
    spelaIgen: () => startaRace(blanda(valjPoolRace()).slice(0, R_ANTAL)),
  });
}
