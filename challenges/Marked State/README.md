# Marked State

**Category:** Quantum, easy  
**Points:** 200

This circuit was compiled for a real device, so it only uses `rz`, `sx`, `x` and `cx`. It acts on 10 qubits and is a lot longer than it looks like it should need to be. When it runs, one of the 1024 possible outcomes shows up far more often than any other.

## File

- `search.qasm`: the circuit, in OpenQASM 2.0, with a measurement of all 10 qubits at the end.

## Task

Find the outcome that dominates.

The flag is `QFF{` followed by that outcome as a 10-character bitstring, written the way Qiskit prints it (qubit 9 on the left, qubit 0 on the right), followed by `}`.
