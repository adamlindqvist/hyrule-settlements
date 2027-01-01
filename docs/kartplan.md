# Separata kartor – överlämning efter etapp 4

**Etapp 4, Zora, är ombyggd till ett öppet landskap** med samma känsla som Goron. Där går det att bygga vägar, broar och hus på land och vatten. Där finns också murar, torn, portar och anfall från vattnet. Något eget för Zora återstår. **Etapp 5, en större Goron-karta, är påbörjad på nytt.** Landskapet är byggt, och där går det att dra vägar, lavabroar, murar och räls, bygga hus, torn och portar och försvara byn mot anfall. Kartarbetet finns på `main`. Kontrollera `git status --short --branch`, läs [README](../README.md) och provspela den befintliga versionen innan du ändrar terrängen.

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

- Hyrule Field, Zora och Goron ska vara **separata spelbara kartor**. När spelaren trycker på en pil ska spelet ladda destinationens scen. En kameraförflyttning över en gemensam karta uppfyller inte kravet.
- Från Hyrule syns miniatyrer av Zora och Goron. Från båda kartorna syns en miniatyr av Hyrule Field. Visa **Gå till** bara när resmålet är i bild.
- Varje karta har sitt eget tema och sina egna byggverktyg. Resor är fria från start. Bron får synas men ska aldrig behöva repareras för att öppna Zora. Äldre uppgifter om en trasig bro i [Zora-planen](zora-plan.md) är inaktuella.
- **Zora byggs som Hyrule.** Broarna är sjöns vägar och ritas fritt. Byggnader får stå var som helst på öppet vatten, även utan bro. Beslutat 2026-12-29.
- **Zora börjar litet.** Bara palatset, fontänen, ringbron och stenbron finns från start. Spelaren bygger resten. Lägg inte till nya färdiga stadsdelar utan ett nytt beslut. Beslutat 2026-12-29.
- **Zora blir också ett stort, öppet landskap**, med samma känsla som Goron. Vattnet har lavans roll. Palatset står i bakgrunden vid ett stort vattenfall och är inte byggyta. Man ska kunna bygga på både land och vatten. Beslutat 2026-12-30.
- **Goron blir ett stort, öppet landskap som Hyrule Field**, med lava, sten och en vulkan i bakgrunden. Det ska vara kuperat och ha platser som ger idéer. Lavan ligger nedsänkt i marken som floden i Hyrule. Beslutat 2026-12-30.
- **Etapp 2 är pausad.** Bygg ingen världskarta eller ny resemeny utan ett nytt beslut. Behåll befintliga genvägar i Spelkontroller.

- **Rito Village ska vara hög**, med hus på olika nivåer längs berget och hängbroar emellan. Invånarna flyger mellan husen. Beslutat 2026-12-31. Klipphyllorna finns i `ledges` och klipporna i `cliffGap` (`src/world/ritoLand.ts`). `gorge` gör en väg till hängbro (`hang` i `src/build/planning.ts`, modellen i `src/build/ritoBridge.ts`). Flygvägarna räknas ut av `airspace` i `src/life/ritoFolk.ts`.

## Redan genomfört

| Etapp | Resultat | Börja läsa i |
| --- | --- | --- |
| 1 – kartbyte och sparning | Den aktiva kartan styr terräng, scen, kamera och byggmeny. Kartorna delar en sparfil men har egna kameravyer och ångrahistoriker. Äldre sparningar kan läsas in. | `src/maps.ts`, `src/GameCanvas.tsx`, `src/world/prepare.ts`, `src/store.ts`, `src/save.ts` |
| 3 – Hyrule Field | Kartan utökades söderut från 200 × 200 till 200 × 250. Befintliga koordinater och vattennycklar behölls. Södra ängarna nås via Spelkontroller. Zoras silhuett och Gorons bergsport markerar resmålen. | `src/world/field.ts`, `src/world/landscapeGeometry.ts`, `src/world/zoraModel.ts`, `src/CameraController.tsx`, `src/input.ts` |

