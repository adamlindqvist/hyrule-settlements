# Separata kartor – överlämning efter etapp 4

**Etapp 4, en större Zora-karta, är byggd.** Den har en större sjö med laguner och öar, en liten startstad, egna broar som ritas som vägarna i Hyrule, åtta byggnadstyper, simmande invånare och fiskare. Två manuella kontroller återstår där. **Etapp 5, en större Goron-karta, är påbörjad på nytt.** Landskapet är byggt, och där går det att dra vägar, lavabroar, murar och räls, bygga hus, torn och portar och försvara byn mot anfall. Utgå från grenen `feat/separate-maps` där både kartarbetet och planen finns. Kontrollera `git status --short --branch`, läs [README](../README.md) och provspela den befintliga versionen innan du ändrar terrängen.

## Ursprunglig plan i sju etapper

| Etapp | Innehåll | Ursprunglig omfattning | Status vid överlämning |
|---|---|---|---|
| 1 | Världshantering, kartbyte och separat sparning | Stor | Klar |
| 2 | Världskarta och resemeny | Medel | Pausad |
| 3 | Separera och anpassa Hyrule Field | Medel | Klar |
| 4 | Skapa en helt ny Zora-karta | Stor | Byggd, manuella kontroller kvar |
| 5 | Skapa en helt ny Goron-karta | Stor | Pågår, landskap, bygge, räls och anfall klara |
| 6 | Handel, allianser och gemensamma fördelar | Medel | Planerad |
| 7 | Unika anfall och händelser | Stor | Planerad |

Etapperna följer den ursprungliga diskussionen. Byggnader, effekter och spelmekaniker nedan är designförslag. De kan prioriteras inom varje etapp. Spelarens senare beslut gäller före tidigare idéer.

## Spelarens beslut

- Hyrule Field, Zora och Goron ska vara **tre separata spelbara kartor**. När spelaren trycker på en pil ska spelet ladda destinationens scen. En kameraförflyttning över en gemensam karta uppfyller inte kravet.
- Från Hyrule ska man bara skymta resmålen i bakgrunden. Behåll pilarna **Gå till Zora**, **Gå till Goron** och vägen tillbaka till Hyrule Field.
- Varje karta har sitt eget tema och sina egna byggverktyg. Resor är fria från start. Bron får synas men ska aldrig behöva repareras för att öppna Zora. Äldre uppgifter om en trasig bro i [Zora-planen](zora-plan.md) är inaktuella.
- **Zora byggs som Hyrule.** Broarna är sjöns vägar och ritas fritt. Byggnader får stå var som helst på öppet vatten, även utan bro. Beslutat 2026-12-29.
- **Zora börjar litet.** Bara palatset, fontänen, ringbron och stenbron finns från start. Spelaren bygger resten. Lägg inte till nya färdiga stadsdelar utan ett nytt beslut. Beslutat 2026-12-29.
- **Goron blir ett stort, öppet landskap som Hyrule Field**, med lava, sten och en vulkan i bakgrunden. Det ska vara kuperat och ha platser som ger idéer. Lavan ligger nedsänkt i marken som floden i Hyrule. Beslutat 2026-12-30.
- **Etapp 2 är pausad.** Bygg ingen världskarta eller ny resemeny utan ett nytt beslut. Behåll befintliga genvägar i Spelkontroller.

## Redan genomfört

| Etapp | Resultat | Börja läsa i |
| --- | --- | --- |
| 1 – kartbyte och sparning | Den aktiva kartan styr terräng, scen, kamera och byggmeny. Kartorna delar en sparfil men har egna kameravyer och ångrahistoriker. Äldre sparningar kan läsas in. | `src/maps.ts`, `src/GameCanvas.tsx`, `src/world/prepare.ts`, `src/store.ts`, `src/save.ts` |
| 3 – Hyrule Field | Kartan utökades söderut från 200 × 200 till 200 × 250. Befintliga koordinater och vattennycklar behölls. Södra ängarna nås via Spelkontroller. Zoras silhuett och Gorons bergsport markerar resmålen. | `src/world/field.ts`, `src/world/landscapeGeometry.ts`, `src/world/zoraModel.ts`, `src/CameraController.tsx`, `src/input.ts` |

Zora har redan fyra byggnadstyper på vattenplattformar. Goron har sex byggnadstyper på terrasser. Båda har invånare och egna miljöer. Gemensamma koordinater i koden behövs för äldre placeringar och betyder inte att kartorna ska visas tillsammans.

## Etapp 2 – världskarta och resemeny (pausad)

