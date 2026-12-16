"""Split an ONNX model into its graph and weight files of at most 280 MB each, for R2
(Wrangler uploads up to 300 MiB per object). Transformers.js loads them with
use_external_data_format = number of weight files: <name>.onnx_data, <name>.onnx_data_1...

    python split-onnx.py model.onnx out_dir     (prints the weight files written)
"""
import os
import sys

import onnx
from onnx.external_data_helper import set_external_data, write_external_data_tensors

LIMIT = int(os.environ.get("SPLIT_LIMIT", 280_000_000))


def main(src: str, out: str) -> None:
    name = os.path.basename(src)
    model = onnx.load(src)
    tensors = [t for t in model.graph.initializer if len(t.raw_data) > 1024]
    chunk, size = 0, 0
    for t in tensors:
        n = len(t.raw_data)
        if size and size + n > LIMIT:
            chunk, size = chunk + 1, 0
        location = f"{name}_data" + ("" if chunk == 0 else f"_{chunk}")
        set_external_data(t, location=location)
        size += n
    os.makedirs(out, exist_ok=True)
    write_external_data_tensors(model, out)
    onnx.save(model, os.path.join(out, name))
    for i in range(chunk + 1):
        print(f"{name}_data" + ("" if i == 0 else f"_{i}"))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
