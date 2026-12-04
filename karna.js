/* ===========================================================
   KÄRNAN — saker alla tre spelen behöver
   (vyer, blandning, poängrekord och resultatskärmen)
   =========================================================== */

const $ = id => document.getElementById(id);

const VYER = ["start", "blixt", "race", "para", "slut"];

function visa(vy){
  VYER.forEach(v => $("vy-" + v).classList.toggle("gomd", v !== vy));
  window.scrollTo(0, 0);
}

/* blanda en lista slumpmässigt (Fisher–Yates) */
function blanda(lista){
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- vilka frågor som är med ---------- */
let valdaKat = new Set(KATEGORIER.map(k => k.id));

function lugntLage(){ return $("lugnt").checked; }
function baraAnteckningar(){ return $("baraAnt").checked; }

function valjPool(){
  const bara = baraAnteckningar();
  return FRAGOR.filter(f => valdaKat.has(f.k) && (!bara || f.n));
}

/* Kungaracet behöver korta svar som får plats på en vägskylt */
const MAX_SKYLT = 24;
function passarSkylt(f){
  return f.s[f.r].length <= MAX_SKYLT &&
         f.s.filter(x => x.length <= MAX_SKYLT).length >= 3;
}
function valjPoolRace(){ return valjPool().filter(passarSkylt); }

/* ---------- rekord (ett per spel) ---------- */
function hamtaRekord(spel){
  try {
    const v = parseInt(localStorage.getItem("stormakt_rekord_" + spel) || "0", 10);
    return isNaN(v) ? 0 : v;
  } catch (e){ return 0; }
}
function sparaRekord(spel, v){
  try { localStorage.setItem("stormakt_rekord_" + spel, String(v)); } catch (e){}
}

/* ---------- liten poängsiffra som flyger uppåt ---------- */
function flygPoang(text, bra){
  const d = document.createElement("div");
  d.className = "flygpoang" + (bra ? "" : " dalig");
  d.textContent = text;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 900);
}

/* ---------- resultatskärmen (delas av alla spel) ---------- */
let senasteMissade = [];
let senasteStart = null;

function visaResultat(o){
  // o = { spel, namn, rubrik, poang, ratt, totalt, missade, spelaIgen }
  senasteMissade = o.missade;
  senasteStart   = o.spelaIgen;

  $("slutrubrik").textContent = o.rubrik;
  $("slutpoang").textContent  = o.poang;
  $("slutfacit").textContent  = `${o.ratt} rätt av ${o.totalt} frågor · ${o.namn}`;

  const rekord = hamtaRekord(o.spel);
  if (o.poang > rekord){
    sparaRekord(o.spel, o.poang);
    $("rekordruta").innerHTML =
      `<div class="nyttrekord">🏆 Nytt rekord i ${o.namn}! Gamla var ${rekord} poäng.</div>`;
  } else {
    $("rekordruta").innerHTML =
      rekord > 0 ? `<p class="slutrad">Ditt rekord i ${o.namn} är ${rekord} poäng.</p>` : "";
  }

  if (o.missade.length === 0){
    $("misslista").innerHTML = `<p class="listrubrik">🌟 Allt rätt – du kan det här!</p>`;
    $("ovafel").classList.add("gomd");
  } else {
    $("misslista").innerHTML =
      `<h3 class="listrubrik">Plugga på de här (${o.missade.length} st):</h3>` +
      o.missade.map(m => `
        <div class="missad">
          <b>${m.fraga}</b>
          <div class="ratt-svar">✔ ${m.ratt}</div>
          <div class="forkl">${m.forkl}</div>
        </div>`).join("");
    $("ovafel").classList.remove("gomd");
  }

  visa("slut");
}
