# Port Freight 0.8.9

Fly supplies and food to market, send cargo to a surface base or collect a load from your colony. The A-06 Albatross starts at 600 cargo and has its own aircraft model, ground pad and Vehicle Deck controls.

**Compatibility** — DROPNAUTS Steam build 27749666. This build awaits in-game verification. This mod needs **Run Code** and uses game functions that can change with updates.

## New in 0.8.9

Changing standard Storehouse capacity no longer prevents Freight from starting. Each completed Bulk Warehouse adds 3,000 supply spaces on top of the existing capacity. With the default 400 base and two basic Storehouses, one Bulk Warehouse gives 4,000 total, two give 7,000 and three give 10,000.

## Changes in 0.8.8

Updated aircraft controls and 3D previews for Steam build 27749666. Allow Run Code again after updating.

## Changes in 0.8.6

Each aircraft shows its maximum units per trip with the current route first. A stock Mule carries 200 units on a colony run and 400 on a market run. A tier 2 Kestrel carries 135 and 270 respectively. A tier 1 Albatross carries 750 on either run. Actual loads still depend on inventory and storage.

## Changes in 0.8.5

**Trade → Freight** and **Colony runs** show aircraft availability beside capacity. Check for **Ready**, the current flight and its estimated return when known, queued orders or a reason the aircraft cannot leave. Both lists refresh while open. You can inspect busy aircraft and still assign a future schedule. The game checks the flight again when it launches.

Vanilla's **Dedicated job** setting filters automatic assignments. Selecting a ship for a Freight run leaves that setting alone.

## Changes in 0.8.4

- **Allow Mule Pad** lets an Albatross use a free Mule Pad for a single colony run or a schedule. In **Air support → Albatross**, choose **Land on Mule pad** for a direct call.
- Landing checks use a building’s footprint. A wall beside the landing zone can stay in place when the aircraft and its ramp clear it.
- Schedules survive a temporary loss of the colony list or a rebuilt pickup timer. The colony selector marks scheduled sites. Recreate any assignment already erased in an earlier version.
- Purchased cargo tiers now apply to Kestrel and Mule colony runs. The upgrade screen shows colony and market amounts separately.

## Changes in 0.8.3

When Clear Light is enabled, the game now loads it before Port Freight. This gives Clear Light time to detail the Kestrel hull before Freight fits the cargo hardware. Clear Light remains optional. With Airfield Graphics enabled, the order is Clear Light → Port Freight → Airfield Graphics.

## Changes in 0.8.2

Port Freight now sends the Mule through the game’s own market dispatcher. The game handles its port exemption and base carrying limit. Freight still lets you choose the aircraft and apply cargo upgrades. After updating, allow **Run Code** again and reload mods.

Start with [main.js](main.js) to follow the Albatross through the mod. See [charters.js](charters.js) for a companion mod that registers a market charter. Ownership, landing and docking each need separate code.

## Install or update

Use one copy of Port Freight. A manual installation takes priority over a Workshop subscription.

- **Workshop** — Subscribe and restart the game after Steam finishes downloading.
- **Manual** — In **Mods**, choose **Open mods folder**. Close the game and extract the ZIP there. The manifest should be directly inside `local.freight/mod.json`. Keep a backup of any previous version outside the mods folder.
- **Both** — Enable **Port Freight**, allow **Run Code** and choose **Reload mods**. Recheck permission after updates. Keep a separate save before trying the mod.

For a first 600-supply pickup, make sure the megaship has 600 **free** supply spaces. The standard starting hold fits 400 total. Installing two hold upgrades raises that to 800. With 200 or fewer supplies aboard, the full load will fit if no other shipments are incoming.

## Fly a market run

1. Enter orbit over a market port. Open **Trade → Freight** on the ship panel.
2. Pick a ready aircraft, enter a quantity or choose **Max**, then **Buy** or **Sell**. Prices are per unit.
3. The built-in **Market** screen lists standard fleet flights and lets you recall outbound ones. Use **Freight** to cancel an Albatross or other charter flight.

## Assign colony runs

Open **Trade → Colony runs** on the megaship or **Air support → Colony runs** at your colony. Choose the colony, aircraft, direction and amount. Each run carries one resource. Collect food or supply, or send supply down from the ship.

