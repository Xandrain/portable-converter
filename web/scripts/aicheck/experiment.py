"""Compare detectors that could run in a browser, on the calibration texts of
/tools/text/ai-check/ (human texts from before 2022, AI texts of ai-texts.json):
Fast-DetectGPT with one model, and Binoculars with a base + instruct pair of the same
family. Prints AUROC and how many AI texts pass the highest human score.
    python experiment.py [humans per source]
"""
import json, math, sys, urllib.parse, urllib.request
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

PER = int(sys.argv[1]) if len(sys.argv) > 1 else 30
SOURCES = [
    ("en", "wikipedia", "wikimedia/wikipedia", "20231101.en", "train", "text"),
    ("fr", "wikipedia", "wikimedia/wikipedia", "20231101.fr", "train", "text"),
    ("de", "wikipedia", "wikimedia/wikipedia", "20231101.de", "train", "text"),
    ("en", "reviews", "stanfordnlp/imdb", "plain_text", "test", "text"),
    ("fr", "reviews", "tblard/allocine", "allocine", "test", "review"),
    ("de", "news", "community-datasets/gnad10", "default", "test", "text"),
    ("en", "news", "abisee/cnn_dailymail", "3.0.0", "test", "article"),
]
STOP = ("See also", "References", "Voir aussi", "Notes et références", "Siehe auch", "Literatur", "Weblinks", "Einzelnachweise")


def excerpt(doc):
    paras = [p.strip() for p in doc.replace("<br />", "\n").split("\n") if len(p.split()) > 12 and not p.strip().startswith(STOP)]
    out = ""
    for p in paras:
        if len(out.split()) > 120:
            break
        out += ("\n\n" if out else "") + p
    w = out.split()
    return " ".join(w[:260]) if len(w) >= 60 else ""


def humans():
    out = []
    for lang, kind, ds, cfg, split, field in SOURCES:
        got = []
        for page in range(6):
            if len(got) >= PER:
                break
            q = urllib.parse.urlencode({"dataset": ds, "config": cfg, "split": split, "offset": 1000 + page * 997, "length": 50})
            rows = json.load(urllib.request.urlopen(f"https://datasets-server.huggingface.co/rows?{q}"))["rows"]
            for r in rows:
                t = excerpt(str(r["row"].get(field, "")))
                if t:
                    got.append(t)
                if len(got) >= PER:
                    break
        print(lang, kind, len(got), flush=True)
        out += [(lang, kind, "human", t) for t in got]
    return out


def ais():
    d = json.load(open("ai-texts.json"))
    return [(l, "ai", "ai", t) for l in ("en", "fr", "de") for t in d[l]]


def load(name):
    tok = AutoTokenizer.from_pretrained(name)
    m = AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.float32)
    m.eval()
    return tok, m


@torch.no_grad()
def scores(text, tok, observer, performer):
    ids = tok(text, return_tensors="pt").input_ids[:, :320]
    lo = observer(ids).logits[0, :-1].float()
    lp_perf = performer(ids).logits[0, :-1].float() if performer is not observer else lo
    target = ids[0, 1:]
    lsm_p = torch.log_softmax(lp_perf, -1)
    lsm_o = torch.log_softmax(lo, -1)
    nll = -lsm_p.gather(1, target[:, None])[:, 0]
    ppl = nll.mean().item()
    x_ent = -(torch.softmax(lo, -1) * lsm_p).sum(-1).mean().item()
    # Fast-DetectGPT, sampling = observer, scoring = performer
    p_o = torch.softmax(lo, -1)
    mu = (p_o * lsm_p).sum(-1)
    var = (p_o * lsm_p.square()).sum(-1) - mu.square()
    lp = -nll
    fast = ((lp - mu).sum() / var.sum().sqrt()).item()
    return {"bino": -ppl / x_ent, "fast": fast, "logp": -ppl}


def auroc(p, n):
    return sum((a > b) + 0.5 * (a == b) for a in p for b in n) / (len(p) * len(n))


texts = humans() + ais()
PAIRS = [
    ("qwen0.5", "Qwen/Qwen2.5-0.5B", "Qwen/Qwen2.5-0.5B-Instruct"),
    ("qwen1.5", "Qwen/Qwen2.5-1.5B", "Qwen/Qwen2.5-1.5B-Instruct"),
]
import os
ONLY = os.environ.get("PAIR")
for label, base, inst in PAIRS:
    if ONLY and label != ONLY:
        continue
    tok, ob = load(base)
    _, pf = load(inst)
    res = {"single-instruct": [], "single-base": [], "pair": []}
    for lang, kind, lab, t in texts:
        res["pair"].append((lang, lab, scores(t, tok, ob, pf)))
        res["single-instruct"].append((lang, lab, scores(t, tok, pf, pf)))
        res["single-base"].append((lang, lab, scores(t, tok, ob, ob)))
    for setting, rows in res.items():
        for crit in ("bino", "fast", "logp"):
            parts = []
            for L in ("en", "fr", "de", None):
                h = sorted(s[crit] for l, lab, s in rows if lab == "human" and (L is None or l == L))
                a = [s[crit] for l, lab, s in rows if lab == "ai" and (L is None or l == L)]
                parts.append(f"{L or 'ALL'} auc {auroc(a, h):.2f} ai>hmax {sum(x > h[-1] for x in a)}/{len(a)} ai>h98 {sum(x > h[int(.98 * len(h)) - 1] for x in a)}/{len(a)}")
            print(f"{label:8} {setting:16} {crit:5} | " + " | ".join(parts), flush=True)
    del ob, pf
