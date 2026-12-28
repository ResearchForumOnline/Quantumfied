# Quantumfied

An offline quantum simulation lab by Shafaet Brady Hussain, built with [ZMath Code](https://github.com/ResearchForumOnline/ZMath-Code). It runs on a classical CPU. The simulator, ZMath programs and local V14 guide work without a key, a hardware account or a network connection.

**[Download the app](https://github.com/ResearchForumOnline/Quantumfied/raw/refs/heads/main/Quantumfied.html)** or [download a ZIP with source](https://github.com/ResearchForumOnline/Quantumfied/archive/refs/heads/main.zip). Open Quantumfied.html in a modern browser with WebAssembly enabled. On Windows, macOS and Linux the same page runs locally.

[Quantumfied Chat v2 · Kaggle preview](chat/) includes a 3.43 MB GGUF model, native ZMath V14 weights and a strict offline lesson lookup.

## Quantumfied 1.1.0-preview.3 · Checked runs and phase dial

The phase dial uses ZMath Code to place the arrow and inset count label for all 72 angles. A run must pass consistency checks before its results are shown. Editing the controls immediately clears stale results and disables their downloads.

### Signed V14 weights

Quantumfied can read a packed ZChip weight row. Choose **ZChip Mind** and **Use packed bytes** to see the 13-byte example. Select **Cancellation** to see the effect of each signed conversion. Change the first input to 2 and calculate again to separate the two totals.

Open **V14 weights** or enter `/v14 dot 3 -4 | -5 2` in **Auto check**. The TalkToAi example returns −23. Choose **ZChip Mind** to inspect seven packed weights and a scaled result of −31.5. **Guide row** uses eight real weights from the bundled offline guide with sample inputs.

Use **Run V14 self-check** for all 16,384 input patterns and 1,024 signed products. Save a tagged JSON example, or choose **Edit in Code** to inspect the calculation in ZMath. See the [signed weights lab](docs/V14-WEIGHTS.md) for examples, the exchange format and tests. This preview adds signed arithmetic to the simulator without changing the archived measurements or retraining the guide.

## First experiment

1. Open **Auto check** and choose **Run V14 batch**. The ideal simulation should report 4,096 correct cases with 1,024 per label.
2. Choose **Try a count** and enter 120. Compare it with an ambiguous input such as 16.
3. Choose **Replay hardware** to compare simulated circuits with archived measurements. The archive covers 58 jobs and 2,431,616 shots. Replaying a record does not start a hardware job.

## Check a simulation before exporting

In **Try a count**, switch from a conventional schedule to a paired or window schedule and back. Your earlier parity and stream settings return. Editing an input clears the old result and disables its downloads until a valid run finishes. Counts outside the four-count experiment show an ambiguity warning without a hardware comparison.

[The run planner](engine/planning.zm) selects the simulation family and checks the returned count, parity, sample totals, labels, verdict and primary V14 words. The same program computes SVG coordinates with integer arithmetic. The browser draws them and handles floating-point probabilities. The original offline WebAssembly runtime still executes the circuits. The planner uses [a bundled browser script](ui/planning.js) generated with the ZMath Code 0.1.13 emitter. No compiler is needed to use the app.

With Node 22 or newer, compare a fresh 0.1.12 ES module with the browser decisions, check the script with the 0.1.13 compiler and run the offline circuit tests. Substitute the corresponding compiler paths.

    node tests/check-planning.cjs zmath-0.1.12 mjs
    node tests/check-planning.cjs zmath-0.1.13 js
    node tests/planning.cjs

After changing the planner, use `zmath-0.1.13 emit-host engine/planning.zm -o planning.js` in the repository root with no existing file at that path. Keep the basename `planning.js` so the browser receives the expected global. Review the output, replace `ui/planning.js` with it, rebuild the HTML and repeat the checks.

## Build from source

Run `python ui/build.py` from this directory. The standard library assembles the browser UI, ZMath source and bytecode, bundled WebAssembly runtime, hardware summaries and local guide. Runtime notices are in [runtime](runtime/). The offline build uses an existing ZMath Code 0.1.9 preview runtime. Rebuilding the page does not compile the language or retrain the guide.

Run `python ui/build.py --check` to check the assembled page against its sources. Run `node tests/weights.cjs` with Node.js 22 or newer to exercise the bundled WebAssembly runtime offline.

For the optional Go desktop helper, copy Quantumfied.html to assistant/app.html after building. In assistant run `go test ./...` and `go build -o quantumfied .`. The standalone HTML needs neither Go nor OpenAI. The optional helper can send prompts to OpenAI when configured. Keep API keys outside the repository.

Explore [the cache](engine/cache.zm), [the pulse simulation](engine/transmon.zm), [controller logic](hardware/), [V14 vocabulary](engine/vocabulary.zm) and [the local model](guide/model.js). The built-in guide chooses tools. [Quantumfied Chat](https://huggingface.co/shafire/Quantumfied-Chat-5M-GGUF) is a separate experimental GGUF tutor.

## Evidence and limits

[Research papers, measurements and benchmarks](https://github.com/ResearchForumOnline/research/tree/main/papers/quantumfied-1.0) · [Zenodo collection](https://doi.org/10.5281/zenodo.25619128)

For the original QF-1 experiments, keep the [December 2026 simulator](https://github.com/ResearchForumOnline/Quantumfied/raw/f3ff6849eba9dce5c3b562ab6882fc0dfb875445/Quantumfied.html) with the [v1.0 preprints and records](https://github.com/ResearchForumOnline/research/tree/706a122b49ae59b0fb45c9d3e5e9afa8ad0daeba/papers/quantumfied-1.0). The original HTML has SHA-256 `11be9b10107300ea39e8e058ca1bb7f9dcb56f8cac457291baa3bb480f01e38f`.

The pulse sweep is simulated. The chip design has not been fabricated. The V14 cache addresses repeated ideal simulation. The ordinary counter won the classical counting comparison. The West Burton study used synthetic geometry. No improved reactor or quantum speedup was demonstrated.

Development and testing assisted by OpenAI Codex. Existing licenses and third-party notices remain in effect.
