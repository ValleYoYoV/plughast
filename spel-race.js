/* ===========================================================
   SPEL 2 — KUNGARACET (3D)
   Pseudo-3D motorväg: vägen byggs av segment i världskoordinater
   som projiceras mot en kamera, precis som i gamla arkadspel.
   Frågan står ovanför banan, svaren på skyltar i tre körfält.
   =========================================================== */

const R_BRED = 640;          // canvasens inre storlek (skalas med css)
const R_HOJD = 420;

const R_SEG_L      = 70;     // längd på ett vägsegment i världsenheter
const R_RITA       = 160;    // hur många segment som ritas framåt
const R_VAGHALVA   = 720;    // vägens halva bredd i världsenheter
const R_KAM_H      = 820;    // kamerans höjd över vägbanan
/* 80 grader i stället för vidvinkel: smalare synfält gör skyltarna
   större på avstånd, så svaren hinner bli läsbara innan porten är framme */
const R_FOV        = 80;
const R_KAM_DJUP   = 1 / Math.tan((R_FOV / 2) * Math.PI / 180);
const R_SPELARE_Z  = R_KAM_H * R_KAM_DJUP;   // bilens avstånd framför kameran
const R_BAN_SEG    = 1600;   // segment i hela banan (den loopar)

const R_FALT  = 3;
const R_ANTAL = 15;          // frågor per omgång
const R_PORT_AVST = 110 * R_SEG_L;   // hur långt bort en ny skyltport sätts

const R_START_FART = 1500;   // världsenheter per sekund
const R_FART_UPP   = 150;    // snabbare för varje rätt
const R_MAX_FART   = 3400;

/* horisonten ligger alltid mitt i bilden: en punkt oändligt långt
   bort projiceras till y = höjd/2 oavsett backar */
const R_HORISONT = R_HOJD / 2;

let rCanvas = null, rCtx = null;
let rOmgang = [], rIndex = 0, rPoang = 0, rStreak = 0, rLiv = 3;
let rMissade = [], rLugnt = false;
let rLage = "kor";           // "kor" | "facit" | "slut"
let rFart = R_START_FART, rMeter = 0;
let rPos = 0;                // kamerans plats längs banan
let rBilFalt = 1, rBilX = 0; // målfält och faktisk x i vägenheter (-1..1)
let rLutning = 0;            // bilens lutning när den byter fil
let rPort = null;            // { z, alternativ:[{text,ratt}] }
let rSegment = [], rBanLangd = 0;
let rAnkare = null;          // vägen där bilen står, för styrning och ritning
let rHimmelX = 0;            // molnens parallax
let rSistTid = 0, rLoopId = null;

/* körfältens mitt i vägenheter: -2/3, 0, 2/3 */
function rFaltMitt(i){ return (i + 0.5) / R_FALT * 2 - 1; }

/* ---------- banan ---------- */
/* Kurvor och backar är mjuka sinusvågor som tonas ut mot banans
   ändar, annars syns skarven när banan loopar runt. */
function rBanKurva(i){
  const t = rToning(i);
  return (Math.sin(i / 120) * 1.3 + Math.sin(i / 39) * 0.6) * t;
}
function rBanHojd(i){
  const t = rToning(i);
  return (Math.sin(i / 160) * 900 + Math.sin(i / 69) * 260) * t;
}
function rToning(i){
  return Math.min(1, i / 120, (R_BAN_SEG - i) / 120, 1);
}

function rByggBana(){
  rSegment = [];
  for (let i = 0; i < R_BAN_SEG; i++){
    rSegment.push({
      index: i,
      p1: { world: { y: rBanHojd(i),     z: i * R_SEG_L },       camera: {}, screen: {}, skala: 0 },
      p2: { world: { y: rBanHojd(i + 1), z: (i + 1) * R_SEG_L }, camera: {}, screen: {}, skala: 0 },
      kurva: rBanKurva(i),
      ljus: Math.floor(i / 3) % 2 === 0,
      klipp: R_HOJD,
      saker: [],
    });
  }
  rBanLangd = R_BAN_SEG * R_SEG_L;

  // träd och buskar i gräset på var sida
  for (let i = 0; i < R_BAN_SEG; i++){
    if (i % 9 === 0 || Math.random() < 0.06){
      const hoger = Math.random() < 0.5;
      const buske = Math.random() < 0.35;
      rSegment[i].saker.push({
        typ: buske ? "buske" : "trad",
        offset: (hoger ? 1 : -1) * (1.7 + Math.random() * 2.6),
        s: buske ? 0.18 + Math.random() * 0.1 : 0.3 + Math.random() * 0.22,
      });
    }
  }
}

