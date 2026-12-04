/* ===========================================================
   SPEL 2 — KUNGARACET
   Du kör en bil på en väg med tre körfält. Frågan står högst
   upp, svaren står på vägskyltar. Kör in i rätt fält.
   =========================================================== */

const R_BRED   = 480;   // canvasens inre storlek (skalas med css)
const R_HOJD   = 640;
const R_VAG_X  = 40;    // vägens vänsterkant
const R_VAG_B  = 400;   // vägens bredd
const R_FALT   = 3;     // antal körfält
const R_BIL_Y  = 520;   // bilens y-position (fast)
const R_ANTAL  = 15;    // frågor per omgång

const R_START_FART = 170;   // pixlar per sekund
const R_FART_UPP   = 18;    // snabbare för varje rätt
const R_MAX_FART   = 430;

let rCanvas = null, rCtx = null;
let rOmgang = [], rIndex = 0, rPoang = 0, rStreak = 0, rLiv = 3;
let rMissade = [], rLugnt = false;
let rLage = "kor";           // "kor" | "facit" | "slut"
let rFart = R_START_FART, rMeter = 0;
let rBilFalt = 1, rBilX = 0; // mållfält och faktisk x (glider mjukt)
let rPort = null;            // { y, alternativ:[{text,ratt}] }
let rRullning = 0, rSistTid = 0, rLoopId = null;
let rTrad = [];

function rFaltMitt(i){ return R_VAG_X + R_VAG_B * (i + 0.5) / R_FALT; }

/* ett träd får plats i gräset bara om kronan håller sig utanför vägkanten */
function rNyttTrad(vanster, y){
  const s = 9 + Math.random() * 4;
  return {
    cx: vanster ? 15 + Math.random() * 6 : R_BRED - 21 + Math.random() * 6,
    y: y,
    s: s,
  };
}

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
  rBilFalt = 1;
  rBilX    = rFaltMitt(1);
  rRullning = 0;
  rLage    = "kor";

  // slumpa ut träd i gräsremsorna på var sida om vägen
  rTrad = [];
  for (let i = 0; i < 14; i++) rTrad.push(rNyttTrad(i % 2 === 0, Math.random() * R_HOJD));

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

  rPort = { y: -150, alternativ };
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
    rRullning = (rRullning + rFart * dt) % 60;
    rMeter += rFart * dt / 10;

    // bilen glider mot sitt körfält
    const mal = rFaltMitt(rBilFalt);
    rBilX += (mal - rBilX) * Math.min(dt * 10, 1);

    // träden åker nedåt
    rTrad.forEach((t, i) => {
      t.y += rFart * dt;
      if (t.y > R_HOJD + 40) Object.assign(t, rNyttTrad(Math.random() < 0.5, -40));
    });

    if (rPort){
      rPort.y += rFart * dt;
      if (rPort.y >= R_BIL_Y) rPassera();
    }
    rHud();
  }

  rRita();
  if (rLage !== "slut") rLoopId = requestAnimationFrame(rLoop);
}

