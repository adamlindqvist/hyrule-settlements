# Hyrule city

A browser-based, miniature village builder. Explore a seeded landscape, place buildings and connect them with dirt roads. Build freely and defend the village from raids. Villagers and animals appear as you build.

![Villagers in a player-built settlement in Hyrule Field](docs/village.png)

New games start with an open meadow. The village above was built using the toolbar during playtesting.

## Run locally

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. For an iPad on the same Wi-Fi, run `npm run dev -- --host 0.0.0.0` and open the Network URL printed by Vite in Safari. The game uses WebGL 2. All models and building thumbnails are generated locally. The portrait and font are bundled.

Run `npm test` to check gestures, placement rules, editing, roads and persistence. Run `npm run build` for type checking and the static production build in `dist/`. Use `npm run preview` to serve the build locally.

## Rendering

Everything is drawn through one HDR pipeline in `src/render`:

- **Materials.** `SurfaceMaterial` extends the standard PBR material. It picks stone, wood, plaster, roof tiles, metal, foliage, rock, cloth, turf or soil from the vertex colours, or from an explicit `kind`, and samples normal, roughness and albedo detail from one generated texture array. No image files are downloaded.
- **Light.** The sky function in `shared.ts` is baked to an HDR environment for image-based lighting and evaluated again for reflections. It is rebaked as the blood moon rises and sets. The 4096 px shadow map is cached for each district.
- **Post.** Ambient occlusion and sun contact shadows, screen-space reflections on water and polished floors, temporal anti-aliasing that also upscales from a lower internal resolution, camera and object motion blur, bloom, sharpening and an ACES tone curve. Reduced motion turns motion blur off.
- **Performance.** `quality.ts` lowers the internal resolution and sample counts when more than 8% of frames miss a 60 Hz refresh, and undoes a step that doesn't help. Ground, grass and trees are split into tiles so those out of view are skipped. Each district has a fixed shadow map, because redrawing one costs more than a frame on a tablet.

To test a device, add `?fps` to the address. A small panel shows the frame rate, frame times, quality level (4 of 4 is full quality) and internal resolution. It also works in the production build.

Use `<surfaceMaterial>` for new lit models. Multiply unlit materials by a value from `glow.ts` to make them bloom.

## Offline play

Open the production game over HTTPS or on localhost and let it finish downloading once. You can then reopen the same URL offline while the browser retains the site data. To test locally, run `npm run build` and `npm run preview`. The development server skips service worker registration.

Each launch or reload checks the server for the latest page. If the server fails or takes over five seconds to respond, the game uses the saved copy. A new build replaces the offline copy only after all files have downloaded and passed their integrity checks. An update never forces a reload during play. Instead, the game checks for a new build at launch, when you return to it and every ten minutes. When there is one, a red dot appears on the map button and the map menu offers **Ladda senaste versionen**, which saves the game and reloads.

## Free construction and forestry

All buildings are free and appear immediately. Older saves automatically complete pending buildings and restore damaged structures, including in undo history.

Place **Byliv → Sågverk** near the woods. Two loggers per mill seek nearby mature trees. Select a tree and choose **Prioritera** to move it ahead of automatic harvesting when a worker finishes a trip. An axe above each treetop marks trees queued for harvesting. Workers need a clear route to the tree. Build a bridge or a second mill across the river to reach the other bank.

Loggers carry logs back to the sawmill rack and replant felled trees. Saplings mature in 90 seconds of play. The logs are decorative.

## Build a village

The building area spans 200 × 250 world units. A gold and orange line marks its edge on land and water while the build menu or a tool is open. The ground outside is shaded red. When drawing a road, a red cross marks the first change between green and red. Confirm to build all green stretches in one undoable step. Red stretches are skipped, including incomplete crossings. Widening an existing road still requires the whole road to fit. Keep the entire footprint of a building, wall or road inside the line.

Choose **Bostäder**, **Byliv**, **Vägar & Vatten** or **Försvar** in the bottom toolbar. Tap the map, tap the same category again or press Escape to close it. Panning keeps it open. The toolbar fades out while you drag a building and returns to the same category after you release it.

