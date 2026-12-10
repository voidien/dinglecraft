## What changed (2026-12-10, test-save-fixtures)

Five committed save fixtures in `tests/fixtures/saves/` (3-6 KB each) and a new suite, `tests/world/w_saves.js` (core group, quick tier, 42 checks), that loads each into the current build. This is the last prep change of the content cleanup's Phase 2 (`docs/CONTENT_AUDIT.md` §2.4, §7): every switch from here on must keep these worlds loading.

- **Four were written by the shipped 6.9 build** (Release 1.0, commit 5c4fa03, which still rebuilds byte for byte), so they hold exactly what Dan's last version wrote:
  - `v69_over`: edits, chests (dungeon loot and a player's own), an enchanted, worn stack and a drop left in the Nether;
  - `v69_purg_trunk`: a Stage Door and an abandoned run's Stage Trunk;
  - `v69_purg_inside`: saved inside Puppet Purgatory;
  - `v69_malg`: Malgorath met (the generator marks the meeting; the fight is out of scope).
- **`v610_ships` was written by 6.10:** one ship with a Helm and a Floor Magnet.

`tools/saves/make_saves.js` remakes them from any checkout (`node tools/saves/make_saves.js <checkout> old|ships <out dir> [one name]`); its header shows how to build the old version in a worktree.

**The checks:** each fixture loads and plays 60 frames in the dimension it was saved in. Its inventory comes back stack for stack, every saved edit is held and reads back near the player, chests keep their contents, the stash, door, trunk and inside run, Malgorath's meeting and the ship's 17 blocks come back, and a save and reload gives the same edits, inventory and stash. Seen to fail with the core's stash load removed.

**What it does not cover:** a fixture from a real played world. A browser export by the owner (Export World) would add one, privacy-scanned first, since saves carry AI-player chat.