function rSegVid(z){
  const i = Math.floor(z / R_SEG_L) % R_BAN_SEG;
  return rSegment[(i + R_BAN_SEG) % R_BAN_SEG];
}
function rLerp(a, b, t){ return a + (b - a) * t; }

/* ---------- start ---------- */
function startaRace(fragor){
  rCanvas = $("r-canvas");
  rCtx = rCanvas.getContext ? rCanvas.getContext("2d") : null;
  rCanvas.width = R_BRED;
  rCanvas.height = R_HOJD;

  if (!rSegment.length) rByggBana();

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
  rHimmelX = 0;
  rAnkare = null;
  rLage    = "kor";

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

  if (rLage === "kor"){
    rPos += rFart * dt;
    rMeter += rFart * dt / 75;
    rHimmelX += rSegVid(rPos).kurva * rFart * dt * 0.00006;

    // bilen glider mot sitt körfält, och lutar åt det hållet
    const mal = rFaltMitt(rBilFalt);
    const fore = rBilX;
    rBilX += (mal - rBilX) * Math.min(dt * 9, 1);
    rLutning = rLerp(rLutning, (rBilX - fore) / Math.max(dt, 0.001), Math.min(dt * 6, 1));

    if (rPort && rPort.z - rPos <= R_SPELARE_Z) rPassera();
    rHud();
  }

  rRita();
  if (rLage !== "slut") rLoopId = requestAnimationFrame(rLoop);
}