/* ---------- när bilen når skyltarna ---------- */
function rPassera(){
  const f = rOmgang[rIndex];
  const falt = Math.max(0, Math.min(R_FALT - 1, Math.round((rBilX - R_VAG_X) / (R_VAG_B / R_FALT) - 0.5)));
  const valt = rPort.alternativ[falt];
  const korrekt = valt && valt.ratt;

  rLage = "facit";
  const facit = $("r-facit");

  if (korrekt){
    rStreak++;
    const multi  = rStreak >= 10 ? 4 : rStreak >= 6 ? 3 : rStreak >= 3 ? 2 : 1;
    const vunnet = (100 + Math.round(rFart / 10)) * multi;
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
  $("r-fart").textContent  = Math.round(rFart / 2) + " km/h";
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
  rBilFalt = Math.max(0, Math.min(R_FALT - 1,
    Math.floor((x - R_VAG_X) / (R_VAG_B / R_FALT))));
}

/* ---------- ritning ---------- */
function rRita(){
  const c = rCtx;
  if (!c) return;   // jsdom har ingen canvas – spelet funkar ändå, det syns bara inte

  // gräs
  c.fillStyle = "#8cbd74";
  c.fillRect(0, 0, R_BRED, R_HOJD);
  c.fillStyle = "#83b56b";
  for (let y = -60 + (rRullning % 60); y < R_HOJD; y += 60) c.fillRect(0, y, R_BRED, 30);

  // väg
  c.fillStyle = "#9b9b95";
  c.fillRect(R_VAG_X, 0, R_VAG_B, R_HOJD);
  c.fillStyle = "#e9e5db";
  c.fillRect(R_VAG_X - 5, 0, 5, R_HOJD);
  c.fillRect(R_VAG_X + R_VAG_B, 0, 5, R_HOJD);

  // streckade mittlinjer
  c.fillStyle = "#efeadd";
  for (let i = 1; i < R_FALT; i++){
    const x = R_VAG_X + R_VAG_B * i / R_FALT - 2;
    for (let y = -60 + rRullning; y < R_HOJD; y += 60) c.fillRect(x, y, 4, 32);
  }

  // träd
  rTrad.forEach(t => {
    c.fillStyle = "#8a6440";
    c.fillRect(t.cx - t.s * 0.14, t.y + t.s * 0.5, t.s * 0.28, t.s * 0.9);
    c.fillStyle = "#5f9b4e";
    c.beginPath(); c.arc(t.cx, t.y, t.s, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#6fae5c";
    c.beginPath(); c.arc(t.cx - t.s * 0.22, t.y - t.s * 0.22, t.s * 0.68, 0, Math.PI * 2); c.fill();
  });

  // skyltar
  if (rPort) rRitaPort(rPort);

  // bilen
  rRitaBil(rBilX, R_BIL_Y);
}

function rRitaPort(port){
  const c = rCtx;
  const bredd = R_VAG_B / R_FALT - 14;
  const hojd  = 74;
  port.alternativ.forEach((alt, i) => {
    const mitt = rFaltMitt(i);
    const x = mitt - bredd / 2;
    const y = port.y - hojd / 2;

    // stolpar
    c.fillStyle = "#8a6440";
    c.fillRect(mitt - 16, y + hojd - 4, 5, 22);
    c.fillRect(mitt + 11, y + hojd - 4, 5, 22);

    // skylttavla
    c.fillStyle = "#f6ead1";
    c.strokeStyle = "#c08a2b";
    c.lineWidth = 3;
    rRundadRuta(x, y, bredd, hojd, 9);
    c.fill(); c.stroke();

    // text
    c.fillStyle = "#3a2c1c";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const rader = rBrytText(alt.text, bredd - 14, 15);
    const radh = 17;
    rader.forEach((rad, j) => {
      c.font = "bold 15px Segoe UI, system-ui, sans-serif";
      c.fillText(rad, mitt, y + hojd / 2 - (rader.length - 1) * radh / 2 + j * radh);
    });
  });
}

function rRitaBil(x, y){
  const c = rCtx;
  const b = 46, h = 80;
  // däck
  c.fillStyle = "#3b3b3b";
  c.fillRect(x - b / 2 - 4, y - h / 2 + 10, 7, 18);
  c.fillRect(x + b / 2 - 3, y - h / 2 + 10, 7, 18);
  c.fillRect(x - b / 2 - 4, y + h / 2 - 28, 7, 18);
  c.fillRect(x + b / 2 - 3, y + h / 2 - 28, 7, 18);
  // kaross
  c.fillStyle = "#c4482f";
  c.strokeStyle = "#8f3220";
  c.lineWidth = 3;
  rRundadRuta(x - b / 2, y - h / 2, b, h, 11);
  c.fill(); c.stroke();
  // rutor
  c.fillStyle = "#bfdcea";
  rRundadRuta(x - b / 2 + 7, y - h / 2 + 9, b - 14, 20, 5); c.fill();
  rRundadRuta(x - b / 2 + 7, y + h / 2 - 27, b - 14, 17, 5); c.fill();
  // tak
  c.fillStyle = "#d9603f";
  rRundadRuta(x - b / 2 + 6, y - 9, b - 12, 20, 5); c.fill();
}

function rRundadRuta(x, y, b, h, r){
  const c = rCtx;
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
  c.font = "bold " + px + "px Segoe UI, system-ui, sans-serif";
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
