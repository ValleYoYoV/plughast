# Stormaktstiden – pluggspel

Tre spel för att plugga inför historieprovet om stormaktstiden (åk 6).
Alla tre använder samma frågebank: **113 frågor** om Gustav II Adolf, drottning
Kristina, Karl X & Karl XI, Karl XII, Östersjöväldet och livet på 1600-talet.
**82 av dem** kommer direkt ur Valters lektionsanteckningar och faktahäftet om
kungarna — de är märkta med 📓.

## Spelen

| | Spel | Så funkar det |
|---|---|---|
| ⚡ | **Blixtquiz** | 20 frågor, 20 sekunder var. 3 liv, tidsbonus och combo (×2 vid 3 rätt i rad, ×3 vid 6, ×4 vid 10). |
| 🏁 | **Kungaracet** | Du kör en bil på en väg med tre körfält. Svaren står på vägskyltar – kör in i rätt fält. Varje rätt gör dig snabbare, varje fel kostar ett liv och all fart. |
| 🔗 | **Para ihop** | Fem frågor och fem svar i fel ordning. Para ihop dem. Fel par kostar 5 sekunder. Tid som blir över ger bonuspoäng. |

Gemensamt för alla tre:

- Fel svar visar alltid rätt svar och en kort förklaring
- Efter omgången listas allt du missade — och du kan öva bara på dem
- **Lugnt läge** stänger av tid och liv om du bara vill repetera
- **Bara mina anteckningar** kör enbart frågor ur anteckningarna och häftet
- Varje spel har sitt eget rekord

Tangentbord: i Blixtquiz svarar `1`–`4` och `Enter` går vidare. I Kungaracet
styr `←` `→` (eller `A`/`D`), och du kan också peka direkt på banan.

## Filer

| Fil | Vad den gör |
|-----|-------------|
| `index.html` | Startsidan, utseendet och kopplingarna mellan spelen |
| `fragor.js` | **Alla frågor.** Det är bara den här du behöver röra för att lägga till mer. |
| `karna.js` | Sådant alla spel delar: vyer, blandning, rekord och resultatskärmen |
| `spel-blixt.js` | Blixtquiz |
| `spel-race.js` | Kungaracet (ritas på en canvas) |
| `spel-para.js` | Para ihop |

## Lägga till en fråga

Öppna `fragor.js`, kopiera ett block och ändra värdena:

```js
{
  f: "Vilket år dog Gustav II Adolf?",
  s: ["1632", "1611", "1648", "1660"],   // alternativen
  r: 0,                                  // 0 = första svaret är rätt
  o: "Han dog vid Lützen den 6 november 1632.",   // förklaring
  k: "gustav",                           // kategori
  n: 1,                                  // 1 = står i anteckningarna (valfritt)
},
```

Kategorier: `gustav`, `kristina`, `karlx`, `karl12`, `riket`, `livet`.

Skriv alltid det rätta svaret först (`r: 0`) — spelen blandar ändå alternativen
varje gång, så rätt svar hamnar aldrig på samma plats.

Glöm inte kommatecknet efter `}`.

**Tips:** frågor vars svar är längre än 24 tecken dyker bara upp i Blixtquiz och
Para ihop, inte i Kungaracet — längre text får inte plats på en vägskylt.
Vill du att en fråga ska med i racet, håll alla svarsalternativ korta.

## Publicera ändringar

```
git add -A
git commit -m "Nya frågor"
git push
```

GitHub Pages uppdaterar sidan efter ungefär 20 sekunder.