Den ursprungliga idén var en illustrerad karta med en bild av varje stad, antal invånare och byggnader samt en reseknapp. Bilden skulle tona ut medan nästa karta laddas, följt av en kameravy över staden. Pilarna räcker tills vidare. Återbesök idén om fler regioner tillkommer.

## Kontrollera befintligt beteende före etapp 4

- [ ] Prova Hyrule → Zora → Hyrule → Goron → Hyrule. Vrid kameran bort från resmålen och kontrollera att pilarna går att hitta och trycka på även i stående mobilvy.
- [ ] Starta en placering och byt karta utan att bekräfta. Förhandsvisningen ska försvinna utan att något byggs. Kontrollera att bara lokala verktyg visas efter resan.
- [ ] Bygg på alla tre kartorna och lämna olika kameravyer. Ladda om på Goron, ångra där och gå tillbaka. Kontrollera att byggen och vyer på de andra kartorna är kvar.
- [ ] Kontrollera i en separat testprofil att en äldre sparning behåller byggnader, vatten och stadstomter. Skriv inte över spelarens sparfil i `localStorage` under nyckeln `hyrule-settlements`.

## Etapp 4 – Zora Domain som en större vattenvärld

**Mål.** Spelaren ska kunna bygga ut en stad över en stor turkos sjö med flera stadsdelar. Utgå från dagens separata scen och behåll befintliga byggen. Börja med sjön, kameragränserna och en byggbar sträcka mellan två öar. Prova att bygga, spara och återvända innan resten av landskapet fylls ut.

- Omge sjön med höga berg, vattenfall, laguner, öar och vattenvägar. Låt palatset synas på avstånd. Använd blått ljus, lätt dimma och lysande kristaller längs bergsväggarna.
- Låt spelaren dra en bro, placera en plattform och bygga ett hus på den. Utforska senare flera höjdnivåer längs vattenfallen. Låt invånare simma mellan hus och fiskare arbeta på sjön.
- Utöka den befintliga menyn med exempelvis villor, kungliga residens, vattenpalats, fiskmarknader, kristallgruvor, stenbroar, gångbryggor, plattformar, hamnar, magiska barriärer, krigarskolor och vakttorn.

### Klart hittills

- Sjön har vuxit från radie 56 till 90 (`zoraSea` i `src/world/field.ts`). Hyrule ritar fortfarande den mindre `zoraBasin`, så vyn från ängen är oförändrad.
- Halvmånen, avenyn, de fyra tornen och broarna till öarna är borttagna. Två orörda öar ligger kvar i öster. En egen bro kan landa mitt på varje ö. `groves` i `src/world/zoraWalks.ts` håller träden fria.
- Spelaren ritar egna broar med **Bro**. Verktyget delar ritmotor med väg och mur i `src/store.ts`. Reglerna finns i `src/build/zoraSpans.ts`. Broar sparas som `zoraSpans`, kan ångras och rivas i valfri ordning.
- `lakeWalks` i `src/world/zoraWalks.ts` räknar om bryggnätet från de sparade broarna och hittar korsningar från lägena. Invånarna går på egna broar.
- En plattform får en gångbro när en bro finns inom 16 enheter. Annars står den fritt. Gångbron väljer i första hand en bro som hänger ihop med staden.
- Naturen i vikarna ligger i `src/world/zoraLake.ts`. Fyra små öar (`islets`) står vid stranden mellan vattenfallen. Fem laguner (`lagoons`) är låga rev under brohöjd och tar ingen byggyta. Kristaller växer på klipphyllor och längs strandlinjen.
- Fyra nya byggnader: Zora-villa, Fiskmarknad, Båthus och Vakttorn. De är bara visuella. Effekter i Hyrule hör till etapp 6 och kräver ett eget beslut. Menyn har flikar som i byn (`zoraCategories`).
- Invånarna går till jobbet eller en granne, och simmar när ingen bro leder dit. Varje båthus har en fiskare i egen båt. `src/life/lakeTraffic.ts` räknar ut vägar runt öar, bropelare och hus.
- `readPlots` kontrollerar bara att sparade plattformar står i sjön. Hus som stod vid de borttagna broarna ligger kvar på sina platser men behöver en ny bro.
- Byggmenyns bilder ritas även när spelet startar direkt i Zora eller Goron.

### Möjliga tillägg

- Övriga byggnadsidéer från listan ovan, till exempel kungligt residens, vattenpalats, kristallgruva, magisk barriär och krigarskola.
- Flera höjdnivåer längs vattenfallen.

### Kontrollera under arbetet

