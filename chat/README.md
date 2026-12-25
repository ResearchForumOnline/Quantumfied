# Quantumfied Chat v2 · Kaggle preview

**[Download the 3.43 MB GGUF](https://github.com/ResearchForumOnline/Quantumfied/raw/refs/heads/main/chat/Quantumfied-Chat-v2-Q4_0.gguf)** or [download the strict lesson lookup](https://github.com/ResearchForumOnline/Quantumfied/raw/refs/heads/main/chat/Strict.html) and open it locally.

The GGUF generates short answers and can still give an unrelated or incorrect answer. The strict browser lookup uses exact topics and recognized phrases from the authored lesson bank. It declines other requests and does not run the language model. Both are separate from the built-in simulator guide.

## Run on CPU

Use the ChatML template included in the model. Start a fresh chat for each topic, use temperature zero and keep questions short.

~~~sh
llama-cli -m Quantumfied-Chat-v2-Q4_0.gguf -ngl 0 --temp 0 --repeat-penalty 1 -c 512
~~~

Try “explain partial trace”, “what is a qubit?” or “tell me more” as a follow-up.

## What changed

The model retains 5,573,440 parameters and a 1,536-token vocabulary. Training on Kaggle used a Tesla T4 for 1,450 optimization steps. The training bank grew from 44 to 62 authored entries, including conversation and fallback entries. Additions include CHSH, density matrices, tomography, benchmarking, error mitigation, VQE, QAOA, hardware drift and uncertainty. The training data consists of authored explanations and generated variations, not a literature search engine or full-text papers.

The matrix weights pass through the signed ZMath V14 vocabulary. We verified the downloaded V14 and F16 files against Kaggle's SHA-256 logs. The metadata file was reconstructed from the local tensor layout and the Kaggle digest, then matched to Kaggle's SHA-256. llama-quantize build 12969 compressed the decoded F16 file to Q4_0 with a Q8_0 output projection.

## CPU comparison with the first preview

| Prompt group | Original | Kaggle v2 |
|---|---:|---:|
| Direct |24/24|22/24|
| Follow-up on fixed history |10/10|10/10|
| Harder wording |11/18|14/18|
| Two topics |10/10|10/10|
| Opening |6/6|6/6|
| Topic switch with fixed history |6/6|5/6|
| Previous extra set |14/20|18/20|
| New lessons |0/15|13/15|
| Correctly declined unrelated requests |6/16|12/16|

[All outputs](comparisons.json) · [Lessons and accepted phrases](lessons.txt)

These are development tests with overlapping vocabulary. Earlier misses informed the new lessons and prompts. Answers had to match the reference text after trimming. On unsupported questions each model was credited for its own fallback wording. Fixed histories were replayed from the original test, so the follow-up score does not measure recovery from earlier mistakes. The test used llama.cpp on Windows x64 at temperature zero. The model does not have a calibrated confidence threshold. It still confused measurement with pulse selection, and answered a question about a leaking faucet with information on qubit leakage. Never use it for operational decisions.

## Reproduce

Extract the [original training kit](https://huggingface.co/shafire/Quantumfied-Chat-5M-GGUF/resolve/main/reproduction.zip) into a scratch directory. Place train.py, lessons.txt, Quantumfied-Chat.v14 and Quantumfied-Chat.json beside its src directory. Use PyTorch, NumPy, sentencepiece and gguf 0.19.0. Run python train.py --restore to export F16 or python train.py to retrain and overwrite the scratch weights. Use llama-quantize with Q4_0 to make the compact model. Library and hardware differences can change results.

[Original chat model](https://huggingface.co/shafire/Quantumfied-Chat-5M-GGUF) · [Research papers](https://doi.org/10.5281/zenodo.25619128) · [IBM Quantum Learning on CHSH](https://quantum.cloud.ibm.com/learning/en/courses/basics-of-quantum-information/entanglement-in-action/chsh-game)

Shafaet Brady Hussain · ResearchForumOnline. Development assisted by OpenAI Codex.
