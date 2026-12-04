/* ===========================================================
   SPEL 1 — BLIXTQUIZ
   Snabba frågor på tid. 3 liv, tidsbonus och combo.
   =========================================================== */

const B_TID        = 20;   // sekunder per fråga
const B_GRUNDPOANG = 100;
const B_TIDSBONUS  = 10;   // poäng per hel sekund som är kvar
const B_ANTAL      = 20;   // frågor per omgång

let bOmgang = [], bIndex = 0, bPoang = 0, bStreak = 0, bLiv = 3;
let bMissade = [], bTimer = null, bTidKvar = 0, bSvarat = false, bLugnt = false;

function bMulti(){
  if (bStreak >= 10) return 4;
  if (bStreak >= 6)  return 3;
  if (bStreak >= 3)  return 2;
  return 1;
}

function startaBlixt(fragor){
  bOmgang  = fragor;
  bIndex   = 0;
  bPoang   = 0;
  bStreak  = 0;
  bLiv     = 3;
  bMissade = [];
  bLugnt   = lugntLage();
  visa("blixt");
  bNastaFraga();
}

function bNastaFraga(){
  if (bIndex >= bOmgang.length || (!bLugnt && bLiv <= 0)) { bSlut(); return; }

  bSvarat = false;
  const f = bOmgang[bIndex];

  $("b-raknare").textContent = `Fråga ${bIndex + 1} av ${bOmgang.length}`;
  $("b-kalla").classList.toggle("gomd", !f.n);
  $("b-fragetext").textContent = f.f;
  $("b-facit").innerHTML = "";
  $("b-nasta").classList.add("gomd");

  const alternativ = blanda(f.s.map((text, i) => ({ text, ratt: i === f.r })));
  f._blandade = alternativ;

  const box = $("b-svar");
  box.innerHTML = "";
  alternativ.forEach((alt, i) => {
    const b = document.createElement("button");
    b.className = "alt";
    b.innerHTML = `<span class="nr">${i + 1}</span><span>${alt.text}</span>`;
    b.onclick = () => bSvara(i);
    box.appendChild(b);
  });

  bHud();
  bStartaTimer();
}

function bStartaTimer(){
  bStoppaTimer();
  if (bLugnt){ $("b-tidsspar").style.display = "none"; return; }
  $("b-tidsspar").style.display = "block";
  bTidKvar = B_TID;
  bRitaTid();
  bTimer = setInterval(() => {
    bTidKvar -= 0.1;
    if (bTidKvar <= 0){ bTidKvar = 0; bRitaTid(); bSvara(-1); return; }
    bRitaTid();
  }, 100);
}
function bStoppaTimer(){ if (bTimer){ clearInterval(bTimer); bTimer = null; } }
function bRitaTid(){
  const andel = bTidKvar / B_TID;
  const f = $("b-tidsfyll");
  f.style.width = (andel * 100) + "%";
  f.className = andel < 0.25 ? "fara" : (andel < 0.5 ? "varning" : "");
}

function bSvara(valtIndex){
  if (bSvarat) return;
  bSvarat = true;
  bStoppaTimer();

  const f = bOmgang[bIndex];
  const knappar = [...$("b-svar").children];
  const rattPlats = f._blandade.findIndex(a => a.ratt);
  const korrekt = valtIndex === rattPlats;

  knappar.forEach((b, i) => {
    b.disabled = true;
    if (i === rattPlats) b.classList.add("ratt");
    else if (i === valtIndex) b.classList.add("fel");
    else b.classList.add("blek");
  });

  const facit = $("b-facit");
  if (korrekt){
    bStreak++;
    const bonus  = bLugnt ? 0 : Math.round(bTidKvar) * B_TIDSBONUS;
    const vunnet = (B_GRUNDPOANG + bonus) * bMulti();
    bPoang += vunnet;
    facit.className = "facit bra";
    facit.innerHTML = `<span class="poang">+${vunnet}</span><b>✔ Rätt!</b><p>${f.o}</p>`;
    flygPoang("+" + vunnet, true);
  } else {
    bStreak = 0;
    if (!bLugnt) bLiv--;
    bMissade.push({ fraga: f.f, ratt: f.s[f.r], forkl: f.o });
    const rubrik = valtIndex === -1 ? "⏰ Tiden tog slut!" : "✘ Fel svar";
    facit.className = "facit dalig";
    facit.innerHTML = `<b>${rubrik}</b><p><b>Rätt svar:</b> ${f.s[f.r]}<br>${f.o}</p>`;
  }

  bHud();
  bIndex++;

  const sista = bIndex >= bOmgang.length || (!bLugnt && bLiv <= 0);
  const n = $("b-nasta");
  n.textContent = sista ? "Se resultatet →" : "Nästa fråga →";
  n.classList.remove("gomd");
  n.focus({ preventScroll: true });
}

function bHud(){
  $("b-poang").textContent  = bPoang;
  $("b-streak").textContent = bStreak;
  const m = $("b-multi");
  const ny = "×" + bMulti();
  if (m.textContent !== ny && bMulti() > 1){
    m.classList.remove("hog"); void m.offsetWidth; m.classList.add("hog");
  }
  m.textContent = ny;
  $("b-liv").textContent = bLugnt
    ? "∞"
    : ("❤️".repeat(Math.max(bLiv, 0)) + "🖤".repeat(Math.max(3 - bLiv, 0)));
}

function bSlut(){
  bStoppaTimer();
  visaResultat({
    spel: "blixt",
    namn: "Blixtquiz",
    rubrik: (!bLugnt && bLiv <= 0) ? "💀 Slut på liv!" : "🏁 Omgången är klar!",
    poang: bPoang,
    ratt: bIndex - bMissade.length,
    totalt: bIndex,
    missade: bMissade,
    spelaIgen: () => startaBlixt(blanda(valjPool()).slice(0, B_ANTAL)),
  });
}