- [ ] Granska ankomstvyn, sjön, vattenfallen och silhuetten mot horisonten. Bedöm om det är lätt att se ledigt vatten och hitta tillbaka till Hyrule.
- [ ] Prova alla fyra byggnaderna. Kontrollera gångbroar, flytt, rivning och ångra även nära sjökanten. Bevara gamla plattformars lägen vid terrängändringar.
- [x] Kontrollera att handelskaravaner, försvarare och kristallmagi fortfarande fungerar i Hyrule enligt README efter kartbyten. Provspelat 2026-12-29 med resor till båda kartorna, också mitt i ett anfall. Vakterna svävade över vattnet i Hyrule när de samlades. De följer nu stenbron (`bridgePose` i `src/life/zoraGuard.ts`).

Läs `src/world/townTerrain.ts`, `src/world/ZoraDomain.tsx`, `src/build/zoraPlots.ts`, `src/build/ZoraPlatforms.tsx` och `src/life/ZoraLife.tsx`.

## Etapp 5 – Goron City som en större vulkanvärld

**Tredje försöket, påbörjat 2026-12-30.** Först byggs bara landskapet, så att spelaren kan gå runt och tycka till. Byggandet kommer efteråt.

- `src/world/goronLand.ts` beskriver marken: höjder, lavans lopp, källor, kratrar, stenar och de sju områdena. Kartan har samma mått och koordinater som Hyrule Field (`LIMIT`, `SOUTH`), så att vägar, murar och hus därifrån kan användas här. Lavan ligger på nivå 0, som vattnet.
- `src/world/goronLandModel.ts` bygger modellerna och `src/world/VolcanicLand.tsx` visar dem. Skärmen visar namnet på området i stället för en byggmeny.
- Byn i Goron är en egen `World` (`goron` i `src/store.ts`) med egen ångra-stack. `siteOf` ger byn på den öppna kartan. Reglerna i `src/build/planning.ts` är samma som i Hyrule, eftersom `height` och `bank` svarar för Gorons mark när kartan är öppen (`setGround` i `src/world/field.ts`).
- Tio byggnader finns i `goronCategories`. Modellerna finns i `src/build/goronModels.ts` och visas av `src/build/VillageBuildings.tsx`.
- Eldstaden, källorna, skelettet och stenbågen är fasta hinder (`fixtures` i `src/world/goronLand.ts`). Andra stenar röjs när man bygger och kan tas bort.
- Hus från den gamla staden flyttar till eldstaden första gången (`starterVillage` i `src/build/goronVillage.ts`). Originalet ligger kvar i sparningen som `goronPlots`. Den gamla stadens modell och vy är borttagna.
- Knappen **Väck vulkanen!** är dold i Goron tills den nya vulkanen har ett eget utbrott. Reglerna för det gamla utbrottet finns kvar i `src/life/eruption.ts`.

- Murar, torn och portar delar regler med Hyrule men har egna modeller (`src/build/goronFort.ts`). Gallret i porten höjs när en invånare går igenom.

- Räls är vägar med `rail: true` (`src/build/goronRails.ts`), så broar, hinder, ångra och sparning är gemensamma. En vagn rullar när rälsen går från en gruva till en smedja eller malmkross (`src/life/cartRoutes.ts`, `src/life/OreCarts.tsx`). Vagnarna är bara visuella.

- Anfall använder samma `Raids` som Hyrule, med `mountain` satt (`src/life/raids.ts`). Torn, kanontorn och krigarhall försvarar byn, lavasmedjan stärker krigarna och varma källan läker. Byar utan försvar anfalls bara när spelaren väljer det. Segrarna räknas i `goronWins`. Vägvalet sprids över flera bilder (`findWays`), eftersom lavan spärrar många vägar.

Nästa steg att besluta om: ett vulkanutbrott som påverkar kartan.

Tidigare försök:

| Försök | Innehåll | Omdöme |
|---|---|---|
| 1 | Terrasser på flera höjder sydväst om staden, med ramper över klipporna | Jättesvårt att bygga på |
| 2 | En stor, plan slätt nedanför vulkanen med lavaflod, fria vägar, räls och fyra nya byggnader | Inte heller bra |

Koden från de två försöken sparades inte. Hus som stod utanför gamla staden flyttas till lediga platser där när spelet laddas. De som inte får plats tas bort, liksom vägar och räls (`readGoronPlots` i `src/build/goronPlots.ts`).

**Mål.** Ge spelaren större frihet att placera byggnader än dagens fasta tomter. Börja med två terrasser på olika höjd och en byggbar väg mellan dem. Kontrollera att äldre hus står kvar och går att nå.