1. Drag a house, blacksmith, well, farm or market square from the bottom toolbar onto the meadow. The preview follows your finger or pointer. Release on a green site to build immediately. Drag back onto the toolbar to cancel. A short tap on a thumbnail still previews the building at the camera's focus. Drag that preview and release to build, or use the checkmark.
2. A green footprint indicates a valid site. The marker on the front shows the entrance. Buildings can stand on gentle slopes. A red preview explains what's in the way. Trees and rocks under a valid building or wall preview disappear temporarily. Building clears the site. Cancelling restores the scenery, and Undo after building restores the whole previous scene.
3. Choose **Vägar & Vatten → Grusväg** and pick **Stig** (0.6×), **Grusväg** (1×) or **Landsväg** (2×). Drag to draw. Roads and walls follow 22.5° increments even with **Magnet** off. Turn during a stroke to add corners. With **Magnet** on, nearby connections take priority over the angle. You can change its width until you confirm. Release and drag again to continue from the last endpoint. Undo (Ctrl/⌘ Z) removes one stroke at a time. Confirm to finish.
4. With **Magnet** on, buildings align to roads and nearby fronts. If a plot is occupied, the preview looks for free space nearby. Tap the same house again after building to try the space beside it. Draw past entrances to connect a road to them, even with a quick swipe. Switch **Magnet** off for exact placement.
5. Drag an existing building directly to move it. Release on an invalid site or interrupt the drag to restore the previous position. Tap the building to open its menu. Each tap on **Rotera** turns it 90° in place if there is room. **Riv** removes it. Select a road to preview a different width along its entire length, including bridges. Confirm a green preview or cancel to keep the original width. You can also remove roads, trees and boulders. Undo reverses the most recent change.

Overlapping dirt roads share a continuous surface. Turn **Magnet** off to paint slightly overlapping strokes side by side for a square or a wider stretch. Tap the same spot again to cycle through the roads at a junction. Each road keeps its own width and can be removed separately.

## Walls, watchtowers and gates

Choose **Försvar → Mur** and drag to paint the wall. Corners follow your stroke. Confirm to build only green stretches. Red sections over roads, buildings, water or the edge of the field are skipped, and fully blocked strokes have no effect on undo history. With snapping on, finish near the starting point to close the perimeter. Drag again to continue from the last endpoint or undo one stroke at a time. After confirmation, Undo still reverses one drag at a time. Tap a section to highlight the entire stroke. **Riv muren** removes the highlighted wall in one step, leaving gates and towers in place. Moving and rotating still affect the individual section.

With **Magnet** on, drag **Vakttorn** to a wall or corner, or **Port** to a straight section of wall or a dirt road. Release to cut the opening. Undo restores the previous wall. Each tower automatically gets one archer, even without barracks. The archer walks around the platform and pauses at each corner to scan the surroundings. The oak doors swing open automatically for approaching villagers and animals from either side. They close after the last one passes. Draw **Grusväg** through the arch from a nearby house to guide residents through the gate.

[View the watchtowers and gate](docs/fortifications.png)

## Link, Zelda and King Rhomam

Choose **Bostäder → Link** to build Link's green-roofed cottage. Link patrols nearby roads. He responds to raids from farther away than the knights and has twice their health and damage.

Choose **Bostäder → Slott** to build the castle where King Rhomam and Zelda live. Zelda waters four flower beds by the gate and takes walks through the village. She returns to the castle when a raid warning sounds. In older saves, her former house becomes a regular cottage.

Each home can be built once per village. Two knights stand guard on either side of the gate. They escort the king on walks along a nearby road or across open ground, then return to their posts. When a raid warning sounds, the king takes shelter and his guards join the village defenders.

## Ice towers

Choose **Istorn** in **Försvar** to place a crystal tower on open ground or in a wall. It fires automatically during raids. A snowflake and a shell of ice mark monsters that cannot move or attack for 2.5 seconds (1.2 seconds for Ganondorf). Towers spread their shots across different targets, giving archers and catapults time to hit them.

## Catapults

Drag **Försvar → Katapult** onto open ground. Each catapult turns to face nearby raiders, swings its arm and throws a boulder about every four seconds during battle. It can reach 32 world units and shoot over walls. A direct hit deals the most damage, and the impact also hits monsters within 3.5 units. Villagers, defenders and buildings are safe. The crew needs no ammunition or barracks. Multiple catapults prefer different targets when possible.

