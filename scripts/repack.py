"""Optional rebuild of the packaged inference assets. Never edits the live extension."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct

import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto
import onnxruntime as ort


def export_encoder(source, out):
    model = onnx.load(source)
    graph = model.graph
    table = next(i for i in graph.initializer if i.name.endswith("word_embeddings.weight_quantized"))
    rows = numpy_helper.to_array(table)
    if rows.shape != (250037, 384) or rows.dtype != np.uint8:
        raise ValueError("Unexpected token embedding table")
    for offset in range(0, len(rows), 4096):
        rows[offset:offset + 4096].tofile(out / f"rows-{offset // 4096}.bin")
    graph.initializer.remove(table)

    # The service worker now supplies the gathered vectors. Shape operations
    # that used input_ids can use the identically shaped attention mask.
    gather = next(n for n in graph.node if "word_embeddings" in n.name and n.op_type == "Gather")
    graph.input.remove(next(i for i in graph.input if i.name == "input_ids"))
    graph.input.append(helper.make_tensor_value_info(
        "tokens", TensorProto.UINT8, ["batch_size", "sequence_length", 384]))
    for node in graph.node:
        for i, name in enumerate(node.input):
            if name == gather.output[0]:
                node.input[i] = "tokens"
            elif name == "input_ids":
                node.input[i] = "attention_mask"
    graph.node.remove(gather)
    onnx.checker.check_model(model)
    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    opts.optimized_model_filepath = str(out / "encoder.ort")
    ort.InferenceSession(model.SerializeToString(), sess_options=opts, providers=["CPUExecutionProvider"])


def export_vocab(source, out):
    vocab = json.loads(source.read_bytes())["model"]["vocab"]
    index = np.zeros(1 << 19, dtype="<u4")
    data, offsets, scores = bytearray(), [0], []
    for i, (piece, score) in enumerate(vocab):
        encoded = piece.encode("utf8")
        h = 2166136261
        for byte in encoded:
            h = ((h ^ byte) * 16777619) & 0xffffffff
        pos = h % len(index)
        while index[pos]:
            pos = (pos + 1) % len(index)
        index[pos] = i + 1
        data.extend(encoded)
        offsets.append(len(data))
        scores.append(score)
    with (out / "vocab.bin").open("wb") as file:
        file.write(struct.pack("<II", len(vocab), len(index)))
        for values in (index, np.asarray(offsets, dtype="<u4"), np.asarray(scores, dtype="<f4")):
            values.tofile(file)
        file.write(data)


def export_runtime(dist, out):
    stem = "ort-wasm-simd-threaded"
    shutil.copyfile(dist / (stem + ".wasm"), out / (stem + ".wasm"))
    js = (dist / (stem + ".mjs")).read_text("utf8")
    js, count = re.subn(r"^if \(isNode\).*?$", "", js, flags=re.M)
    wrapper = (dist / "ort.wasm.min.mjs").read_text("utf8")
    original = "(await import(/*webpackIgnore:true*/e)).default"
    if count != 1 or wrapper.count(original) != 1:
        raise ValueError("Expected onnxruntime-web 1.22.0")
    wrapper = ('import localWasmFactory from "./ort-wasm-simd-threaded.mjs";\n'
               + wrapper.replace(original, "localWasmFactory"))
    (out / (stem + ".mjs")).write_text(js, encoding="utf8", newline="\r\n")
    (out / "ort.mjs").write_text(wrapper, encoding="utf8", newline="\r\n")


def compare_encoder(out):
    # Serialization order can vary. Check outputs on the same token rows,
    # including inputs that cross a shard boundary.
    rows = np.vstack([np.fromfile(out / f"rows-{i}.bin", np.uint8).reshape(-1, 384)
                      for i in range(2)])
    ids = np.array([[0, 10, 513, 4095, 4096, 2], [0, 321, 987, 6150, 78, 2]])
    inputs = dict(attention_mask=np.ones_like(ids, dtype=np.int64),
                  token_type_ids=np.zeros_like(ids, dtype=np.int64), tokens=rows[ids])

    def run(folder):
        model = ort.InferenceSession(str(folder / "encoder.ort"), providers=["CPUExecutionProvider"])
        return model.run(None, inputs)[0]

    reference = Path(__file__).resolve().parents[1] / "extension" / "local"
    np.testing.assert_allclose(run(out), run(reference), rtol=1e-5, atol=1e-5, equal_nan=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", type=Path, help="Folder containing model_quantized.onnx and tokenizer.json")
    parser.add_argument("runtime", type=Path, help="onnxruntime-web/dist folder")
    parser.add_argument("output", type=Path, help="New folder to create")
    args = parser.parse_args()
    for name, digest in {
        "model_quantized.onnx": "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
        "tokenizer.json": "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
    }.items():
        with (args.inputs / name).open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != digest:
                raise ValueError(f"Unexpected upstream checksum: {name}")
    args.output.mkdir(parents=True, exist_ok=False)
    export_runtime(args.runtime, args.output)
    export_encoder(args.inputs / "model_quantized.onnx", args.output)
    export_vocab(args.inputs / "tokenizer.json", args.output)
    hashes = json.loads(Path(__file__).with_name("assets.json").read_bytes())
    changed = [k for k, v in hashes.items() if hashlib.sha256((args.output / k).read_bytes()).hexdigest() != v]
    if changed == ["encoder.ort"]:
        compare_encoder(args.output)
        print("66 files match exactly. Encoder bytes differ. Both sample outputs match within tolerance.")
        return
    if changed:
        raise SystemExit("Review regenerated files with differing bytes: " + ", ".join(changed))
    print(f"Matched all {len(hashes)} packaged assets.")


if __name__ == "__main__":
    main()
