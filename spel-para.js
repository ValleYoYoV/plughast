/* ===========================================================
   SPEL 3 — PARA IHOP
   Fem frågor till vänster, fem svar till höger – i fel ordning.
   Klicka en fråga och sedan dess svar. Klockan tickar.
   =========================================================== */

const P_PAR_PER_RUNDA = 5;
const P_RUNDOR        = 3;
const P_TID           = 75;   // sekunder för hela spelet
const P_FELSTRAFF     = 5;    // sekunder som försvinner vid fel

let pAlla = [], pRunda = 0, pPar = [], pPoang = 0, pStreak = 0;
let pMissade = [], pKlara = 0, pTotaltKlara = 0, pValdFraga = null;
let pTimer = null, pTidKvar = 0, pLugnt = false, pFelade = new Set();

function startaPara(fragor){
  pAlla    = fragor;
  pRunda   = 0;
  pPoang   = 0;
  pStreak  = 0;
  pMissade = [];
  pFelade  = new Set();
  pTotaltKlara = 0;
  pLugnt   = lugntLage();
  pTidKvar = P_TID;
  visa("para");
  pStartaRunda();
  pStartaTimer();
}

function pStartaRunda(){
  const start = pRunda * P_PAR_PER_RUNDA;
  pPar = pAlla.slice(start, start + P_PAR_PER_RUNDA);
  if (pPar.length === 0){ pSlut("🏁 Alla par klara!"); return; }

  pKlara = 0;
  pValdFraga = null;
  $("p-runda").textContent = `Runda ${pRunda + 1} av ${Math.ceil(pAlla.length / P_PAR_PER_RUNDA)}`;

  const vf = $("p-fragor"), vs = $("p-svar");
  vf.innerHTML = ""; vs.innerHTML = "";

  pPar.forEach((f, i) => {
    const b = document.createElement("button");
    b.className = "parkort fraga";
    b.dataset.i = i;
    b.innerHTML = (f.n ? '<span class="minimarke">📓</span>' : "") + pKorta(f.f, 62);
    b.onclick = () => pValjFraga(i, b);
    vf.appendChild(b);
  });

  blanda(pPar.map((f, i) => ({ f, i }))).forEach(({ f, i }) => {
    const b = document.createElement("button");
    b.className = "parkort svar";
    b.dataset.i = i;
    b.textContent = f.s[f.r];
    b.onclick = () => pValjSvar(i, b);
    vs.appendChild(b);
  });

  pHud();
}

function pKorta(text, max){
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

function pValjFraga(i, knapp){
  if (knapp.classList.contains("klar")) return;
  [...$("p-fragor").children].forEach(b => b.classList.remove("vald"));
  knapp.classList.add("vald");
  pValdFraga = i;
}

function pValjSvar(i, knapp){
  if (knapp.classList.contains("klar")) return;
  if (pValdFraga === null){ pSkaka(knapp); return; }

  const fragKnapp = [...$("p-fragor").children].find(b => +b.dataset.i === pValdFraga);
  const f = pPar[pValdFraga];

  if (i === pValdFraga){
    pStreak++;
    const multi  = pStreak >= 8 ? 3 : pStreak >= 4 ? 2 : 1;
    const vunnet = 100 * multi;
    pPoang += vunnet;
    [fragKnapp, knapp].forEach(b => {
      b.classList.remove("vald");
      b.classList.add("klar");
      b.disabled = true;
    });
    flygPoang("+" + vunnet, true);
    pKlara++;
    pTotaltKlara++;
    pValdFraga = null;
    pHud();
    if (pKlara === pPar.length){
      pRunda++;
      setTimeout(() => {
        const paSpelplanen = !document.getElementById("vy-para").classList.contains("gomd");
        if (paSpelplanen) pStartaRunda();
      }, 450);
    }
  } else {
    pStreak = 0;
    if (!pLugnt) pTidKvar = Math.max(0, pTidKvar - P_FELSTRAFF);
    if (!pFelade.has(f.f)){
      pFelade.add(f.f);
      pMissade.push({ fraga: f.f, ratt: f.s[f.r], forkl: f.o });
    }
    pSkaka(knapp);
    flygPoang(pLugnt ? "Fel" : "−" + P_FELSTRAFF + " s", false);
    pHud();
  }
}

function pSkaka(knapp){
  knapp.classList.remove("fel");
  void knapp.offsetWidth;
  knapp.classList.add("fel");
  setTimeout(() => knapp.classList.remove("fel"), 400);
}

function pStartaTimer(){
  pStoppaTimer();
  if (pLugnt){ $("p-tidsspar").style.display = "none"; return; }
  $("p-tidsspar").style.display = "block";
  pTimer = setInterval(() => {
    pTidKvar -= 0.1;
    if (pTidKvar <= 0){ pTidKvar = 0; pRitaTid(); pSlut("⏰ Tiden tog slut!"); return; }
    pRitaTid();
  }, 100);
  pRitaTid();
}
function pStoppaTimer(){ if (pTimer){ clearInterval(pTimer); pTimer = null; } }
function pRitaTid(){
  const andel = pTidKvar / P_TID;
  const f = $("p-tidsfyll");
  f.style.width = (andel * 100) + "%";
  f.className = andel < 0.25 ? "fara" : (andel < 0.5 ? "varning" : "");
  $("p-tid").textContent = Math.ceil(pTidKvar) + " s";
}

function pHud(){
  $("p-poang").textContent  = pPoang;
  $("p-streak").textContent = pStreak;
  if (pLugnt) $("p-tid").textContent = "∞";
}

function pSlut(rubrik){
  pStoppaTimer();
  const tidsbonus = pLugnt ? 0 : Math.round(pTidKvar) * 10;
  pPoang += tidsbonus;
  const totalt = pTotaltKlara;
  visaResultat({
    spel: "para",
    namn: "Para ihop",
    rubrik: rubrik + (tidsbonus ? `  (+${tidsbonus} i tidsbonus)` : ""),
    poang: pPoang,
    ratt: totalt,
    totalt: totalt + pMissade.length,
    missade: pMissade,
    spelaIgen: () => startaPara(blanda(valjPool()).slice(0, P_PAR_PER_RUNDA * P_RUNDOR)),
  });
}