## Barracks and patrols

Place **Kasern** with its entrance facing a road. Two knights patrol the nearest accessible road, heading in opposite directions where possible. They pause to look around and return to their posts. Each patrol follows one road, including its bridges. Without a road the knights walk the open ground in front of the barracks. If the entrance is blocked they stand watch on the steps. Patrols are peaceful and leave the forest Bokoblins alone.

## Cross the river

Choose **Grusväg** and drag from dry land on one bank to dry land on the other. The water crossing becomes an arched timber bridge automatically. Both ends must reach dry land, and the route needs room for its railings. Check the preview and confirm once it turns green.

Villagers and dogs use the deck. Select either the bridge or its approach to remove the whole road. Undo restores both together.

[View a completed river crossing](docs/bridge.png)

## Harbour and fishing boats

Drag **Vägar & Vatten → Hamn** near the river. With **Magnet** on, the preview finds a nearby stretch of open shoreline and turns the jetty towards deep water. Rocks and trees on the quay and jetty are cleared on placement. The jetty must reach deep water, and it cannot cross a bridge or come too close to another jetty.

Select a harbour and use **− / +** to choose its fishing boats. Two boats tie up at the jetty head, and up to two more lie at anchor beside it where the river is wide enough. Each boat carries a seated fisher who casts a rod at the fishing spot. Each boat leaves its mooring, sails up- or downstream to its own fishing spot, stays a while and rows back. Boats turn before bridges and other jetties. A fishmonger carries the catch from the jetty head to the smokehouse. Undo reverses a change in the number of boats.

## Village life

- A small house has one resident and a large house has two. They step outside, use nearby roads or stroll in the yard, and return home. Dogs explore the area.
- **Torg** adds three merchants and two shoppers. Residents visit the bread stall, and porters from farms and harbors deliver produce and fish. Connect the entrances with a single road or leave a short, clear path between them.
- A farmer tends both rows of crops. Hens peck around the gate, and sheep graze where there is room.
- The blacksmith visits the hearth and works at the anvil. A water carrier makes trips to the well.
- Roads and bridges give residents routes to walk without adding people or animals.

These are ambient routines. Characters need no resources and never block construction or selection. Existing saves populate automatically. The settlement determines the cast and routes, and the animation clock restarts on reload.

## Forest Bokoblins

Look for smoke northwest and northeast of the starting meadow. Three Bokoblins live at each camp, and groups of two to four roam the woods. They keep at least eight small house widths from buildings, walls and roads. These groups stay in the forest. A separate raiding party can enter the village.

When a settlement gets too close, the fire goes out and the residents relocate to a safe forest route if one is available. The tent and supplies stay where they are. Build a structure, wall or road over the camp to clear it permanently. Undo restores the camp, while demolishing the replacement leaves the land clear.

[View the eastern forest camp](docs/forest-camp.png)

## Travel between maps

Press the map button in the top corner and tap a picture to travel. The map shows all six worlds where they lie around Hyrule Field, with a star for every raid won. Signs also stand above the miniature views of the other maps. Tap one to go there. They disappear when you turn away and during raids. Look east for Zora, northeast for Goron, southwest for the desert, west for Ganondorf's land and northwest for the mountains of Rito Village. Hyrule Field lies west of Zora, south of Goron and Rito Village, and east of the desert and Ganondorf's land. All destinations are available from the start. The house button and **R** return the camera to the town on the current map.

Travel saves confirmed changes and loads a separate scene. The village raid clock and forestry pause while you are away. The game remembers the last map and keeps a camera and up to 24 undo steps per map in one local save. Older saves migrate automatically. **Börja om från början** resets all six maps.

## Zora

Choose **Zora** on the map to load a land of lakes as large as Hyrule Field. You arrive by Stora sjön, with the pearl on its island and the palace below the great falls on the horizon. The palace is scenery. Explore the pools below the falls, the lily bay, the crystal hills, the rain forest, the coral lagoon and the drowned ruins.

Build on land and on water with the same tools as in Hyrule Field. Open **Hem & fiske**, **Magi** or **Borg**, drag a building out and release it when it is green. It stands on piles over the water and on a base of stone on land. Trees and stones make way. Drag a finished building to move it, or select it to rotate or demolish it. Select a tree or a stone to remove it.

