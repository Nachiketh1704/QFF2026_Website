# Teleport Corrections

**Category:** Quantum, medium  
**Points:** 250

A lab teleported a message one bit at a time, then lost the notes on how to undo the damage. Every bit went through its own run of standard teleportation. Bob never applied any Pauli correction. He just measured his qubit and wrote down the raw result.

## The setup for each run

Three qubits: the message qubit `psi`, Alice's half of a Bell pair `A`, and Bob's half `B`.

1. `psi` carries the message bit `m`. In a `Z` run it is prepared as |m>. In an `X` run it is prepared as H|m>, so |+> for 0 and |-> for 1.
2. `A` and `B` start as a Bell pair: H on `A`, then CNOT from `A` to `B`.
3. Alice applies CNOT from `psi` to `A`, then H on `psi`, then measures `psi` into `c0` and `A` into `c1`. She sends `c0` and `c1` to Bob over a classical channel.
4. Bob applies nothing. In a `Z` run he measures `B` in the computational basis. In an `X` run he applies H to `B` first and then measures in the computational basis. The result is `bob_raw`.

## File

- `teleport_log.csv` with the columns `idx, basis, c0, c1, bob_raw`, one row per run.

## Task

Recover the message bit `m` of every run. Read the bits in `idx` order, 8 per character with the first bit as the most significant, and decode them as ASCII. The text is the flag, in the usual `QFF{...}` form.
