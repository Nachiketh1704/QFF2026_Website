# Gate Garden

**Category:** Quantum, easy  
**Points:** 150

Someone left a circuit lying around, and it is a mess. It has a lot of gates on only 8 qubits, and most of them look like they cancel out. The circuit measures the same 8 qubits over and over into a long classical register, resetting them between rounds.

## File

- `garden.qasm`: the circuit, in OpenQASM 2.0.

## Task

The classical register holds the flag as ASCII text, 8 bits per character. Get it out.

You can load the file with `qiskit.qasm2.load` (or `QuantumCircuit.from_qasm_file`). You will need a simulator that supports mid-circuit measurement and reset, such as `qiskit-aer`.