Choose **Väg & bro** to draw freely. A road turns into a bridge when it reaches the water. Bridges can cross, branch off and end out on the lake, and houses can stand along them. Everything is free, saved and included in undo.

Choose **Borg → Mur** and draw a wall of pearl stone, on land or straight across the lake, where it stands on arches. Drag a **Vakttorn** to a wall or a corner, and a **Port** to a wall or a bridge. A spear warrior keeps watch on every tower, and the gates open for those who walk through. Swimmers pass under the walls and boats go around.

Monsters attack Zora too, mostly on rafts across the lake. Press **Välj anfall** to pick them yourself. A town with a **Vakttorn** is also attacked unasked. Residents hide until it is over, and damaged buildings are repaired afterwards. Victories are counted apart from the other maps.

- The lookout on a **Vakttorn** throws at anyone who comes close. A **Kristalltorn** in the town makes the throws twice as strong.
- Each **Helig källa** sends out three spear warriors, who swim to meet the rafts. It also heals defenders nearby.
- A **Mur** in the lake holds the rafts up. Bridges do not, since the monsters climb over them.
- Giants wade. Ganondorf stays in Hyrule Field.

A new town starts with a ring bridge around the pearl and two homes. In older saves, the houses and bridges from the former city move to the new lake and gather around the same ring. A house that no longer fits takes the closest free spot.

**Zora-bostad** adds a resident and **Zora-villa** two. They follow roads and bridges to work or to a neighbour, or swim if no road leads there. Every **Båthus** by the water has a fisher who rows out to quiet spots, casts a line and returns. Fish jump in **Fiskodling** pools and the gem atop each **Kristalltorn** sparkles. **Fyrtorn** is a lighthouse for show.

The stone bridge to Hyrule Field is permanent. Connect its landing there to a building entrance by road to bring visitors into the village. Any road width works. Removing the road stops visits.

Each **Helig källa** has three spear warriors on guard and sends as many to Hyrule Field. When a raid starts there, they cross the stone bridge and follow the connecting road to defend the village. Without a continuous road they stay behind. After the battle they return home and recover for the next raid.

Build a **Kristalltorn** in Zora, then select a village building and tap **Magi**. Tap the spell name to switch its appearance and effects off or on. [Magic upgrades](docs/zora-magic.png) are free in both modes. Towers shoot stronger arrows, walls resist damage, wells heal nearby defenders, forges empower melee weapons and the castle gains a shield each raid. Removing the last crystal spire leaves existing upgrades intact.

Connect the bridge by road to the entrance of a **Marknadstorg**. Two Zora merchants push carts of fish and crystals to the market and return with logs. These trips are purely visual in both modes and never change village stock.

[View the warriors crossing the bridge](docs/zora-guard.png)

## Rito Village

Look for the bell suspended between two snowy peaks northwest of Hyrule Field, or choose **Rito Village** on the map. The village climbs from the windmill on Kvarnvallen up the shelves of Vindberget, with homes on seven levels, a council hall halfway up and a post house right below the summit. Six hanging bridges join the shelves in a loop, and a path leads up from the square. Only birds reach the top. The town starts with 27 residents. You can move or remove the starting buildings and edit the roads. Older saves with an untouched starting town get the new one automatically. Edited villages are kept. Buildings that ended up on a cliff move to the closest level ground. Roads and walls on a cliff are removed. Explore the gold larches in the west, the crystal outcrops around Blåisen, the island between the branches of the river and the stone gateway to the south. Snow squalls briefly reduce visibility and speed up the windmills. They leave the village unharmed.

[View the village on Vindberget](docs/rito-village.png) · [Meet the seven bird designs](docs/rito-folk.png)

- **Hem** offers Fågelbo, Lofthus and Vindhall, with one, two and three residents respectively. Birds fly between the houses, over roofs and bridges, and stroll one way if there is a path. Draw **Väg** from one shelf to another for a hanging bridge, or across the ice from bank to bank for a cedar bridge. A bridge can't be too steep.
- **Byliv** offers Fjälltorg, Flygpost, Väderkvarn, Örtstuga and Pilverkstad. A courier flies from each post to the nearest other post, or to the windmill if there is only one. Couriers can cross the river without a bridge.
- **Borg** offers a timber palisade, watchtower, gate, Vinggarde and Frosttorn. Light raiders can glide over the river and land at the first fortification or building in their path. Lookouts shoot them in flight. Pilverkstad doubles lookout damage. Frosttorn freezes enemies, Vinggarde sends out two guards and Örtstuga heals nearby defenders.

