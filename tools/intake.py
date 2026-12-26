"""Optional offline SN120 extraction. The model may select only exact quotations."""

import json, hashlib, re, argparse, tempfile, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = "mradermacher/Affine-I-9B-GGUF"
REV = "113b96c43e01f56a70f287094cd532447c21d94d"
FILE = "Affine-I-9B.Q4_K_M.gguf"
DIGEST = "70755d8187f01a9078955530a2a2bc85191920c37c559e1182eabf3e61e71c1b"
FIELDS = dict(panel="W", capacity="Wh", start="%", draw="W", minutes="min")
PATTERN = re.compile(
    r"(?<![\w+.,\-])\d{1,5}[ \t]?(?:Wh\b|W\b|%|minutes?\b|min\b)", re.I
)


def extract(note, model, binary):
    note = note.strip()
    if len(note) > 1400 or "<|" in note or not note:
        raise ValueError("Use an ordinary kit note up to 1,400 characters.")
    options = list(dict.fromkeys(PATTERN.findall(note)))
    if not options or len(options) > 20:
        raise ValueError("Need 1 to 20 candidate quantities.")
    props = {}
    for key, unit in FIELDS.items():
        candidates = [
            w
            for w in options
            if re.sub(r"\d+\s*", "", w).lower()
            in ({"min", "minute", "minutes"} if unit == "min" else {unit.lower()})
        ]
        props[key] = dict(enum=candidates + ["unknown"])
    schema = dict(
        type="object",
        properties=props,
        required=list(props),
        additionalProperties=False,
    )
    prompt = (
        """<|im_start|>system
Extract one projection kit from a quoted venue note. Copy exact quantities with units. Use "unknown" for missing or ambiguous facts. No conversions, assumptions or calculations.
panel = solar panel wattage in use.
capacity = energy label in Wh only. Ah and output ratings are not capacity.
start = initial charge percentage. Do not use the reserve.
draw = measured total battery-side draw, never a rating or outlet limit.
minutes = total show time including setup.
Return JSON in order: panel, capacity, start, draw, minutes.<|im_end|>
<|im_start|>user
"""
        + json.dumps(note)
        + """<|im_end|>
<|im_start|>assistant
<think>

</think>

"""
    )
    with tempfile.TemporaryDirectory() as d:
        source = Path(d) / "note.txt"
        source.write_text(prompt, encoding="utf8")
        cmd = [
            binary,
            "--offline",
            "--model",
            str(model),
            "--no-conversation",
            "--no-display-prompt",
            "--color",
            "off",
            "--threads",
            "8",
            "--gpu-layers",
            "0",
            "--temp",
            "0",
            "--seed",
            "73",
            "-c",
            "2048",
            "-n",
            "144",
            "--json-schema",
            json.dumps(schema),
            "-f",
            str(source),
        ]
        out = subprocess.run(
            cmd,
            check=True,
            timeout=240,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
        )
    answer = out.stdout.strip()
    if not answer.startswith("{"):
        raise ValueError("No structured result from llama-completion")
    response = json.JSONDecoder().raw_decode(answer)[0]
    if set(response) != set(props) or any(
        v not in props[k]["enum"] for k, v in response.items()
    ):
        raise ValueError("Extraction was not grounded")
    return dict(source=note, quotes=response, model=MODEL, revision=REV)


def check_model(model):
    with model.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != DIGEST:
            raise ValueError("Expected the pinned Affine 9B GGUF. See README.")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--model", type=Path, required=True)
    a.add_argument("--bin", default="llama-completion")
    g = a.add_mutually_exclusive_group(required=True)
    g.add_argument("--examples", action="store_true")
    g.add_argument("--note", type=Path)
    args = a.parse_args()
    check_model(args.model)

    def read(file):
        return extract(file.read_text(encoding="utf8"), args.model, args.bin)

    if args.examples:
        entries = [read(file) for file in sorted((ROOT / "notes").glob("*.txt"))]
        print("window.intakes=" + json.dumps(entries, indent=2) + ";")
    else:
        print(json.dumps(read(args.note), indent=2))
