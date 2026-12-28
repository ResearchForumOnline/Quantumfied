# Signed V14 weights in Quantumfied

**Quantumfied 1.1.0-preview.3** keeps packed-row import and a term-by-term comparison to the offline QF-1 simulator. Open `Quantumfied.html` and choose **V14 weights**. WebAssembly runs [weights.zm](../engine/weights.zm) on your computer. You can inspect the source, modify each term and save a reproducible example. The standalone page loads no network resources.

## Four starting points

| Example | Inputs | Signed weights | Integer sum | After scaling | If conversion is skipped, before scaling |
| --- | --- | --- | ---: | ---: | ---: |
| TalkToAi | 3, −4 | −5, 2 | −23 | −23 | 89 |
| ZChip Mind | 2, 3, 4, 5, 6, 7, −5 | −16, −7, −1, 0, 1, 9, 15 | −63 | −31.5 | −127 |
| Guide row | 3, −4, 1, −2, 5, 2, −3, 4 | −3, −2, 12, −7, 14, −1, −4, −5 | 85 | ≈ 0.3928098991 | −11 |
| Cancellation | 1, 1 | 1, −1 | 0 | 0 | 0 |

1. Start with **TalkToAi**. The contributions are 3 × −5 = −15 and −4 × 2 = −8. Paste `/v14 dot 3 -4 | -5 2` in **Auto check** or in TalkToAi Code 9.8 to compare the unscaled integer sum.
2. Choose **Use as raw words**. The inputs become 4461 and 11921, the weights 1658 and 11602. The sum stays −23. Change the second weight word to 0 and run again. The lab rejects it and clears the previous result. Signed zero has its own word.
3. Choose **ZChip Mind** and open **Inspect 14-bit words and packed bytes**. Seven offset-16 words occupy 98 bits, packed into 13 bytes. The sequence `2d 8e d3 62 1f 28 f8 9a 63 23 1d 1d 03` matches the [ZChip Auto test fixture](https://github.com/ResearchForumOnline/ZChip/blob/05750d32ab64ac12286e6a04d8a1a1e7198f4ff1/zchip-auto/signed_v14_test.go). Each word starts at the next available low bit. The high six bits of the last byte are zero. The display contains the weight payload only. The row scale is 0.5.
4. Choose **Guide row**. The app reads the first eight weights and float32 scale of output row 4 from the bundled [guide](../guide/model.js). The weights come from `head.weight`, columns 0–7 of 320, using zero-based indices. The eight inputs are synthetic. The scale is 0.004621292930096388. This is a partial contribution to the Auto row. The guide normally evaluates a full vector of activations and compares all action scores.
5. Choose **Cancellation** and read **What changes if conversion is skipped?** The two weights 1 and −1 would be read as −15 and 15. With inputs 1 and 1, the differences are −16 and +16. They cancel. Change the first input to 2 and calculate again. The correct sum is 1, the skipped sum is −15 and the difference is −16.

**Edit in Code** opens a runnable copy in the built-in editor. Choose **Run locally**. Each `TERM` line contains the input value, input word, weight value, offset word, converted word and product. Each `CHANGE` line gives the misread weight, change in this product and cumulative change. `COMPARE` shows the final difference and how many products changed. Each `BYTE` line gives one packed byte in decimal. The three `TOTAL` fields give the integer sum, the sum without conversion and the scaled result.

## Reopen packed weight bytes

Choose **Use packed bytes** on any result. The lab keeps your signed inputs and row scale, then runs ZMath again to unpack the weight bytes. To enter an example yourself, select **Signed integers | packed ZChip bytes**, set the row scale to 1 and paste `3 -4 | 7a 86 54 0b`. Expect −23. The first 14 bits describe weight −5 and the next 14 describe 2. Four unused high bits in the last byte must be zero.

Try changing the last byte to `8b`. The lab rejects the extra bit and hides the previous result. Restore `0b` to calculate again. Each byte needs two hexadecimal digits. The number of signed inputs determines the exact payload length. No headers or row scales are encoded in these bytes. The label and scale travel with a **Save tagged JSON** example.

Use **Use as raw words** to switch to the original input and weight words. Choose **Use signed integers** to recover editable numbers. These conversions preserve the scale. When the lab loads a file, editing the form or choosing another example takes priority over a pending file read.

## Keep the signed convention

The 32 primary V14 words represent payloads 0 through 31. A valid word alone cannot identify a signed convention.

| Tag | Encoding of an integer x | Reading of raw word 3629 |
| --- | --- | ---: |
| `zmath-twos5` | `pack5(x)`, equivalent to `v14(x & 31)` | 0 |
| `zchip-offset16` | `v14(x + 16)` | −16 |

The ZMath program verifies the original word, decodes the payload, toggles payload bit 4 and looks up the corresponding primary word. It never modifies a bit directly in the raw word. It converts ZChip weights before calling `zdot`. The orange comparison intentionally omits this step. An equal sum can happen through cancellation, for example `1 1 | 1 -1`. The [ZMath interchange guide](https://github.com/ResearchForumOnline/ZMath-Code/blob/a11e48e0aa439a36a1add94d9ed8a9bbdff03c61/docs/ZCHIP-SIGNED.md) gives the mapping.

The lab accepts 1–16 terms, integers from −16 through 15 and positive row scales from 0.000001 to 1,000,000. Raw words use decimal or `0b` followed by 14 bits. The bundled guide uses the narrower −15 through 15 range. Its stored words occupy 16-bit fields. The ZChip payload above packs those values into contiguous 14-bit words after conversion.

**Scope.** The app calculates integer products and applies a row scale once. It leaves the original model, guide and QF-1 command words unchanged. The published SpectraMind Q ZChip Fit 3 models use GGUF. Do not interpret GGUF or unsigned gate commands as these signed vectors. The lab does not measure model quality or run a hardware job.

## Save and reopen a calculation

**Save tagged JSON** exports ZMath inputs and ZChip offset weights, regardless of the display mode. The file contains only the operands, row scale and format declarations. **Load tagged V14 words** accepts up to 8 KiB and recomputes the result in ZMath. Missing or swapped tags, unequal lengths, out-of-range values and unknown primary words fail the check.

```json
{
  "format": "quantumfied-dot-1",
  "inputs": {
    "codebook": "V14",
    "signed_mapping": "zmath-twos5",
    "words": [4461, 11921]
  },
  "weights": {
    "codebook": "V14",
    "signed_mapping": "zchip-offset16",
    "words": [1658, 11602],
    "row_scale": 1
  }
}
```

## Verify offline

The self-check also tests every single-bit change to a known packed word, both high padding bits, an invalid byte and a truncated row. Use **Run V14 self-check** to test all 16,384 raw inputs, 1,024 ordered signed products, the desktop and ZChip reference calculations, cancellation, packed weight bytes and a tagged JSON round trip. Expect 32 accepted primary words and 16,352 rejected inputs. No recovery or nearest-word guess is used.

With Python 3.10 or newer and Node.js 22 or newer, run these checks from the project root. The Node test uses the bundled WebAssembly machine and needs no additional packages.

```sh
python ui/build.py --check
node tests/weights.cjs
```

The optional ZMath Code 0.1.9 CLI runs the same program directly.

```sh
zmath run engine/weights.zm
zmath call engine/weights.zm check_words
```

Expect `TOTAL -23 89 -23` and `CHECK 32 16352 1024`. The independent vocabulary check uses the [V14 column](https://github.com/ResearchForumOnline/ZMath-Code/blob/a11e48e0aa439a36a1add94d9ed8a9bbdff03c61/data/vocabulary.csv) expressed as decimal integers. Shafaet Brady Hussain, [Quantum Seal V](https://doi.org/10.5281/zenodo.25464668), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [runtime notices](../runtime/NOTICE.txt).
