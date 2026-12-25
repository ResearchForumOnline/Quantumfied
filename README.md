# Quantumfied

An offline quantum simulation lab by Shafaet Brady Hussain, built with [ZMath Code](https://github.com/ResearchForumOnline/ZMath-Code). It runs on a classical CPU. The simulator, ZMath programs and local V14 guide work without a key, a hardware account or a network connection.

**[Download the app](https://github.com/ResearchForumOnline/Quantumfied/raw/refs/heads/main/Quantumfied.html)** or [download a ZIP with source](https://github.com/ResearchForumOnline/Quantumfied/archive/refs/heads/main.zip). Open Quantumfied.html in a modern browser with WebAssembly enabled. On Windows, macOS and Linux the same page runs locally.

[Quantumfied Chat v2 · Kaggle preview](chat/) includes a 3.43 MB GGUF model, native ZMath V14 weights and a strict offline lesson lookup.

## First experiment

1. Open **Auto check** and choose **Run V14 batch**. The ideal simulation should report 4,096 correct cases with 1,024 per label.
2. Choose **Try a count** and enter 120. Compare it with an ambiguous input such as 16.
3. Choose **Replay hardware** to compare simulated circuits with archived measurements. The archive covers 58 jobs and 2,431,616 shots. Replaying a record does not start a hardware job.

## Build from source

Run `python ui/build.py` from this directory. The standard library assembles the browser UI, ZMath source and bytecode, bundled WebAssembly runtime, hardware summaries and local guide. Runtime notices are in [runtime](runtime/). The offline build uses an existing ZMath Code 0.1.9 preview runtime. Rebuilding the page does not compile the language or retrain the guide.

For the optional Go desktop helper, copy Quantumfied.html to assistant/app.html after building. In assistant run `go test ./...` and `go build -o quantumfied .`. The standalone HTML needs neither Go nor OpenAI. The optional helper can send prompts to OpenAI when configured. Keep API keys outside the repository.

Explore [the cache](engine/cache.zm), [the pulse simulation](engine/transmon.zm), [controller logic](hardware/), [V14 vocabulary](engine/vocabulary.zm) and [the local model](guide/model.js). The built-in guide chooses tools. [Quantumfied Chat](https://huggingface.co/shafire/Quantumfied-Chat-5M-GGUF) is a separate experimental GGUF tutor.

## Evidence and limits

[Research papers, measurements and benchmarks](https://github.com/ResearchForumOnline/research/tree/main/papers/quantumfied-1.0) · [Zenodo collection](https://doi.org/10.5281/zenodo.25619128)

The pulse sweep is simulated. The chip design has not been fabricated. The V14 cache addresses repeated ideal simulation. The ordinary counter won the classical counting comparison. The West Burton study used synthetic geometry. No improved reactor or quantum speedup was demonstrated.

Development and testing assisted by OpenAI Codex. Existing licenses and third-party notices remain in effect.