- Forma en aktiv vulkan med lavafloder, raviner, grottor, gruvöppningar, glödande malm, aska och glöd i luften.
- Låt spelaren bygga lavabroar och dra räls från gruvor till smedjor. Gruvvagnar fraktar malm och invånare kan rulla utför bergsvägar. Utforska hur fler terrasser kan göras byggbara under spelets gång. Själva kartan ska alltid vara öppen.
- Utöka menyn med exempelvis bergshus, grottbostäder, hövdingahall, malmförädling, gruvräls, lavabroar, gruvhissar, bergsvägar, kanontorn, stenmurar och lavakatapulter. Utgå från den befintliga träningshallen för idén om en krigarhall.

### Kontrollera under arbetet

- [x] Kontrollera att ankomstvyn visar eldstaden, lavan och vulkanen, även i stående mobilvy. Provspelat 2026-12-30.
- [ ] Prova alla tio byggnaderna i spelet och bygg en större by över lavan. Fyra är provade 2026-12-30, liksom väg, bro, flytt, sten och ångra.
- [ ] Behåll nuvarande spelregler för gruvor, smedja och träning. Eventuella nya kopplingar till Hyrules ekonomi eller strider behöver ett separat designbeslut.

Läs `src/world/goronLand.ts`, `src/build/goronVillage.ts`, `src/build/planning.ts` och `src/build/Toolbar.tsx`.

## Etapp 6 – handel, allianser och gemensamma fördelar

**Mål.** Städerna ska kunna hjälpa varandra trots att bara en karta är aktiv. Börja med att kartlägga befintliga effekter i `src/life/caravanRoute.ts`, `src/life/zoraGuard.ts` och `src/life/raids.ts`.

| Byggnad | Tänkt effekt i Hyrule Field | Utgångsläge |
|---|---|---|
| Kristalltorn | Magiska uppgraderingar | Finns redan |
| Helig källa | Zora-krigare hjälper vid anfall | Finns redan och kräver en sammanhängande väg |
| Fiskodling | Fiskhandlare besöker marknaden | Visuella karavaner finns. Kopplingen till fiskodling är ett förslag |
| Lavasmedja | Starkare vapen till riddare | Förslag |
| Stengruva | Starkare försvarsmurar | Förslag |
| Krigarhall | Goron-krigare hjälper vid anfall | Förslag |

Låt handelsresande och förstärkningar dyka upp vid bron eller bergspasset i Hyrule. Kontrollera att varje fördel räknas en gång och att rivning, ångra, kartbyte och omladdning ger rätt effekt. Bestäm om handel ska påverka resurser innan dagens visuella karavaner ändras.

## Etapp 7 – unika anfall och händelser

**Mål.** Varje region får egna hot. Grundförslaget är att pausa inaktiva kartor så att en stad inte förstörs medan spelaren bygger någon annanstans.

- **Hyrule Field** har redan arméer, troll och belägringar. Behåll fungerande försvar och kontrollera hur befintliga vulkanhändelser påverkar byn.
- **Zora Domain** kan få sjömonster, vattenattacker och översvämningar.
- **Goron City** kan få stenjättar, lavamonster och vulkanutbrott som förändrar förutsättningarna på terrasserna.

Bestäm hur ett pågående anfall ska sparas vid resa. Testa att lämna en hotad karta, spela på en annan, ladda om och återvända utan att skada eller belöningar har räknats dubbelt.

## Idéer efter de sju etapperna

Gerudo Desert med oaser, sandsten, sandmonster och sandstormar, Rito Village med snöiga toppar, vind, flygande fiender och snöstormar samt Korok Forest med magisk skog nämndes som möjliga framtida kartor. De har inga beslutade etappnummer. Den långsiktiga idén är att varje värld ska ha egen arkitektur, musik, atmosfär, byggmekanik och egna invånare.

## Körning och verifiering

Använd Node.js 24 enligt README. Kör `npm ci` vid en ny installation. I PowerShell kan du använda `npm.cmd` om skriptpolicyn blockerar `npm`.

```sh
npm run dev
```

Öppna adressen som Vite skriver ut. Använd samma värdnamn och port för att se samma lokala sparning. Kör sedan följande i en annan terminal.

```sh
node --test tests/maps.test.mjs tests/south.test.mjs
npm test
npm run build
git diff --check
```

Efter återställningen av Goron gick alla 368 tester och produktionsbygget igenom. I Zora provades fria hus, böjda broar, rivning, ångra, resa och omladdning i webbläsaren. Vite varnade för storleken på JavaScript-paketet. Ett hus provbyggdes på södra ängarna. Checklistorna ovan är fortsatta manuella kontroller, inte en lista över bekräftade fel.