Zora har redan fyra byggnadstyper på vattenplattformar. Goron har sex byggnadstyper på terrasser. Båda har invånare och egna miljöer. Gemensamma koordinater i koden behövs för äldre placeringar och betyder inte att kartorna ska visas tillsammans.

## Etapp 2 – världskarta och resemeny (pausad)

Den ursprungliga idén var en illustrerad karta med en bild av varje stad, antal invånare och byggnader samt en reseknapp. Bilden skulle tona ut medan nästa karta laddas, följt av en kameravy över staden. Pilarna räcker tills vidare. Återbesök idén om fler regioner tillkommer.

## Kontrollera befintligt beteende före etapp 4

- [ ] Prova Hyrule → Zora → Hyrule → Goron → Hyrule. Vrid kameran bort från resmålen och kontrollera att knapparna försvinner. Vrid tillbaka och prova att resa även i stående mobilvy.
- [ ] Starta en placering och byt karta utan att bekräfta. Förhandsvisningen ska försvinna utan att något byggs. Kontrollera att bara lokala verktyg visas efter resan.
- [ ] Bygg på alla tre kartorna och lämna olika kameravyer. Ladda om på Goron, ångra där och gå tillbaka. Kontrollera att byggen och vyer på de andra kartorna är kvar.
- [ ] Kontrollera i en separat testprofil att en äldre sparning behåller byggnader, vatten och stadstomter. Skriv inte över spelarens sparfil i `localStorage` under nyckeln `hyrule-settlements`.

## Etapp 4 – Zora Domain som en större vattenvärld

**Mål.** Spelaren ska kunna bygga ut en stad över en stor turkos sjö med flera stadsdelar. Utgå från dagens separata scen och behåll befintliga byggen. Börja med sjön, kameragränserna och en byggbar sträcka mellan två öar. Prova att bygga, spara och återvända innan resten av landskapet fylls ut.

- Omge sjön med höga berg, vattenfall, laguner, öar och vattenvägar. Låt palatset synas på avstånd. Använd blått ljus, lätt dimma och lysande kristaller längs bergsväggarna.
- Låt spelaren dra en bro, placera en plattform och bygga ett hus på den. Utforska senare flera höjdnivåer längs vattenfallen. Låt invånare simma mellan hus och fiskare arbeta på sjön.
- Utöka den befintliga menyn med exempelvis villor, kungliga residens, vattenpalats, fiskmarknader, kristallgruvor, stenbroar, gångbryggor, plattformar, hamnar, magiska barriärer, krigarskolor och vakttorn.

### Nytt landskap och ny by, 2026-12-30

Den gamla runda sjön är ersatt av ett öppet landskap. Först byggdes landskapet, sedan byggandet.