/* ---------- när bilen når skyltarna ---------- */
function rPassera(){
  const f = rOmgang[rIndex];
  const falt = Math.max(0, Math.min(R_FALT - 1,
    Math.round((rBilX + 1) / 2 * R_FALT - 0.5)));
  const valt = rPort.alternativ[falt];
  const korrekt = valt && valt.ratt;

  rLage = "facit";
  const facit = $("r-facit");

  if (korrekt){
    rStreak++;
    const multi  = rStreak >= 10 ? 4 : rStreak >= 6 ? 3 : rStreak >= 3 ? 2 : 1;
    const vunnet = (100 + Math.round(rFart / 150)) * multi;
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
  $("r-fart").textContent  = Math.round(rFart / 17) + " km/h";
  $("r-meter").textContent = Math.round(rMeter) + " m";
  $("r-liv").textContent   = rLugnt
    ? "∞"
    : ("❤️".repeat(Math.max(rLiv, 0)) + "🖤".repeat(Math.max(3 - rLiv, 0)));
}

/* ---------- styrning ---------- */
function rStyr(riktning){
  if (rLage !== "kor") return;
  rBilFalt = Math.max(0, Math.min(R_FALT - 1, rBilFalt + riktning));
}
function rSiktaPaX(klientX){
  if (rLage !== "kor" || !rCanvas) return;
  const ruta = rCanvas.getBoundingClientRect();
  if (!ruta.width) return;
  const x = (klientX - ruta.left) / ruta.width * R_BRED;
  // mappa mot vägen där bilen står, så det stämmer även i kurvor
  const mitt = rAnkare ? rAnkare.x : R_BRED / 2;
  const halva = rAnkare ? rAnkare.w : R_BRED / 4;
  const u = Math.max(-1, Math.min(1, (x - mitt) / halva));
  rBilFalt = Math.max(0, Math.min(R_FALT - 1,
    Math.floor((u + 1) / 2 * R_FALT)));
}

/* ---------- projektion ---------- */
function rProjicera(p, kamX, kamY, kamZ){
  p.camera.x = -kamX;
  p.camera.y = p.world.y - kamY;
  p.camera.z = p.world.z - kamZ;
  p.skala = R_KAM_DJUP / Math.max(p.camera.z, 1);
  p.screen.x = R_BRED / 2 + p.skala * p.camera.x * R_BRED / 2;
  p.screen.y = R_HOJD / 2 - p.skala * p.camera.y * R_HOJD / 2;
  p.screen.w = p.skala * R_VAGHALVA * R_BRED / 2;
}

/* ---------- ritning ---------- */
function rRita(){
  const c = rCtx;
  if (!c) return;   // jsdom har ingen canvas – spelet funkar ändå, det syns bara inte

  rRitaHimmel();

  const bas = rSegVid(rPos);
  const procent = (rPos % R_SEG_L) / R_SEG_L;
  const basY = rLerp(bas.p1.world.y, bas.p2.world.y, procent);
  const kamY = R_KAM_H + basY;

  let x = 0, dx = -(bas.kurva * procent);
  let maxY = R_HOJD;
  const bilZ = rPos + R_SPELARE_Z;   // där bilen står på banan
  rAnkare = null;

  // vägen: långt bort först, närmare sedan, med backar som skymmer
  for (let n = 0; n < R_RITA; n++){
    const seg = rSegment[(bas.index + n) % R_BAN_SEG];
    const loopad = bas.index + n >= R_BAN_SEG;
    const zOff = loopad ? rBanLangd : 0;
    seg.klipp = maxY;

    rProjicera(seg.p1, x,      kamY, rPos - zOff);
    rProjicera(seg.p2, x + dx, kamY, rPos - zOff);
    x += dx;
    dx += seg.kurva;

    seg.synlig = !(seg.p1.camera.z <= R_KAM_DJUP ||
                   seg.p2.screen.y >= seg.p1.screen.y ||
                   seg.p2.screen.y >= maxY);
    if (!seg.synlig) continue;

    rRitaSegment(seg);
    maxY = seg.p2.screen.y;

    // fäst bilen vid vägen på sitt eget z, annars blir den jättestor nära kameran
    const bz = bilZ - zOff;
    if (!rAnkare && bz >= seg.p1.world.z && bz < seg.p2.world.z){
      const t = (bz - seg.p1.world.z) / R_SEG_L;
      rAnkare = {
        x: rLerp(seg.p1.screen.x, seg.p2.screen.x, t),
        w: rLerp(seg.p1.screen.w, seg.p2.screen.w, t),
        y: rLerp(seg.p1.screen.y, seg.p2.screen.y, t),
      };
    }
  }

  // träd, buskar och skyltar: bakifrån och fram, så närmare saker hamnar överst
  for (let n = R_RITA - 1; n >= 0; n--){
    const seg = rSegment[(bas.index + n) % R_BAN_SEG];
    if (!seg.synlig) continue;
    seg.saker.forEach(s => rRitaSak(seg, s));
    if (rPort) rRitaPort(seg);
  }

  rRitaDis();
  rRitaBil();
}

/* ljus dis vid horisonten — gör att berg, träd och väg glider ihop
   i stället för att möta varandra med vassa kanter */
function rRitaDis(){
  const c = rCtx;
  const g = c.createLinearGradient(0, R_HORISONT - 26, 0, R_HORISONT + 64);
  g.addColorStop(0,   "rgba(206,231,243,0.7)");
  g.addColorStop(0.45,"rgba(206,231,243,0.32)");
  g.addColorStop(1,   "rgba(206,231,243,0)");
  c.fillStyle = g;
  c.fillRect(0, R_HORISONT - 26, R_BRED, 90);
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

  // berg i fjärran, följer kurvorna svagt
  const bx = -rHimmelX * 60;
  c.fillStyle = "#a9c6b4";
  c.beginPath();
  c.moveTo(-100, R_HORISONT + 2);
  for (let i = -1; i <= 9; i++){
    const px = bx + i * 95 - (bx % 95);
    c.lineTo(px, R_HORISONT + 2 - (28 + ((i * 37) % 5) * 9));
    c.lineTo(px + 48, R_HORISONT + 2);
  }
  c.lineTo(R_BRED + 100, R_HORISONT + 2);
  c.closePath(); c.fill();

  // moln
  c.fillStyle = "#ffffff";
  const moln = [[80, 44, 20], [250, 30, 15], [430, 55, 24], [560, 34, 17]];
  moln.forEach(([mx, my, ms], i) => {
    const px = ((mx - rHimmelX * 120 - i * 7) % (R_BRED + 160) + R_BRED + 160) % (R_BRED + 160) - 80;
    c.beginPath();
    c.arc(px, my, ms, 0, Math.PI * 2);
    c.arc(px + ms * 0.9, my + ms * 0.2, ms * 0.75, 0, Math.PI * 2);
    c.arc(px - ms * 0.9, my + ms * 0.25, ms * 0.65, 0, Math.PI * 2);
    c.fill();
  });

  // marken under horisonten, så himlen aldrig lyser igenom i en nedförsbacke
  c.fillStyle = "#83b56b";
  c.fillRect(0, R_HORISONT, R_BRED, R_HOJD - R_HORISONT);
}

/* ---------- ett vägsegment ---------- */
function rRitaSegment(seg){
  const c = rCtx;
  const p1 = seg.p1.screen, p2 = seg.p2.screen;

  // gräs
  c.fillStyle = seg.ljus ? "#8cbd74" : "#83b56b";
  c.fillRect(0, p2.y, R_BRED, p1.y - p2.y + 1);

  // kantremsor
  const k1 = p1.w / 5, k2 = p2.w / 5;
  c.fillStyle = seg.ljus ? "#efeadd" : "#c7c0b0";
  rPolygon(p1.x - p1.w - k1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - k2, p2.y);
  rPolygon(p1.x + p1.w + k1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + k2, p2.y);

  // vägbana
  c.fillStyle = seg.ljus ? "#9b9b95" : "#94948e";
  rPolygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y);

  // streckade körfältslinjer
  if (seg.ljus){
    c.fillStyle = "#efeadd";
    for (let i = 1; i < R_FALT; i++){
      const u = i / R_FALT * 2 - 1;
      const l1 = p1.w / 28, l2 = p2.w / 28;
      rPolygon(p1.x + p1.w * u - l1, p1.y, p1.x + p1.w * u + l1, p1.y,
               p2.x + p2.w * u + l2, p2.y, p2.x + p2.w * u - l2, p2.y);
    }
  }
}

