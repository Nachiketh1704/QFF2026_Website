# One Query

**Category:** Quantum, medium  
**Points:** 200

Someone claims this circuit gives up its secret in a single run. It is large: 192 qubits in one register, one extra qubit, and a lot of gates, some of which look like they are only there to waste your time.

## File

- `one_query.qasm`: the circuit, in OpenQASM 2.0. It measures the 192-qubit register into a classical register of the same size.

## Task

Run the circuit once and read the classical register. Printed the way Qiskit prints it, the 192 bits read left to right as 24 ASCII characters, 8 bits each. That text is the flag, in the usual `QFF{...}` form.

A statevector simulator will not get far with 193 qubits, so you will need another way to run it or to reason about it. `qiskit-aer` is the simulator we used.