- `src/world/zoraLand.ts` beskriver marken: floden, Stora sjön, vikar, öar, kullar, klippor och nio namngivna områden. Kartan har samma mått och koordinater som Hyrule Field. Vattnet ligger på nivå 0 och täcker ungefär en tredjedel. Fasta hinder finns i `fixtures`.
- `src/world/zoraLandModel.ts` bygger modellerna och `src/world/LakeLand.tsx` visar dem. Palatset är `zoraModel('palace')`.
- Byn är en egen `World` (`zora` i `src/store.ts`) med egen ångra-stack, precis som i Goron. I sparfilen heter de `zora` och `zoraSteps`.
- `pier` i `zoraGround` är höjden på golv och broar över vatten. `pierLevel` i `src/build/planning.ts` ger höjden för en plats, så att broar och hus alltid möts. När `pier` finns får vägar sluta i vattnet och korsa varandra, och hus får stå på vatten.
- Husen finns i `src/build/zoraModels.ts`, broarna i `src/build/zoraBridge.ts` och allt visas av `src/build/LakeTown.tsx`.
- `starterTown` i `src/build/zoraTown.ts` ger en ny by, eller flyttar den gamla staden från `zoraPlots` och `zoraSpans`. Originalen ligger kvar i sparningen. Ringbron ligger nu runt pärlan, och staden vrids åt det håll där mest hamnar på vatten.
- `src/life/lakeTraffic.ts` räknar ut invånarnas vägar, simturer och fiskebåtar. `LakeFolk.tsx` och `LakeFishers.tsx` visar dem. Simmare går under broarna, båtar går runt.
- `hasMagic` och `springs` i `ZoraGuard` kopplar kristalltorn och heliga källor till Hyrule.
- Murar, torn och portar finns i `src/build/zoraFort.ts`. De följer samma regler som i Hyrule. `floorAt` ger murens höjd: marken på land och `pier` över vatten. Muren står på valv, så simmare går under och båtar går runt. En väg behöver bara gå ungefär mitt genom en port. Det gamla vakttornet `lakeTower` heter nu **Fyrtorn**.
- Anfallen använder `Raids` med flaggan `lake`. Fiender åker flotte (`src/life/Rafts.tsx`), jättar vadar och försvarare simmar. `waterline` i `src/life/raids.ts` ger höjden, och `navigable` i `src/life/walking.ts` avgör var man kan ta sig fram i vatten: under murar men runt hus. Första gruppen kommer helst från vattnet. Tornvakter har rollen `archer` och källornas vakter `knight` i `lakeFolk`. Kristalltornet ger tornen magi. Segrar sparas som `zoraWins`.
- **Nästa steg:** något eget för Zora, till exempel båtar mellan bryggor.

### Möjliga tillägg

- Övriga byggnadsidéer från listan ovan, till exempel kungligt residens, vattenpalats, kristallgruva, magisk barriär och krigarskola.
- Flera höjdnivåer längs vattenfallen.

### Kontrollera under arbetet

- [ ] Prova på en riktig mobil eller surfplatta: dra ut hus, rita broar och flytta byggnader.
- [x] Kontrollera att handelskaravaner, försvarare och kristallmagi fortfarande fungerar i Hyrule enligt README efter kartbyten. Provspelat 2026-12-29 med resor till båda kartorna, också mitt i ett anfall. Vakterna svävade över vattnet i Hyrule när de samlades. De följer nu stenbron (`bridgePose` i `src/life/zoraGuard.ts`).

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

## Gerudo – en fjärde karta i sydväst

Byggd i ett svep 2026-12-30 på spelarens begäran: miljö, byggnader, försvar och anfall. Spelaren bad om en öken i sydväst, byggd som de andra världarna. Den har eget namn, eget folk och egen arkitektur. Namnet står i `mapNames` i `src/maps.ts`. Kartans id i koden är `desert`.

- `src/world/desertLand.ts` beskriver marken: sandfloden, oaserna, mesorna, dynerna, ruinerna och nio områden. Sandfloden följer samma regler som lavan. `drift` ger riktningen som sanden rinner i.
- `src/world/desertLandModel.ts` bygger modellerna och `src/world/AmberLand.tsx` visar dem. Den stora solringen står utanför kartan.
- Byn är en egen `World` (`desert` i `src/store.ts`, `desertHistory`, `desertWins`). `historyOf` och `victories` ger ångrahistorik och segrar för den öppna kartan.
- `src/build/desertTown.ts` ger startbyn, `desertModels.ts` husen, `desertFort.ts` murar, torn och portar, och `AmberTown.tsx` visar allt.
- `paving` i `Ground` ger vägarnas färger och brons material.
- `src/life/desertFolk.ts` räknar ut invånarnas vägar och kamelernas karavaner. `AmberFolk.tsx` visar dem och driver anfallen. Figurerna finns i `looks` i `src/life/desertFigures.ts`: herde, köpman, vävare, äldre, barn och vakt. Alla som bor i Gerudo är kvinnor och flickor. De är egna figurer, inte kopior ur spelen.
- `sentries` i samma fil ställer två vakter utanför varje port och två på palatsets trappa. De strider som spjutbärare men är märkta `sentry`: vanlig hälsa och halva slagkraften (`sentryPower` i `src/life/raids.ts`). Med full styrka vann startstaden 92 % av de medelstora anfallen utan ett enda byggt försvar. Nu vinner den de flesta små och nästan inga medelstora. `doorstep` låter vakter och spjutbärare kliva ner från sin egen terrass innan de söker väg. Tidigare stod de fast där. Spjutbärarna i Gerudo har därför 1,4 i hälsa i stället för 1,8, så att en Spjuthall är ungefär lika stark som förut. De räknas inte som försvar när spelet avgör om anfall ska starta av sig själva. `shopping` ger varje basar fyra kunder med korg. Alla håller samma varvtid med jämna mellanrum, så att två aldrig står på samma plats vid ett stånd.
- Anfallen använder `Raids` med flaggan `desert`. Spegeltornens strålar finns i `src/life/sunMirrors.ts`. Fienderna är samma som på de andra kartorna.
- `toDesert` och `desertMiniature` visar solringen från Hyrule, och `passCentre` anger var dalen tillbaka öppnar sig.

