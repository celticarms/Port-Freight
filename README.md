# Port Freight for DROPNAUTS

Run freight with the Kestrel, Mule and A-06 Albatross. Bring supplies or food up from your colony, deliver supplies to a surface base, or fly cargo to market.

![Port Freight and the A-06 Albatross](local.freight/preview.png)

Freight can now start when another mod changes standard Storehouse capacity. Each completed Bulk Warehouse adds 3,000 supply spaces. With two basic Storehouses and three Bulk Warehouses, a standard colony can hold 10,000 supply.

Updated for Steam build 27749666. Freight and Colony runs now show which aircraft are ready, busy or queued. Both pickers show colony and market limits in units per trip, with the current trip first.

## Start flying

1. Download **Port-Freight-0.8.9.zip** from Releases. Extract it into the folder opened by **Mods → Open mods folder**. The manifest should be at `local.freight/mod.json`. Use a single copy if you also subscribe on Steam.
2. Enable **Port Freight**, allow **Run Code** and select **Reload mods**. Check permission again after each update. Keep a separate save.
3. In orbit at a market port, open **Trade → Freight**. Select a ready aircraft and choose **Max** to see its fitted limit.

| Stock aircraft | Market capacity |
| --- | ---: |
| Kestrel | 180 |
| Mule | 400 |
| Albatross | 600 |

## Bulk Warehouse

Build a **Bulk Warehouse** at a surface colony in **Core → Other**. Each one costs 900 supply and adds 3,000 supply spaces and 3,000 refrigerated food spaces. That is the same cost per space as a Storehouse. Two regular Storehouses raise the standard supply limit to 1,000 so you can afford your first one.

Leave a 28 × 24 plot clear. Warehouses stack, store surplus food and replenish the pantry automatically. Check the levels in **Colony runs**. The Albatross collects refrigerated food first. Empty the cold store and bring supplies within ordinary limits before disabling Port Freight.

## Assign a colony flight

Open **Trade → Colony runs** on your megaship or **Air support → Colony runs** at a surface colony. Choose an aircraft, cargo direction and quantity. Use **Send now** for a single trip, or select a repeat interval and **Start schedule**. You can assign a different aircraft to each colony.

Each tier adds 25% of fitted cargo on colony runs. At tier two a stock Kestrel carries 135 and a Mule carries 300. Increase **Up to** and update the schedule to use the extra space. The higher limits in the table above apply to the market. The Albatross can collect up to 600 units before upgrades. It can hold or divert on approach and waits for a clear ramp before taking off.

A scheduled assignment replaces that colony's regular pickup timer. **Stop schedule** restores the earlier interval. Stop assignments before removing the mod.

## Bring a colony shipment aboard

Buy the Albatross for 900 CR and 225 supply or charter it for 25 CR per successful trip. The megaship needs room for the incoming shipment. An 800-unit hold with 200 or fewer supply aboard can take 600 if no other cargo is incoming.

From your surface colony, choose **Air support → Albatross → Cargo Pickup**. Use a dedicated pad, choose **Land on Mule pad**, or select clear ground. For automatic fallback, check **Allow Mule Pad** in **Colony runs**. Watch the return from **Vehicle Deck → Albatross → View Albatross**.

## For modders

The native market now handles Mule flights. Start with [main.js](local.freight/main.js) and try the Swift charter example in [charters.js](local.freight/charters.js). The registration event adds a market option. The comments explain how to connect an owned aircraft to colony runs, landing and docking.

## Compatibility

Designed for the Steam build **27749666**. The mod uses internal game functions that may change with updates. Single-player was tested. Co-op is unverified and does not reserve an Albatross berth. Before disabling the mod, finish flights and reduce stored supply to the capacity available without the mod.

The [player guide](local.freight/README.md) covers upgrades, RP payments, cargo limits, docking and save behavior. The game supplies the stock Kestrel and Mule hulls at runtime. The package includes the Albatross and add-on fittings.

By celticarms.
