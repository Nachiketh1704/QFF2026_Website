# Matching Bases

**Category:** Quantum, easy  
**Points:** 100

Alice and Bob used BB84 to agree on a secret key, and Alice then used that key to encrypt a short message. Nobody was listening on the quantum channel, but we have the logs from both ends and the encrypted message from the public channel.

## Files

- `alice.csv`: for each photon `idx`, the bit Alice encoded and the basis (`Z` or `X`) she used.
- `bob.csv`: for each photon `idx`, the basis Bob measured in and the result he got.
- `message.hex`: the ciphertext, in hex.

## How the key was built

1. Keep only the photons where Alice and Bob used the same basis, in index order.
2. Take Bob's results at those photons as the key bits.
3. Pack the key bits into bytes, 8 at a time, with the first bit as the most significant bit of the first byte.
4. The ciphertext is the plaintext XORed byte by byte with those key bytes. Any extra key bytes go unused.

The plaintext is the flag, in the usual `QFF{...}` form.