**Möjliga nästa steg:** egna ökenfiender och en sandstorm som händelse.

## Rito Village – en femte karta i nordväst

Från Hyrule syns en klocka mellan snötopparna i nordväst. Dalen tillbaka till Hyrule ligger i söder. Resan är fri från start, även via Spelkontroller. Se [ankomstvyn på Kvarnvallen](rito-village.png).

- `src/world/ritoLand.ts` beskriver nio områden på 200 × 250 enheter. Glaciärälven delar sig runt Vindön. Kvarnen och Stenportens pelare är fasta hinder. Granar, lärkar, sten och iskristaller går att röja.
- `src/world/ritoLandModel.ts` och `SnowLand.tsx` bygger och visar terrängen, fjällen, klockan, kvarnen och snöfallet. Snöbyarna påverkar sikten och kvarnvingarna. De skadar inte byn.
- `src/build/ritoTown.ts` placerar en startstad med en ringväg runt kvarnen, Vindhallen, bostäder, marknadsstånd, verkstäder, en palissad med port och två posthus på varsin sida om älven. `ritoModels.ts` innehåller tio lokala byggnader och befästningar. `SnowTown.tsx` visar dem med samma verktyg för placering, vägar, flytt och rivning som i de andra byarna. På isen blir vägen en cederbro med vimplar.
- `src/life/ritoFolk.ts`, `ritoFigures.ts` och `SnowFolk.tsx` sköter de [sju fågeltyperna](rito-folk.png). Från början bor 20 invånare i staden. Brevbärare flyger mellan posthusen eller till kvarnen. Övriga invånare går på marken och över broarna.
- Under anfall glidflyger en del av trupperna över isen och landar vid första muren eller byggnaden. Pilverkstaden fördubblar tornvakternas skada. Frosttornet fryser fiender, Vinggardet skickar två vakter och Örtstugan läker försvarare i närheten.
- Byn, ångrahistoriken och segrarna sparas i `rito`, `ritoHistory` och `ritoWins`. Den gamla tvåhusbyn får startstaden om husen står orörda och byn saknar röjningar, vägar och ångrasteg. Egna byggen behålls. Se `tests/rito.test.mjs` och `tests/maps.test.mjs`.

## Ganondorf – en sjätte karta i väster

Påbörjad 2027-01-01 på spelarens begäran. **Rollerna är ombytta:** spelaren bygger upp Ganondorfs stad, och de vanliga fienderna försvarar den. De som anfaller är Hyrule, Gerudo, Zora och Goron. Miljö och byggnader byggdes först, sedan invånarna och de omvända anfallen. Se [staden](ganondorf-town.png).