- **Send now** places one order. Kestrels and Mules use the game's own flight orders, require pilots and use fitted cargo plus purchased tiers. Their market limit is higher. The Mule needs a Mule Pad. Use the separate **Air support → Albatross** control to land on open ground.
- **Start schedule** assigns one repeating order to this colony. The first flight is due after the interval you choose, from one to fifteen minutes in orbit. Different colonies can have different aircraft. Recurring orders require an owned aircraft. If a pilot or aircraft is unavailable the order waits for it. Leave enough stock for the colony.
- A schedule temporarily replaces the colony's regular pickup timer. **Stop schedule** restores the earlier interval. Turning regular pickups back on pauses the assignment. Choose **Update schedule** to put Freight back in control. Stop custom schedules before disabling the mod.
- If a pad is blocked, **Colony runs** holds the order until there is a compatible landing spot. Cancel a waiting order in the same panel. By default the Albatross tries its own pad, then the main pad. Check **Allow Mule Pad** before sending or scheduling to try a free Mule Pad between those two. An incoming or parked Mule has priority. If traffic blocks the approach, it hovers and can divert after six seconds. When its ramp is down, it waits for a clear exit. A lost or demolished landing zone can still cancel a flight.
- At a colony outside tactical view, an owned Albatross uses a timed transfer to a completed pad. It checks available stock and storage on return. Leaving orbit cancels unsettled transfers. A charter can be dispatched from the active site only.

## Store an entire harvest

Build a **Bulk Warehouse** at a surface colony in **Core → Other**. Leave a clear 28 × 24 plot. Each completed warehouse adds **3,000 supply spaces** and **3,000 refrigerated food spaces**. The 900 supply price uses the Storehouse rate of 45 per 300 spaces on both sides. With the standard 400 supply limit, two ordinary Storehouses give you room to pay for the first one.

The normal supply counter includes the warehouse. Open **Colony runs** for the cold store and pantry counts. The warehouse keeps the pantry near 90% full while space and food are available. It stores the surplus and feeds it back as the colony eats. The Albatross can lift food directly from both stores, drawing refrigerated cargo first. Kestrels and Mules load from the normal pantry.

Warehouses stack. A wrecked or removed building adds no capacity. Excess refrigerated food can still be collected or returned to the pantry. Empty cold storage and bring supply within the ordinary limit before disabling the mod. Keep **Run Code** enabled for storage to work. The game uses internal storage rules that may change in future builds.

## Buy an Albatross

In **Trade → Freight → Cargo upgrades**, choose **Buy Albatross**. Review the cost and confirm once. You can also buy from the Albatross tile at a port. The purchase costs 900 CR and 225 supply. It includes a crew and permanently removes the 25 CR charge on market runs, ground deliveries and pickups in this campaign. The aircraft must be idle to buy or upgrade it.

An owned Albatross appears in Freight and on the **Vehicle deck**. Ownership is stored as a tier in the campaign capacity field. Old saves keep the rental option until purchase. The Albatross uses its own 150-second market route and ground call-in. It remains a crewed cargo aircraft without combat or pilot controls.

## Watch the Albatross fly

In the ship view, open **Trade → Freight → View Albatross** to center the camera. To see the whole trip, pause before dispatching a market run, click **View Albatross**, then resume at 1×. Watch the fans start, the aircraft lift clear of the pad and the engines light. The Albatross comes back into view during the final seven seconds, turns and settles on the deck. The camera stays at the berth while the aircraft is away.

Open **Vehicle deck → Albatross** to inspect the aircraft, see its cargo capacity and flight status, change large berths while docked or open Freight. In solo play your owned aircraft occupies a vacant large docking-arm pad or the command hangar. It keeps its berth during sorties. When all large berths are taken it holds off the stern until one opens. The flight can still run. A charter appears only for its trip.

The mod uses the private ship renderer and dock records in this build. The save keeps the preferred berth in `mod:local.freight:parking`. The runtime reservation is rebuilt from ownership on load. In co-op the display is visual only and manual reassignment is unavailable.

## Aircraft details

Select an aircraft in Freight and drag the preview to rotate it. The A-06 model has animated fans, a ramp and a pallet. The Kestrel and Mule keep their game hulls and receive separate Blender-built fittings on their stock models. The game supplies the base aircraft at runtime. Another mod that replaces either hull can prevent its fittings from appearing. Only original additions are included here.

## Fleet flights

The starting maximum is twice the selected aircraft's fitted cargo. A stock Kestrel takes 180 units, a cargo shuttle 320 and a Mule 400. A Mule with a troop cabin takes 340. Storage, stock, market depth and credits still apply. Buy orders allow for other incoming market flights. Leave enough space until the aircraft docks.

Assign a pilot and make the aircraft available first. A Mule can fly to a market port without a pad. Normal landing rules continue to apply everywhere else. The standard market buttons and auto-sell keep their original dispatch logic.

## Cargo upgrades

Open **Trade → Freight → Cargo upgrades** even when away from a port. Each owned freight aircraft and the megaship supply hold have separate tiers. Choose **Review** to see the benefit and payment before installing. Cancelling is free.

| Tier | Cost | Bonus | Stock Kestrel colony | Stock Mule colony | Stock Mule market | Albatross | Extra hold space |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 250 CR + 25 RP | +25% | 112 | 250 | 500 | 750 | +200 |
| 2 | 500 CR + 50 RP | +50% | 135 | 300 | 600 | 900 | +400 |
| 3 | 750 CR + 75 RP | +75% | 157 | 350 | 700 | 1,050 | +600 |

