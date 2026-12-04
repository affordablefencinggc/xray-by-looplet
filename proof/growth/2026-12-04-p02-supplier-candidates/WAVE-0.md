# P-02 wave 0. Supplier filters on returned catalogue links

The November 11 chief order places P-02 first after structural work. The register requires that results show the selected country, supplier and search timestamp. At base `27d318a32b291725326c0200c417ef31f90eaf33`, the normal search sends a supplier domain to the provider but the result adapter retains every valid returned catalogue domain. With AU, Brisbane and one selected synthetic supplier, an injected two-catalogue reply displayed both suppliers under the single selected-supplier heading.

The existing adapter is pinned by X-14. New selection logic and tests live under `src/studio/procurement/`. The parent owns the minimal adapter connection and the X-14 proof. No provider credential or live catalogue is needed for this check.

## Predictions before coding

- Selecting supplier-a.example admits its exact host and its actual regional shop subdomain. An unrelated catalogue, a similarly named independent supplier, and a sibling of a specifically selected branch are outside that selection.
- Excluding a supplier removes its exact host and descendants. An empty filter retains the ordinary link order and the adapter's established exact-string duplicate handling.
- A catalogue reply can begin with unrelated links. They do not consume the local result limit. Repeated links do not displace a later qualifying one. Query parameters and fragments can identify different products and remain distinct.
- The response remains bounded to the existing one provider call and does not invent additional pages or candidates. Browser/summary coverage belongs to the parent campaign.
- The independent offline check must turn red if supplier matching is removed or the result limit is applied before eligibility.