Choose **Välj anfall** to start a raid. Automatic raids start only after the town has a watchtower, Vinggarde or Frosttorn. Victories and undo history belong to the village.

## Gerudo

Choose **Gerudo** on the map. The desert lies to the south-west, where a great ring of stone stands behind the hills. It is a map of its own, as large as Hyrule Field, with its own people and architecture. Enter through the south gate, between the two rows of bazaar stalls. The streets circle a giant sundial and lead to the palace. Four homes, a date garden and a fountain stand inside the walls.

A river of drifting sand runs through a channel in the rock and parts on its way south. A road drawn across it becomes a bridge. There are nine areas to find: oases with palms, red mesas with ramps up to their flat tops, hills of amber, a field of glass, a valley of cacti, a sunken city and long dunes. Houses can stand anywhere on firm ground, also on top of the mesas. Palms and stones make way for them.

- **Hem:** Kupolhus, Vindhus, Karavantält and Solpalats.
- **Handel:** Basar, Kamelgård, Dadelträdgård, Glasbruk, Bärnstensgruva and Brunnshus. Three camels walk from every yard to a bazaar, or to another building if there is none. Without a road they only go 45 metres.
- **Borg:** Mur, Vakttorn, Port, Spjuthall and Spegeltorn, all in the style of the desert.

Only women live here: weavers, merchants, herders, elders, guards and girls, each with colours and gear of their own. They are tall and strong, with patterned trousers, gold jewellery and bright red hair worn in high ponytails, buns or pigtails. Children chase each other around the sundial, and guards wear bronze and a rising sun on the brow.

Two sentries stand outside every **Port** and two on the steps of every **Solpalats**. They run out to fight like the spear bearers, but have less armour and strike with half the force. On their own they usually turn back a small band, while a larger one calls for real defences. They don't bring attacks on the town: raids still start by themselves only once you have built a **Vakttorn**, **Spjuthall** or **Spegeltorn**. Every **Basar** has two merchants and four customers. The customers carry baskets from stall to stall and walk on to the nearest other bazaar, or to a neighbour if there is none.

Raids follow the same rules as in Goron. A **Spegeltorn** gathers sunlight into a beam that burns one attacker at a time. A **Glasbruk** makes every mirror stronger. Two spear bearers march out from each **Spjuthall**, and a **Brunnshus** heals defenders nearby. One mirror holds off small bands. Two of them, or one with a glassworks, manage a larger one. Victories are counted on their own, and the town has its own undo history.

## Goron

Choose **Goron** on the map to load a volcanic landscape as large as Hyrule Field. You arrive by the fire on Eldslätten, with the volcano on the horizon. A river of lava runs through a channel in the ground and parts around an island. Explore the basalt forest, the glowing ore hills, the hot springs, the old craters and the ash dunes.

Building works as in Hyrule Field. Open **Hem**, **Gruva & smedja** or **Borg** and drag any building onto open ground. Release on green to build. With **Magnet** on, a building slides to the closest place that will do. Stones and basalt pillars make way for it. Drag a finished building to move it, or select it to turn or demolish it. You can also select a stone and take it away.

Choose **Väg** and draw freely in any of the three widths. A road across the lava becomes a basalt bridge from rim to rim. Start and end on firm ground.

Choose **Borg → Mur** and draw a wall of basalt and red rock. It follows the ground, also up the hills. Drag a **Vakttorn** onto a corner or a **Port** onto the wall, and it opens to make room. The iron bars of a gate rise when a resident walks through, and roads can lead in. A lookout stands on every tower.

Choose **Gruva & smedja → Räls** and draw from a mine to a forge or an ore mill. Begin and end on the buildings themselves, and the tracks find the doors. The hint tells when the line is complete. A cart then carries ore there and rolls back empty. Rails cross roads and lava, can be laid in several stretches and can share a track near the forge. The carts are for show.