The bonuses shown are cumulative. Each aircraft keeps its own tier through cabin changes. Upgrades apply to **Freight** market runs, **Colony runs** and Albatross ground calls. A fleet aircraft carries one fitted load on a colony run, rounded down after the bonus, and twice its fitted cargo before bonuses on a market run. The Albatross has the same limit on both. A saved schedule keeps its requested amount. Raise **Up to** and choose **Update schedule** to carry more.

The hold bonus stacks with cargo rooms and increases supply storage only. You need more than the upgraded 1,000-unit starting hold to carry a full 1,050 supply. Food storage and rented aircraft capacities stay the same.

Payment uses unallocated RP and then the food, supply and credits research reserves. If those fall short, the review shows how much progress the current project would lose. Only the explicit research payment button can spend this progress. Research continues on the same project with its queue and allocations intact.

## Charter flights

Before purchase, you can hire an Albatross for 25 CR per successful delivery, up to 600 units. Only one job can use it at a time. The game now supports `CRAFT` additions. This version keeps the existing charter and ownership records so a saved Albatross does not become two aircraft.

A charter settles through the game's market when it returns. It reserves no credits or goods in advance. Stay in orbit and keep the necessary stock or credits available. A partial trade pays the full charter fee. Cancellation, a failed trade or departure before delivery costs nothing. Only one contract per charter aircraft can run at a time.

## Call down the Albatross

1. In tactical view at a surface base, keep your megaship in orbit above the site. Open **Air support → Albatross**.
2. Choose **Deliver supply** to send supplies down from the megaship. At your colony, choose **Cargo Pickup → Supply** or **Food** to take cargo back up. Check the direction and available space, then set a quantity.
3. Use **Land on Albatross pad** for the preferred pad. If it is missing, unfinished, damaged beyond use or blocked, the shortcut offers a clear main pad instead. Use **Land on Mule pad** to choose a completed, clear Mule Pad directly. **Choose landing spot** still lets you pick any clear, level ground or aim at a completed pad. The green outline includes space behind the ramp. Click to confirm. Esc or right-click cancels placement.
4. Run the simulation and keep the area clear. The Albatross lands, lowers its ramp, moves the pallet and takes off automatically. Deliveries transfer at unloading. For pickups, stay on site until the aircraft returns to the megaship. Successful rentals cost 25 CR per trip, including partial loads. Owned flights are free.

Build an **Albatross Pad** in **Core → Other** for 160 supply on a clear, flat 32 × 32 m plot. One per site. Its A marking identifies it from the air. The Mule still requires a Mule Pad for surface calls. An Albatross can share it when you opt in. No pad is required for manual Albatross landings.

Pickup moves one resource per flight. **Max** can empty a colony's stores. Leave enough food for the colonists. The flight can carry up to the aircraft limit, the available colony stock and the remaining space in the ship's hold or pantry. Stocks stay available during flight. If supplies run low or another flight takes up space, only the amount still available and able to fit transfers on return. An empty trip is free.

Ground calls use the host's active tactical scene. Leaving the site or reloading a save before the transfer cancels the call without charge. A completed transfer is part of the ordinary ship and ground stocks. The landing uses the game's private model loader, placement and stock functions for this build.

## Adding a market aircraft from another mod

Add `"deps": ["local.freight"]` to the companion mod's manifest and allow both scripts. Emit the registration during setup using an ID in your own namespace. This event is provided by Port Freight. It is separate from the base game's table loader.

```js
export default function setup(api) {
  api.emit('local.freight:register', {
    id: api.id + ':swift',
    label: 'Swift',
    cargo: 125,
    seconds: 50,
    fee: 10
  })
}
```

Use a unique ID, a label of up to 48 characters, positive whole numbers for cargo and round-trip seconds, and a nonnegative whole credit fee. The Swift example takes up to 250 units. Registrations run during setup and consume no random draws.

## Saves, co-op and removal

- Begin with a separate test campaign. Fleet flights use standard game orders and string aircraft IDs in saves. Charters use `mod:local.freight:charters`. Schedules use `mod:local.freight:routes`. Upgraded remote pickups carry a temporary `mod:local.freight:lift` marker on their flight until loading. Cancel outstanding charters before disabling mods. An overdue charter is discarded on reload.
- Older campaigns start at tier zero. Tiers use `mod:local.freight:capacity`. The hold bonus depends on a private hub calculation. Before disabling the mod or script permission, finish flights and reduce supply to the unmodified capacity. The game can discard excess supply when recalculating storage.
- In co-op only the host can dispatch, cancel or purchase upgrades here. All players need the same mod files, order and script permissions. Two-player behavior remains unverified.
- The script uses private flight, market and ship panel functions on this build. All fleet flights use their normal string IDs, including Mule market launches. No game files, global pad rules or craft tables are edited. A game update may disable the mod until the bindings are checked again.
