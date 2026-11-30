# Known Drivers

## Source

- `lib/orders/knownDrivers.ts`

## Responsibility

Defines the deploy-time canonical driver registry used by the booking archive. Each entry has a stable filter id, display name, and an alias list that can be extended when recurring legacy spellings are found.

## Exports

| Export | Description |
| --- | --- |
| `KnownDriver` | Describes one canonical driver and its aliases. |
| `KNOWN_DRIVERS` | The canonical drivers (Gints, Otto, Pajuris, Marcis, Andrei, …) with their prod spelling variants as aliases. Multi-word names/aliases (`Rais team`, `Vadims Pjankovs`, `Nordline AS`) are kept whole when splitting space-separated values; every other space splits drivers. |
| `RUN_TOGETHER_DRIVERS` | Normalized keys of two drivers written with no separator (`ottopajuris`, `gintsritvars`) mapped to the driver ids they stand for. |