Monsters attack Goron as they do Hyrule Field. Press **Välj anfall** to pick them yourself. A village with a **Vakttorn**, **Kanontorn** or **Krigarhall** is also attacked now and then. One without any defences is left in peace until you ask. Every defence has a part to play:

- Walls and gates stop the attackers and take more damage than houses.
- The lookout on a **Vakttorn** throws stones at anyone who comes close.
- A **Kanontorn** turns towards its target and fires over the walls.
- Two warriors from each **Krigarhall** run out to fight. A **Lavasmedja** makes their hammers hit harder, and a **Varm källa** heals those who fight nearby.

Everybody else curls up like a boulder until it is over. The village then mends itself for free. Victories in Goron are counted on their own. From twelve buildings a stone giant leads the attack.

Every home brings a resident who walks to work, to the fire or to a neighbour, also across your bridges. Others mine, smith, train and bathe. All buildings are free, saved and included in undo. They don't affect Hyrule Field.

A town built inside the volcano in earlier versions moves to the plain around the fire. Every house comes along.

## Ganondorf's land

Choose **Ganondorf** on the map, or the sign beside the castle on Hyrule Field's western skyline. Here you build the other side's town. The castle hangs in its storm to the north, and a river of malice runs from the crater below it, past the town and around a giant sword stuck in the ground. Explore the thorn forest, the crystal heights, the poison swamp, the dead forest and the burial mounds. The road east crosses the malice on a bridge of bone and passes two stone guardians on its way to Hyrule.

The town starts around a violet fire, with a keep, homes, a night market and a wall towards Hyrule. Everything can be moved or removed. **Hem** has homes for Bokoblins, Moblins and trolls, and the keep. **Byliv** has a night market, a witch's hut, a boar pen, a mushroom garden, a forge and a crystal mine. **Borg** has walls, towers, gates, a war camp and a tower with an eye that looks around. **Väg** draws roads and bridges.

The monsters live here. Bokoblins and Moblins go to work and shop at the market, three warm themselves by the fire, Lizalfos keep watch in the towers and Ganondorf walks between his keep and the square. The first troll cave houses Hinox and the second Stenjätte.

**The raids are reversed.** Knights of Hyrule, Gerudo, Zora and Goron attack, each from the direction of their own land. A small town meets one people at a time, and a larger one meets several at once. From 12 buildings a knight captain leads them. At the alarm the Bokoblins and Moblins with a job in the militia take up arms, and the others hide. Guards at the gate and the war camp fight at full strength. Ganondorf throws dark orbs, Hinox heals those around him and Stenjätte strikes everyone in front of it. The eye tower burns one attacker at a time, and the witch's hut heals defenders nearby. A dark forge strengthens weapons, and a crystal mine strengthens the eye and the lookouts. Press **Välj anfall** to pick the attackers yourself. There you can also send Link along, who is faster and hits harder than the captain. He never comes on his own. Automatic raids wait until the town has a tower, an eye tower or a war camp.

