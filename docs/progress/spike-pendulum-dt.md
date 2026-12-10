## What changed (2026-12-10, spike-pendulum-dt)

- `docs/SHIP_PHYSICS.md` (8.2, 8.3, the limits): the pendulum's energy loss, measured again. "Back up to 19.77 of 20
  after 8 s" was its first turning point; after 8 s it turns at 19.06, 31% of its swing's energy gone at 60 Hz (19% at
  120 Hz, 11% at 240). The cause named, "the split impulse and few iterations", was half wrong: 20 iterations give the same
  numbers as 6, and the error falls with the step (the joints' split impulse is always on, so it was not measured
  apart). The 5% short period is the swing shrinking: a 10° swing
  keeps time (-0.07%), and the period error falls with the step (2.9% at 120 Hz, 1.7% at 240, 0.46% at 960). A probe only; no
  code changed.