- `src/world/shadowLand.ts` beskriver marken: hatfloden från kratern under slottet, giftpölarna, klipporna, Jättesvärdet, stenvakterna och åtta områden. Hatfloden följer samma regler som lavan. Kartans id i koden är `shadow`.
- `src/world/shadowLandModel.ts` bygger modellerna och `DuskLand.tsx` visar dem. Slottet hänger utanför kartan i norr. Dalen till Hyrule ligger i öster.
- `src/build/shadowTown.ts` ger startbyn, `shadowModels.ts` de tolv husen, `shadowFort.ts` murar, torn och portar, och `DuskTown.tsx` visar allt. Ögat på Ögontornet rör sig för sig självt.
- Byn, ångrahistoriken och segrarna sparas i `shadow`, `shadowHistory` och `shadowWins`. Äldre sparningar får startbyn.
- Från Hyrule syns landet i väster: gräset övergår i aska, och ondskan rinner ut mellan svarta berg. `westMalice` i `src/world/field.ts` ger flodens lopp, `westPassModel.ts` bygger modellerna och `WestPass.tsx` visar dem. Växterna och väktarna är samma som på den egna kartan. Sanden i väster, som fanns före Gerudos egen karta, är borta. Se [vyn från Hyrule](ganondorf-west.png).
- På resekartan har världen tagit slottets plats i väster. Slottet i Hyrule besöks genom att man trycker på det vid horisonten.
- Växternas ordning i `landGrowth` får inte ändras, eftersom sparningarna hänvisar till deras nummer. Se `tests/shadow.test.mjs`.

- `src/life/shadowFolk.ts` räknar ut vilka monster som bor var. `duty` skiljer vakterna (alltid beväpnade, full styrka) från milisen (arbetar på dagen, halv styrka). Övriga gömmer sig vid larm. `DuskFolk.tsx` ritar dem med figurerna från `ForestLife.tsx` och driver anfallen. Ganondorf ritas av `Ganondorf.tsx` via `host`.
- Anfallen använder `Raids` med flaggan `shadow`. Listan `trolls` innehåller alltid anfallarna, här alltså hjältarna. Försvararna har `troop`, som ger hälsa, styrka (`might`) och räckvidd.
- `heroKinds`, `heroWave`, `planHeroes` och `homeland` i `src/life/waves.ts` bestämmer vilka som kommer och varifrån. `Invaders.tsx` ritar dem med figurerna från de andra kartorna. Riddarkaptenen är slottsvakten i större format. Link följer bara med när man väljer honom i anfallsmenyn eller när Slumpa drar honom. Besegrade hjältar försvinner hem i ett stjärnmoln (`escapes` i `defeat.ts`).
- Styrkan är avvägd med startstaden. Den klarar små och medelstora anfall men får skador. Mot 18 hjältar förlorar den ungefär varannan gång eller oftare. `heroPower` i `raids.ts` är den enklaste ratten att vrida på.

**Möjliga nästa steg:** egna hjältar från Rito, vildsvin som rids i strid och ett eget ljud för larmet.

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

Korok Forest med magisk skog är en möjlig framtida karta utan beslutat etappnummer. Den långsiktiga idén är att varje värld ska ha egen arkitektur, musik, atmosfär, byggmekanik och egna invånare.

## Körning och verifiering

Använd Node.js 24 enligt README. Kör `npm ci` vid en ny installation. I PowerShell kan du använda `npm.cmd` om skriptpolicyn blockerar `npm`.

```sh
npm run dev
```

Öppna adressen som Vite skriver ut. Använd samma värdnamn och port för att se samma lokala sparning. Kör sedan följande i en annan terminal.

```sh
node --test tests/maps.test.mjs tests/south.test.mjs tests/rito.test.mjs
npm test
npm run build
git diff --check
```

Efter återställningen av Goron gick alla 368 tester och produktionsbygget igenom. I Zora provades fria hus, böjda broar, rivning, ångra, resa och omladdning i webbläsaren. Vite varnade för storleken på JavaScript-paketet. Ett hus provbyggdes på södra ängarna. Checklistorna ovan är fortsatta manuella kontroller, inte en lista över bekräftade fel.
