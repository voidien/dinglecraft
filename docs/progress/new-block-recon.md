## The new-block skill's two unknowns, answered (2026-12-09, new-block-recon)

- **A new tile's Hyperreal side:** nothing to do. The Hyperreal shader reads a lookup row per OG tile index, found by
  name through `Tl` (`tpLutBytes` in `src/texpacks/tA_assets.js`), so atlas order never matters. A tile the pack's
  manifest does not name keeps layer 255, and the shader samples its OG atlas pixels. A block with `cross` or `wt` in
  `DEFS` gets the up-normal flag whatever the manifest says. New Hyperreal art is a repack, blocked by the html size cap
  for now.
- **The creative inventory:** the palette (`openModal('creative')`, `src/ui/p06d_modal_inventory.js`) lists every
  `DEFS` id but air and bedrock, leaving out any with `hide`, and shows `pg` (Puppet Purgatory) ids only in that
  dimension. A new block appears there by itself; `hide` keeps one out.
- `HANDOFF.md`'s Phase 3 item says so. The skill itself is still to write.
- Docs only.