function rPolygon(x1, y1, x2, y2, x3, y3, x4, y4){
  const c = rCtx;
  c.beginPath();
  c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4);
  c.closePath(); c.fill();
}

/* ---------- träd och buskar vid vägkanten ---------- */
function rRitaSak(seg, sak){
  const c = rCtx;
  const p = seg.p1.screen;
  const br = sak.s * p.w;                 // bredd i pixlar
  const x  = p.x + sak.offset * p.w;
  const y  = p.y;
  if (br < 2.2 || x < -200 || x > R_BRED + 200) return;

  c.save();
  c.beginPath(); c.rect(0, 0, R_BRED, Math.max(seg.klipp, 0)); c.clip();

  if (sak.typ === "buske"){
    c.fillStyle = "#6fae5c";
    c.beginPath(); c.ellipse(x, y - br * 0.4, br * 0.9, br * 0.55, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#7fbd69";
    c.beginPath(); c.ellipse(x - br * 0.3, y - br * 0.6, br * 0.5, br * 0.35, 0, 0, Math.PI * 2); c.fill();
  } else {
    const h = br * 2.6;
    // skugga på marken
    c.fillStyle = "rgba(60,80,50,0.18)";
    c.beginPath(); c.ellipse(x + br * 0.3, y, br * 0.9, br * 0.22, 0, 0, Math.PI * 2); c.fill();
    // stam
    c.fillStyle = "#8a6440";
    c.fillRect(x - br * 0.12, y - h * 0.42, br * 0.24, h * 0.42);
    // krona
    c.fillStyle = "#5f9b4e";
    c.beginPath(); c.arc(x, y - h * 0.62, br * 0.82, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#6fae5c";
    c.beginPath(); c.arc(x - br * 0.28, y - h * 0.78, br * 0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#7fbd69";
    c.beginPath(); c.arc(x + br * 0.3, y - h * 0.72, br * 0.45, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

/* ---------- skyltporten med svaren ---------- */
/* Porten står på ett exakt z-värde, så den glider mjukt framåt i
   stället för att hoppa mellan segment. */
function rRitaPort(seg){
  if (rPort.z < seg.p1.world.z || rPort.z >= seg.p2.world.z) return;
  const rel = rPort.z - rPos;
  if (rel <= 0) return;

  const c = rCtx;
  const t = (rPort.z - seg.p1.world.z) / R_SEG_L;
  const x = rLerp(seg.p1.screen.x, seg.p2.screen.x, t);
  const y = rLerp(seg.p1.screen.y, seg.p2.screen.y, t);
  const w = rLerp(seg.p1.screen.w, seg.p2.screen.w, t);
  if (w < 2) return;

  c.save();
  c.beginPath(); c.rect(0, 0, R_BRED, Math.max(seg.klipp, 0)); c.clip();

  rPort.alternativ.forEach((alt, i) => {
    const mitt   = x + rFaltMitt(i) * w;
    const tavlaB = w * 0.64;
    const tavlaH = tavlaB * 0.7;
    const stolpH = w * 0.52;
    const topp   = y - stolpH - tavlaH;

    // stolpar
    c.fillStyle = "#8a6440";
    const sb = Math.max(tavlaB * 0.045, 0.8);
    c.fillRect(mitt - tavlaB * 0.28 - sb, topp + tavlaH, sb * 2, stolpH);
    c.fillRect(mitt + tavlaB * 0.28 - sb, topp + tavlaH, sb * 2, stolpH);

    // skylttavla
    c.fillStyle = "#f6ead1";
    c.strokeStyle = "#c08a2b";
    c.lineWidth = Math.max(tavlaB * 0.035, 1);
    rRundadRuta(mitt - tavlaB / 2, topp, tavlaB, tavlaH, tavlaB * 0.09);
    c.fill(); c.stroke();

    // text — bara när skylten hunnit bli läsbar
    const platsB = tavlaB * 0.88;
    let px = tavlaH * 0.4;
    if (px >= 6.5){
      const rader = rBrytText(alt.text, platsB, px);
      // ett långt ord som "Breitenfeld" går inte att bryta — krymp texten i stället
      let bredast = 0;
      rader.forEach(rad => { bredast = Math.max(bredast, c.measureText(rad).width); });
      if (bredast > platsB) px *= platsB / bredast;

      c.fillStyle = "#3a2c1c";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "bold " + px.toFixed(1) + "px Segoe UI, system-ui, sans-serif";
      const radh = px * 1.15;
      rader.forEach((rad, j) => {
        c.fillText(rad, mitt, topp + tavlaH / 2 - (rader.length - 1) * radh / 2 + j * radh);
      });
    }
  });

  c.restore();
}

/* ---------- bilen, sedd bakifrån ---------- */
function rRitaBil(){
  const c = rCtx;
  const mitt  = rAnkare ? rAnkare.x : R_BRED / 2;
  const halva = rAnkare ? rAnkare.w : R_BRED / 4;
  const x = mitt + rBilX * halva * 0.9;         // 0.9 håller bilen innanför vägkanten
  const b = R_BRED * 0.155;                     // bilens bredd (fast, den är ju alltid lika nära)
  const h = b * 0.78;
  const y = R_HOJD - 14;                        // marken under bilen
  const lut = Math.max(-0.1, Math.min(0.1, rLutning * 0.05));
  const skak = Math.sin(rPos / 55) * (rFart / R_MAX_FART) * 1.6;

  c.save();
  c.translate(x, y + skak);
  c.rotate(lut);

  // skugga
  c.fillStyle = "rgba(40,50,35,0.25)";
  c.beginPath(); c.ellipse(0, 2, b * 0.62, b * 0.13, 0, 0, Math.PI * 2); c.fill();

  // däck
  c.fillStyle = "#333";
  c.fillRect(-b * 0.55, -h * 0.55, b * 0.16, h * 0.5);
  c.fillRect( b * 0.39, -h * 0.55, b * 0.16, h * 0.5);

  // kaross
  c.fillStyle = "#c4482f";
  c.strokeStyle = "#8f3220";
  c.lineWidth = Math.max(b * 0.03, 1);
  rRundadRuta(-b * 0.5, -h * 0.72, b, h * 0.72, b * 0.1);
  c.fill(); c.stroke();

  // tak och bakruta
  c.fillStyle = "#d9603f";
  rRundadRuta(-b * 0.36, -h * 1.12, b * 0.72, h * 0.46, b * 0.09);
  c.fill(); c.stroke();
  c.fillStyle = "#bfdcea";
  rRundadRuta(-b * 0.29, -h * 1.05, b * 0.58, h * 0.3, b * 0.06);
  c.fill();

  // baklyktor
  c.fillStyle = "#ffd98a";
  c.fillRect(-b * 0.44, -h * 0.5, b * 0.16, h * 0.14);
  c.fillRect( b * 0.28, -h * 0.5, b * 0.16, h * 0.14);

  c.restore();
}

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
