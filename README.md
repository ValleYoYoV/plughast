# Stormaktstiden – pluggspel

Ett quizspel för att plugga inför historieprovet om stormaktstiden (åk 6).
113 frågor om Gustav II Adolf, drottning Kristina, Karl X & Karl XI, Karl XII,
Östersjöväldet och livet på 1600-talet. 82 av dem kommer direkt ur Valters
lektionsanteckningar och faktahäftet om kungarna.

**Så funkar spelet**

- 3 liv och 20 sekunder per fråga
- Snabbare svar = mer poäng
- 3 rätt i rad ger ×2, 6 i rad ×3, 10 i rad ×4
- Fel svar visar alltid rätt svar och en kort förklaring
- Efter omgången listas allt du missade — och du kan öva bara på dem
- **Lugnt läge** stänger av tid och liv om du bara vill repetera
- **Bara mina anteckningar** kör enbart frågor som står i anteckningarna eller faktahäftet
- Frågor ur anteckningarna visas med ett 📓-märke
- Tangentbord: `1`–`4` svarar, `Enter` går vidare

## Filer

| Fil | Vad den gör |
|-----|-------------|
| `index.html` | Hela spelet – utseende och spellogik |
| `fragor.js` | Alla frågor. Det är bara den här du behöver röra för att lägga till mer. |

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

Skriv alltid det rätta svaret först (`r: 0`) — spelet blandar ändå alternativen
varje gång, så rätt svar hamnar aldrig på samma plats.

Glöm inte kommatecknet efter `}`.

## Publicera ändringar

```
git add -A
git commit -m "Nya frågor"
git push
```

GitHub Pages uppdaterar sidan efter ungefär 20 sekunder.