[View Ganondorf's town](docs/ganondorf-town.png)

## Ganondorf and the western pass

Tap the castle on the western skyline of Hyrule Field to visit it. It floats above the crater it was torn from, under a slow whirl of violet storm clouds. His land begins where the grass turns to ash. Malice runs out of the crater between black peaks and two stone guardians, with crystals, thorns and dead trees around it. The sky darkens only while you visit. Ganondorf stands between two guards at the gate and signals when he sends a patrol to raid the village. The camera can travel beyond the western edge of the building area. Use the house button or **R** to return to the meadow.

[View Ganondorf with his guards](docs/ganondorf.png) · [See the floating castle and his land](docs/ganondorf-west.png)

Tap the sleeping guard, the towers or Ganondorf himself to see how they react. Lightning always swells and fades softly, at least three seconds apart, and is left out with reduced motion.

From 12 buildings, a magic bridge lights up stone by stone during the warning, and Ganondorf leads his escort down to the pass. The bridge goes out when everyone is home. They hurry through the pass, then slow down for battle. His castle pulses red during the ten-second warning and his portrait appears in the banner. He fires dark energy orbs at defenders and buildings from a distance. Defeat him and he runs back through the pass and up the bridge, the remaining trolls retreat and the next automatic raid is delayed by five extra minutes (10–15 minutes of peace after repairs). A timeout gives the usual 5–10 minutes.

## Volcanic eruptions

In every other spell of peace, roughly halfway through, Ganondorf raises his arms at the fortress and hurls dark energy at the volcano. Smoke thickens, the ground trembles and lava bursts from the crater for about 20 seconds. The first spell of peace in a new village is calm. An eruption never overlaps a raid. Tap the notice to turn the camera to the mountain. While Ganondorf casts the spell, the camera rides along with it instead.

Visit Ganondorf's fortress and press **Väck vulkanen!** to start an eruption in Hyrule Field. The camera follows the spell to the crater. Touch the screen, scroll or press a key to skip the ride. Reduced motion leaves it out. The button is disabled during raids and in the last minute before one. **Välj anfall** is disabled during an eruption.

From 12 buildings, three lava bombs strike the village. Red rings show where they will land. One hit in three is a direct one, with a larger bomb, and destroys the building. The others take 25% of its health. The buildings mend themselves once the last bomb has landed. The other bombs land harmlessly in the woods, as they all do in smaller villages. The volcano in Goron only smokes so far. Reduced motion turns the trembling off.

## Monster raids

Once the village has a building, trolls approach after a random five to ten minutes of play. Roads and wall segments do not count toward village size. The troll on the banner walks towards the house as the time runs out. During a raid it walks towards the sun, when the night ends. The banner counts down ten seconds and shows the number of trolls. Each group has a direction arrow and a gold marker above its leader.

| Buildings | Usual party size | New arrivals |
| --- | --- | --- |
| 1–5 | 2–3 | Bokoblins |
| 6–10 | 3–5 | Fast Lizalfos with less health |
| 11 | 5–8 | Slower, tougher Moblins |
| 12–20 | 5–8 | Ganondorf leads every raid |
| 21–35 | 8–12 | A Boss Bokoblin can join Ganondorf |
| 36+ | 12–18 | Larger parties |

Press **Välj anfall** beside the countdown to pause the timer. Every tap on a monster puts one more in line, up to 18. Tap one in the line to send it away. There is only one each of Ganondorf, Stenjätte and Hinox. **Litet**, **Stort** and **Jättestort** make the line 3, 8 or 18 long, using the troops already in it. New picks then swap places with someone in the line. Press the size again to let go of it. **Slumpa** picks monsters at random and keeps the chosen size. Press **Anfall nu!** to begin. The raid is exactly the line you see, regardless of village size or wins. Stenjätte strikes buildings for triple damage every 2.4 seconds. Hinox heals nearby allies every six seconds while they are hurt. These two bosses appear only when picked. An army of 12 or more attempts to attack from two sides.

The table above describes automatic raids. Each village keeps its base roll across saves. Each victory adds one troll to that roll, capped at eight extra trolls or the tier’s maximum base size, whichever is smaller. Defeating all enemies or Ganondorf counts as a win. Timeouts leave the level unchanged. Wins are saved independently of building undo and cleared on world reset.

From 11 buildings, 30% of automatic raids attempt to approach from two sides if terrain permits. Ganondorf replaces one Bokoblin from 12 buildings. From 21 buildings, a quarter of raids include a Boss Bokoblin. The group is set when the warning begins. Ganondorf rises from the fortress, glides along the route and lands as the ten-second warning ends. He walks during combat and flies home after the battle.

During battle, close the build menu and tap **Blixt** or **Eldklot**, then tap a highlighted monster. Lightning hits one enemy and recharges in two seconds. A fireball follows its target and explodes among nearby enemies, recharging in four seconds. Missed taps cost nothing. Neither power hurts allies or buildings. Tap the active power again to stop aiming. Dragging and pinching still move the camera.

Knights respond automatically and archers defend from their towers. Walls and gates intercept trolls and take less damage per hit. Red and green bars show remaining health. A beaten monster flashes white, somersaults away from the blow, lands on its back, darkens and bursts into violet smoke and gold stars. Stenjätte and Hinox sway and topple in a cloud of dust before a larger burst. Ganondorf is engulfed by a burst and then flies home. Reduced motion removes the somersaults, flash and stars. Beaten defenders disappear in a puff of smoke. When a structure collapses, trolls can cross the rubble and attack the next building. The battle clock starts after the warning and counts down from three minutes. Defeating all trolls ends the battle early. When time runs out, survivors stop attacking and run back to the forest.

Smoke and a repair bar mark damaged structures. Ruins stay in place until the battle ends. Repairs start automatically while survivors retreat. Each building recovers at a rate of one full health bar per 30 seconds. All defenders return to their patrols. Raids and damage are temporary and do not change saved buildings or undo history. Reloading starts a new peaceful interval.

## Controls

| Action | Touch | Desktop |
| --- | --- | --- |
| Pan while exploring or previewing a building | Drag the ground with one finger | Left drag on the ground, middle drag, WASD |
| Pan while drawing roads or walls | Drag two fingers together | Middle drag, WASD |
| Move a building or preview | Drag the building and release | Left drag on the building and release |
| Zoom | Pinch or spread | Mouse wheel |
| Rotate camera | Twist with two fingers | Right drag horizontally, Q / E |
| Tilt | Tap the bird to look straight down and back, or drag it up and down | Right drag vertically, up / down arrows |
| Select | Tap an object | Click an object |
| Rotate building | Tap the building, then **Rotera** | Click **Rotera** or press R in preview |
| Clear selection or cancel | Tap open ground to deselect or × to cancel | Click open ground to deselect or press Escape |
| Undo | Tap the return arrow | Ctrl Z or ⌘ Z |
| Go home | Tap the house. Its red needle points north | Click the house or press R in exploration |

Open **För föräldrar → Kamera** from the map to adjust tilt (5°–90°), direction, zoom and field of view (32°–80°). **Low**, **45°** and **Overhead** change only the tilt. Zoom keeps the chosen angle, including in a straight-down view. The camera lifts over nearby obstacles while keeping the chosen zoom.

Two-finger camera gestures remain available during construction. Outside road and wall drawing, dragging two fingers vertically also tilts the camera. Open **Så gör man** on the map for a picture guide, or **För föräldrar → Alla kontroller** for the full list.

## Local saves

Forestry jobs, confirmed changes, the last 24 edits, world seed, snapping preference and camera are saved in this browser's localStorage under `hyrule-settlements`. Reopen the same URL on the same device to continue. Different devices, browsers, hostnames and ports have independent saves. A warning appears if storage fails. Changes to a preview remain temporary.

**För föräldrar → Börja om från början** resets all six worlds, raid progress and undo history. Hold the red button for 2.5 seconds to confirm. This also restores removed natural objects and the original camera.

## Project layout

- `src/world/field.ts` defines the height function, river course, seed and natural object locations.
- `src/world/Terrain.tsx`, `Vegetation.tsx` and `Landmarks.tsx` build and animate the field. Vegetation uses instancing. Scenery uses batched, vertex-coloured geometry and a cached shadow map.
- `src/build/planning.ts` defines the catalog, rotated footprints, terrain tests, snapping and road sampling.
- `src/build/roadSurface.ts` draws a shared dirt surface with shading along its outer edges. `src/build/roads.ts` keeps separate meshes for previews, picking, highlights and timber bridges. The saved waypoints determine the same bridge height for walkers and the mesh.
- `src/build/models.ts` creates the geometry used by both `Settlement.tsx` and `thumbnails.ts`. The latter renders the toolbar illustrations once in the game's WebGL context.
- `src/life/eruption.ts` holds the timeline, bomb targets and damage of an eruption. `src/world/EruptionEffects.tsx` draws it from the age alone.
- `src/life/forestry.ts` handles harvesting, regeneration and delivery. `src/life/walking.ts` finds paths for workers and raids.
- `src/life/fleet.ts` plans each fishing boat's voyage along the river. `FishingBoats.tsx` animates them.
- `src/life/routines.ts` plans walks and work stops from the confirmed plots and road curves. `VillageLife.tsx` animates the doors and instanced figure parts from `figures.ts`.
- `src/input.ts` handles gestures and picking. `CameraController.tsx` smooths camera movement and applies terrain clearance in the render loop.
- `src/store.ts` manages the committed world, undo stack and transient interactions. `src/save.ts` checks the versioned save before restore.
- `src/Hud.tsx` and `src/build/Toolbar.tsx` render the DOM interface.
