#!/usr/bin/env python3
"""
Hybrid TTS generator for Studium (themes, lectures, tickets).
Default engine: --engine hybrid
  1. Tries Gemini TTS (gemini-3.8-flash-tts, fallback gemini-2.5-flash-preview-tts)
     with ffmpeg MP3 compression (64 kbps mono 24 kHz) and gemini-transcribe-1
     word-level timestamps (proportional fallback if transcription fails).
  2. Automatically falls back to free Microsoft Edge neural TTS (edge-tts,
     ru-RU-SvetlanaNeural with WordBoundary timings) when GEMINI_API_KEY is missing,
     ffmpeg is unavailable, or Gemini quota/billing returns 429/403.

Outputs per discipline in public/audio/<disciplineId>/:
  - manifest.json
  - <itemId>.mp3
  - <itemId>.timings.json

Usage:
  python3 scripts/generate-audio.py mdk-06-01
  python3 scripts/generate-audio.py mdk-06-01 --kind themes,lectures --engine hybrid
  python3 scripts/generate-audio.py op-09-ohrana-truda --kind tickets --only q01,q02
  python3 scripts/generate-audio.py mdk-06-01 --engine edge-tts --force
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

DISCIPLINE_ID_RE = re.compile(r"^[a-z0-9-]{2,40}$")
ITEM_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
WORD_RE = re.compile(r"[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*")
OFFSET_RE = re.compile(r"^([0-9]+(?:\.[0-9]+)?)s$")

ROOT_DIR = Path(__file__).resolve().parent.parent
DISCIPLINES_DIR = ROOT_DIR / "src" / "data" / "disciplines"
AUDIO_ROOT_DIR = ROOT_DIR / "public" / "audio"

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_TTS_MODELS = (
    "gemini-3.8-flash-tts",
    "gemini-3.8-flash-lite-tts",
    "gemini-2.5-flash-preview-tts",
)
GEMINI_TRANSCRIBE_MODELS = ("gemini-transcribe-1", "gemini-3.5-transcribe")
GEMINI_STYLE_PROMPT = (
    "Calm, warm, reassuring young Russian female university teacher explaining "
    "electrical engineering material clearly and naturally. Moderate pace, "
    "clear pauses between sections and bullet points, friendly and unhurried tone."
)

VALID_KINDS = ("themes", "lectures", "tickets")
VALID_ENGINES = ("hybrid", "gemini", "edge-tts")

FORMULA_PHRASES = [
    (r"Q\s*=\s*I\^2\s*\\cdot\s*R\s*\\cdot\s*t", "ку равно и в квадрате умножить на эр умножить на тэ"),
    (r"I\s*=\s*\\frac\{U\}\{R_?\{\\text\{ч\}\}|R_ч\}", "ток равен напряжению, деленному на сопротивление человека"),
    (r"U_?\{\\text\{пр\}\}\s*=\s*\\varphi_1\s*-\s*\\varphi_2", "напряжение прикосновения равно фи один минус фи два"),
    (r"T\s*=\s*\\frac\{50\}\{E\}\s*-\s*2", "тэ равно пятьдесят разделить на е минус два"),
]

# Order matters: longer/more specific patterns go before shorter ones.
ABBREVIATION_REPLACEMENTS = [
    (re.compile(r"№\s*"), "номер "),
    (re.compile(r"\bт\.?\s*д\.", re.IGNORECASE), "так далее"),
    (re.compile(r"\bт\.?\s*п\.", re.IGNORECASE), "тому подобное"),
    (re.compile(r"\bт\.?\s*е\.", re.IGNORECASE), "то есть"),
    (re.compile(r"\bрис\.\s*", re.IGNORECASE), "рисунок "),
    (re.compile(r"\bтабл\.\s*", re.IGNORECASE), "таблица "),
    (re.compile(r"\bсм\.\s*", re.IGNORECASE), "смотрите "),
    (re.compile(r"\bстр\.\s*", re.IGNORECASE), "страница "),
    (re.compile(r"\bПТЭЭП\b"), "правила технической эксплуатации электроустановок потребителей"),
    (re.compile(r"\bПОТЭЭ\b"), "правила по охране труда при эксплуатации электроустановок"),
    (re.compile(r"\bГОСТ\b"), "гост"),
    (re.compile(r"\bПУЭ\b"), "ПУЭ"),
    (re.compile(r"\bХАРГ\b"), "ХАРГ"),
    (re.compile(r"\bАВР\b"), "автоматического ввода резерва"),
    (re.compile(r"\bЭТЛ\b"), "электротехнической лаборатории"),
    (re.compile(r"\bКИПиА\b"), "контрольно-измерительных приборов и автоматики"),
    (re.compile(r"\bКИП\b"), "контрольно-измерительных приборов"),
    (re.compile(r"\bППР\b"), "планово-предупредительного ремонта"),
    (re.compile(r"\bЭМР\b"), "электромонтажных работ"),
    (re.compile(r"\bУШМ\b"), "угловой шлифовальной машины"),
    (re.compile(r"\bПРА\b"), "пускорегулирующей аппаратуры"),
    (re.compile(r"\bОРУ\b"), "открытого распределительного устройства"),
    (re.compile(r"\bКРУ\b"), "комплектного распределительного устройства"),
    (re.compile(r"\bКТП\b"), "комплектной трансформаторной подстанции"),
    (re.compile(r"\bКРП\b"), "комплектного распределительного пункта"),
    (re.compile(r"\bОЗЗ\b"), "однофазного замыкания на землю"),
    (re.compile(r"\bСИП\b"), "самонесущего изолированного провода"),
    (re.compile(r"\bСИЗ\b"), "средств индивидуальной защиты"),
    (re.compile(r"\bУЗО\b"), "устройства защитного отключения"),
    (re.compile(r"\bРУ\b"), "распределительного устройства"),
    (re.compile(r"\bЧР\b"), "частей"),
    (re.compile(r"\bАВ\b"), "автоматического выключателя"),
    (re.compile(r"\bКЛ\b"), "кабельной линии"),
    (re.compile(r"\bВЛ\b"), "воздушной линии"),
    (re.compile(r"\bЭО\b"), "электрооборудования"),
    (re.compile(r"\bЭУ\b"), "электроустановок"),
    (re.compile(r"\bВН\b"), "высокого напряжения"),
    (re.compile(r"\bНН\b"), "низкого напряжения"),
    (re.compile(r"\bКЗ\b"), "короткого замыкания"),
    (re.compile(r"\bТБ\b"), "техники безопасности"),
    (re.compile(r"\bОТ\b"), "охраны труда"),
    (re.compile(r"\bмм\s*[²2]\b"), "миллиметров квадратных"),
    (re.compile(r"\bкВА\b"), "киловольт-ампер"),
    (re.compile(r"\bкВт\b"), "киловатт"),
    (re.compile(r"\bВт\b"), "ватт"),
    (re.compile(r"\bМОм\b"), "мегаом"),
    (re.compile(r"\bкОм\b"), "килоом"),
    (re.compile(r"\bОм\b"), "ом"),
    (re.compile(r"\bмА\b"), "миллиампер"),
    (re.compile(r"\bкВ\b"), "киловольт"),
    (re.compile(r"\bГц\b"), "герц"),
    (re.compile(r"(\d)\s*В(?![а-яА-ЯЁёa-zA-Z])"), r"\1 вольт"),
    (re.compile(r"(\d)\s*А(?![а-яА-ЯЁёa-zA-Z])"), r"\1 ампер"),
    (re.compile(r">=\s*"), "не менее "),
    (re.compile(r"<=\s*"), "не более "),
    (re.compile(r"≥\s*"), "не менее "),
    (re.compile(r"≤\s*"), "не более "),
    (re.compile(r">\s+"), "более "),
    (re.compile(r"<\s+"), "менее "),
]


class GeminiQuotaOrAuthError(RuntimeError):
    """Raised when Gemini API cannot be used due to missing key, quota, or billing."""


class GeminiModelNotFoundError(RuntimeError):
    """Raised when a Gemini model returns HTTP 404."""


def load_env_key(var_name: str) -> str:
    value = os.environ.get(var_name, "").strip()
    if value:
        return value
    for candidate in (ROOT_DIR / ".env.local", ROOT_DIR / ".env"):
        if not candidate.is_file():
            continue
        try:
            for raw_line in candidate.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == var_name:
                    cleaned = v.strip().strip('"').strip("'")
                    if cleaned:
                        return cleaned
        except Exception:
            continue
    return ""


def normalize_word(raw: str) -> str:
    return re.sub(r"[^a-zа-я0-9]+", "", raw.lower().replace("ё", "е"))


def latex_to_speech(expr: str) -> str:
    text = expr.strip()
    for pattern, phrase in FORMULA_PHRASES:
        if re.fullmatch(pattern, text):
            return phrase

    text = re.sub(r"\\text\{([^}]*)\}", r"\1", text)
    text = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"\1 разделить на \2", text)
    text = re.sub(r"\\sqrt\{([^}]*)\}", r"корень из \1", text)
    text = text.replace(r"\cdot", " умножить на ")
    text = text.replace(r"\times", " умножить на ")
    text = text.replace(r"\varphi", "фи")
    text = text.replace(r"\omega", "омега")
    text = text.replace(r"\alpha", "альфа")
    text = text.replace(r"\beta", "бета")
    text = text.replace(r"\Delta", "дельта")
    text = text.replace(r"\le", " не более ")
    text = text.replace(r"\ge", " не менее ")
    text = text.replace("^2", " в квадрате")
    text = text.replace("^3", " в кубе")
    text = text.replace("=", " равно ")
    text = text.replace("+", " плюс ")
    text = text.replace("-", " минус ")
    text = text.replace("{", " ").replace("}", " ").replace("\\", " ").replace("_", " ")
    return re.sub(r"\s+", " ", text).strip()


def prepare_spoken_text(raw: str) -> str:
    text = (raw or "").strip()
    if not text:
        return ""

    text = re.sub(r"\$\$([\s\S]*?)\$\$", lambda m: f" {latex_to_speech(m.group(1))} ", text)
    text = re.sub(r"\$([^$\n]+)\$", lambda m: f" {latex_to_speech(m.group(1))} ", text)

    # Strip lightweight inline markdown emphasis markers
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)

    for pattern, replacement in ABBREVIATION_REPLACEMENTS:
        text = pattern.sub(replacement, text)

    text = text.replace("—", "-").replace("–", "-")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def tokenize_visible_words(text: str) -> list[dict[str, Any]]:
    cleaned = re.sub(r"\$\$([\s\S]*?)\$\$", " ", text or "")
    cleaned = re.sub(r"\$([^$\n]+)\$", r" \1 ", cleaned)
    tokens: list[dict[str, Any]] = []
    for raw in WORD_RE.findall(cleaned):
        norm = normalize_word(raw)
        if not norm:
            continue
        tokens.append({
            "raw": raw,
            "norm": norm,
            "wordIndex": len(tokens),
        })
    return tokens


def extract_item_segments(item: dict[str, Any], item_kind: str) -> list[dict[str, Any]]:
    segments: list[dict[str, Any]] = []

    audio_script = item.get("audioScript")
    if isinstance(audio_script, str) and audio_script.strip():
        spoken = prepare_spoken_text(audio_script)
        segments.append({
            "blockIndex": -1,
            "itemIndex": None,
            "visibleText": audio_script.strip(),
            "spokenText": spoken,
            "tokens": tokenize_visible_words(audio_script.strip()),
        })
        return segments

    title = str(item.get("title") or "").strip()
    if title:
        number = item.get("number")
        if item_kind == "tickets" and isinstance(number, int):
            prefix = f"Билет номер {number}. "
        else:
            prefix = ""
        segments.append({
            "blockIndex": -1,
            "itemIndex": None,
            "visibleText": title,
            "spokenText": prefix + prepare_spoken_text(title),
            "tokens": tokenize_visible_words(title),
        })

    blocks = item.get("blocks")
    if not isinstance(blocks, list):
        return segments

    for block_index, block in enumerate(blocks):
        if not isinstance(block, dict):
            continue
        btype = block.get("type")
        if btype in ("h1", "h2", "p", "callout", "note", "warning", "quote"):
            text = str(block.get("text") or "").strip()
            if not text:
                continue
            segments.append({
                "blockIndex": block_index,
                "itemIndex": None,
                "visibleText": text,
                "spokenText": prepare_spoken_text(text),
                "tokens": tokenize_visible_words(text),
            })
        elif btype in ("ul", "ol"):
            items = block.get("items")
            if isinstance(items, list):
                for item_index, entry in enumerate(items):
                    text = str(entry or "").strip()
                    if not text:
                        continue
                    segments.append({
                        "blockIndex": block_index,
                        "itemIndex": item_index,
                        "visibleText": text,
                        "spokenText": prepare_spoken_text(text),
                        "tokens": tokenize_visible_words(text),
                    })
        elif btype == "table":
            rows = block.get("rows")
            if isinstance(rows, list):
                for row_index, row in enumerate(rows):
                    if not isinstance(row, list):
                        continue
                    line = ". ".join(str(cell or "").strip() for cell in row if str(cell or "").strip())
                    if not line:
                        continue
                    segments.append({
                        "blockIndex": block_index,
                        "itemIndex": row_index,
                        "visibleText": line,
                        "spokenText": prepare_spoken_text(line),
                        "tokens": tokenize_visible_words(line),
                    })
        elif btype == "formula":
            tex = str(block.get("tex") or "").strip()
            caption = str(block.get("caption") or "").strip()
            if tex:
                spoken = latex_to_speech(tex)
                if caption:
                    spoken = f"{prepare_spoken_text(caption)}: {spoken}"
                segments.append({
                    "blockIndex": block_index,
                    "itemIndex": None,
                    "visibleText": caption or tex,
                    "spokenText": spoken,
                    "tokens": tokenize_visible_words(caption) if caption else [],
                })

    return segments


def compute_text_hash(segments: list[dict[str, Any]]) -> str:
    hasher = hashlib.sha256()
    for seg in segments:
        hasher.update(f"{seg['blockIndex']}:{seg['itemIndex']}:{seg['spokenText']}\n".encode("utf-8"))
    return hasher.hexdigest()[:16]


def load_json_list_from_dir(subdir: Path) -> list[dict[str, Any]]:
    if not subdir.is_dir():
        return []
    result: list[dict[str, Any]] = []
    for path in sorted(subdir.glob("*.json")):
        if path.name.startswith("_"):
            continue
        parsed = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(parsed, list):
            result.extend(x for x in parsed if isinstance(x, dict))
        elif isinstance(parsed, dict):
            result.append(parsed)
    result.sort(key=lambda x: (
        x.get("order") if isinstance(x.get("order"), (int, float)) else 999999,
        str(x.get("id") or ""),
    ))
    return result


def load_discipline_items(discipline_id: str, kinds: list[str]) -> list[tuple[str, dict[str, Any]]]:
    """Returns list of (kind, itemDict) respecting requested kinds."""
    folder_dir = DISCIPLINES_DIR / discipline_id
    single_file = DISCIPLINES_DIR / f"{discipline_id}.json"
    items: list[tuple[str, dict[str, Any]]] = []

    if folder_dir.is_dir():
        if "themes" in kinds:
            for item in load_json_list_from_dir(folder_dir / "themes"):
                items.append(("themes", item))
        if "lectures" in kinds:
            for item in load_json_list_from_dir(folder_dir / "lectures"):
                items.append(("lectures", item))
        if "tickets" in kinds:
            tickets_path = folder_dir / "tickets.json"
            meta_path = folder_dir / "meta.json"
            source = tickets_path if tickets_path.is_file() else meta_path
            if source.is_file():
                data = json.loads(source.read_text(encoding="utf-8"))
                questions = data.get("questions") if isinstance(data, dict) else None
                if isinstance(questions, list):
                    for q in questions:
                        if isinstance(q, dict):
                            items.append(("tickets", q))
        return items

    if single_file.is_file():
        data = json.loads(single_file.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return []
        topics = data.get("topics")
        if isinstance(topics, list):
            for t in topics:
                if not isinstance(t, dict):
                    continue
                tkind = str(t.get("kind") or "lecture").strip().lower()
                if tkind == "theme" and "themes" in kinds:
                    items.append(("themes", t))
                elif tkind != "theme" and "lectures" in kinds:
                    items.append(("lectures", t))
        if "tickets" in kinds:
            questions = data.get("questions")
            if isinstance(questions, list):
                for q in questions:
                    if isinstance(q, dict):
                        items.append(("tickets", q))
        return items

    raise FileNotFoundError(f"Дисциплина не найдена: {discipline_id}")


def build_block_ranges(words_out: list[dict[str, Any]]) -> list[dict[str, Any]]:
    block_map: dict[tuple[int, int | None], dict[str, Any]] = {}
    for w in words_out:
        key = (w["blockIndex"], w.get("itemIndex"))
        if key not in block_map:
            entry: dict[str, Any] = {
                "blockIndex": key[0],
                "startMs": w["startMs"],
                "endMs": w["endMs"],
            }
            if key[1] is not None:
                entry["itemIndex"] = key[1]
            block_map[key] = entry
        else:
            block_map[key]["startMs"] = min(block_map[key]["startMs"], w["startMs"])
            block_map[key]["endMs"] = max(block_map[key]["endMs"], w["endMs"])

    return sorted(
        block_map.values(),
        key=lambda x: (x["startMs"], x["blockIndex"], x.get("itemIndex", -1)),
    )


def build_aligned_timings_from_ms(
    item_id: str,
    voice: str,
    segments: list[dict[str, Any]],
    word_events: list[dict[str, Any]],
    fallback_duration_ms: int = 0,
) -> dict[str, Any]:
    """
    Aligns timed word events [{startMs, endMs, text}] to visible tokens and block ranges.
    """
    flat_tokens: list[dict[str, Any]] = []
    for seg in segments:
        for tok in seg["tokens"]:
            flat_tokens.append({
                "blockIndex": seg["blockIndex"],
                "itemIndex": seg["itemIndex"],
                "wordIndex": tok["wordIndex"],
                "raw": tok["raw"],
                "norm": tok["norm"],
            })

    words_out: list[dict[str, Any]] = []
    token_cursor = 0
    duration_ms = fallback_duration_ms

    for ev in word_events:
        start_ms = max(0, int(ev["startMs"]))
        end_ms = max(start_ms + 40, int(ev["endMs"]))
        if end_ms > duration_ms:
            duration_ms = end_ms

        b_text = str(ev.get("text") or "").strip()
        b_norm = normalize_word(b_text)
        matched: dict[str, Any] | None = None

        if b_norm and token_cursor < len(flat_tokens):
            window_end = min(len(flat_tokens), token_cursor + 12)
            for idx in range(token_cursor, window_end):
                cand = flat_tokens[idx]
                if cand["norm"] == b_norm or (
                    len(b_norm) >= 4
                    and len(cand["norm"]) >= 4
                    and (cand["norm"].startswith(b_norm[:4]) or b_norm.startswith(cand["norm"][:4]))
                ):
                    matched = cand
                    token_cursor = idx + 1
                    break

        if matched is None and token_cursor < len(flat_tokens):
            matched = flat_tokens[token_cursor]

        entry: dict[str, Any] = {
            "startMs": start_ms,
            "endMs": end_ms,
            "text": matched["raw"] if matched else b_text,
            "blockIndex": matched["blockIndex"] if matched else -1,
        }
        if matched and matched["itemIndex"] is not None:
            entry["itemIndex"] = matched["itemIndex"]
        if matched:
            entry["wordIndex"] = matched["wordIndex"]
        words_out.append(entry)

    return {
        "questionId": item_id,
        "voice": voice,
        "durationMs": duration_ms,
        "words": words_out,
        "blocks": build_block_ranges(words_out),
    }


def build_proportional_timings(
    item_id: str,
    voice: str,
    segments: list[dict[str, Any]],
    duration_ms: int,
) -> dict[str, Any]:
    """Fallback when word-level transcription is unavailable."""
    flat_tokens: list[dict[str, Any]] = []
    for seg in segments:
        for tok in seg["tokens"]:
            flat_tokens.append({
                "blockIndex": seg["blockIndex"],
                "itemIndex": seg["itemIndex"],
                "wordIndex": tok["wordIndex"],
                "raw": tok["raw"],
                "weight": max(2, len(tok["raw"])),
            })

    total_weight = sum(t["weight"] for t in flat_tokens) or 1
    usable_ms = max(1000, duration_ms - 200)
    cursor_ms = 100.0
    words_out: list[dict[str, Any]] = []

    for tok in flat_tokens:
        span = usable_ms * (tok["weight"] / total_weight)
        start_ms = int(round(cursor_ms))
        end_ms = max(start_ms + 50, int(round(cursor_ms + span)))
        entry: dict[str, Any] = {
            "startMs": start_ms,
            "endMs": min(duration_ms, end_ms),
            "text": tok["raw"],
            "blockIndex": tok["blockIndex"],
        }
        if tok["itemIndex"] is not None:
            entry["itemIndex"] = tok["itemIndex"]
        entry["wordIndex"] = tok["wordIndex"]
        words_out.append(entry)
        cursor_ms += span

    return {
        "questionId": item_id,
        "voice": voice,
        "durationMs": duration_ms,
        "words": words_out,
        "blocks": build_block_ranges(words_out),
    }


def ensure_inside(root: Path, target: Path) -> Path:
    resolved_root = root.resolve()
    resolved_target = target.resolve()
    if resolved_target == resolved_root or resolved_root not in resolved_target.parents:
        raise ValueError(f"Небезопасный путь за пределами {resolved_root}: {resolved_target}")
    return resolved_target


def atomic_write_bytes(target: Path, payload: bytes) -> None:
    tmp = target.with_suffix(target.suffix + ".tmp")
    tmp.write_bytes(payload)
    os.replace(tmp, target)


def parse_offset_ms(raw: str | None) -> int | None:
    if not raw or not isinstance(raw, str):
        return None
    m = OFFSET_RE.fullmatch(raw.strip())
    if not m:
        return None
    return int(round(float(m.group(1)) * 1000))


def gemini_post_json(api_key: str, payload: dict[str, Any], timeout_s: int = 180) -> dict[str, Any]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        GEMINI_API_BASE,
        data=body,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
            "User-Agent": "aistudio-build",
        },
        method="POST",
    )

    last_err: Exception | None = None
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            err_body = ""
            try:
                err_body = err.read().decode("utf-8", errors="ignore")
            except Exception:
                pass
            lowered = err_body.lower()
            if err.code in (429, 403) or any(
                token in lowered
                for token in ("resource_exhausted", "quota", "billing", "api_key_invalid", "permission_denied")
            ):
                raise GeminiQuotaOrAuthError(f"HTTP {err.code}: {err_body[:240]}") from err
            if err.code == 404 or "not found" in lowered:
                raise GeminiModelNotFoundError(f"HTTP {err.code}: {err_body[:240]}") from err
            if 500 <= err.code < 600 and attempt == 0:
                last_err = err
                time.sleep(2.0)
                continue
            raise RuntimeError(f"Gemini HTTP {err.code}: {err_body[:240]}") from err
        except urllib.error.URLError as err:
            last_err = err
            if attempt == 0:
                time.sleep(2.0)
                continue
            raise RuntimeError(f"Ошибка сети при запросе к Gemini: {err}") from err
    raise RuntimeError(f"Gemini request failed: {last_err}")


def extract_gemini_audio(resp: dict[str, Any]) -> tuple[bytes, str]:
    output_audio = resp.get("output_audio")
    if isinstance(output_audio, dict) and isinstance(output_audio.get("data"), str):
        mime = str(output_audio.get("mime_type") or "audio/wav")
        return base64.b64decode(output_audio["data"]), mime

    for step in resp.get("steps") or []:
        if not isinstance(step, dict):
            continue
        for part in step.get("content") or []:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "audio" and isinstance(part.get("data"), str):
                mime = str(part.get("mime_type") or "audio/wav")
                return base64.b64decode(part["data"]), mime

    for out in resp.get("outputs") or []:
        if not isinstance(out, dict):
            continue
        if out.get("type") == "audio" and isinstance(out.get("data"), str):
            mime = str(out.get("mime_type") or "audio/wav")
            return base64.b64decode(out["data"]), mime

    raise RuntimeError("В ответе Gemini TTS не найдены аудиоданные.")


def compress_to_mp3(audio_bytes: bytes, mime_type: str, bitrate: str) -> tuple[bytes, int]:
    """Compresses Gemini WAV/PCM/MP3 audio to mono 24 kHz MP3 and returns (mp3_bytes, duration_ms)."""
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        is_wav = audio_bytes[:4] == b"RIFF" or "wav" in mime_type.lower()
        is_mp3 = audio_bytes[:3] == b"ID3" or "mpeg" in mime_type.lower() or "mp3" in mime_type.lower()
        out_mp3 = tmp_path / "out.mp3"

        if is_wav:
            in_file = tmp_path / "in.wav"
            in_file.write_bytes(audio_bytes)
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(in_file),
                "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", bitrate,
                str(out_mp3),
            ]
        elif is_mp3:
            in_file = tmp_path / "in.mp3"
            in_file.write_bytes(audio_bytes)
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(in_file),
                "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", bitrate,
                str(out_mp3),
            ]
        else:
            in_file = tmp_path / "in.pcm"
            in_file.write_bytes(audio_bytes)
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "s16le", "-ar", "24000", "-ac", "1",
                "-i", str(in_file),
                "-codec:a", "libmp3lame", "-b:a", bitrate,
                str(out_mp3),
            ]

        subprocess.run(cmd, check=True)
        mp3_bytes = out_mp3.read_bytes()

        duration_ms = 0
        if shutil.which("ffprobe"):
            probe = subprocess.run(
                [
                    "ffprobe", "-v", "error",
                    "-show_entries", "format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1",
                    str(out_mp3),
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            try:
                duration_ms = int(round(float(probe.stdout.strip()) * 1000))
            except ValueError:
                duration_ms = 0

        return mp3_bytes, duration_ms


def gemini_transcribe_words(api_key: str, mp3_bytes: bytes) -> list[dict[str, Any]]:
    last_err: Exception | None = None
    for model in GEMINI_TRANSCRIBE_MODELS:
        payload = {
            "model": model,
            "input": [
                {
                    "type": "audio",
                    "mime_type": "audio/mp3",
                    "data": base64.b64encode(mp3_bytes).decode("ascii"),
                },
                {
                    "type": "text",
                    "text": "Transcribe this Russian lecture audio accurately.",
                },
            ],
            "generation_config": {
                "transcription_config": {
                    "timestamp_granularities": ["word"],
                }
            },
            "store": False,
        }
        try:
            resp = gemini_post_json(api_key, payload, timeout_s=180)
        except (GeminiQuotaOrAuthError, GeminiModelNotFoundError) as err:
            last_err = err
            continue
        words: list[dict[str, Any]] = []

        for step in resp.get("steps") or []:
            if not isinstance(step, dict):
                continue
            for part in step.get("content") or []:
                if not isinstance(part, dict):
                    continue
                for ann in part.get("annotations") or []:
                    if not isinstance(ann, dict) or ann.get("type") != "word_info":
                        continue
                    text = str(ann.get("text") or "").strip()
                    start_ms = parse_offset_ms(ann.get("start_offset"))
                    end_ms = parse_offset_ms(ann.get("end_offset"))
                    if not text or start_ms is None:
                        continue
                    words.append({
                        "text": text,
                        "startMs": start_ms,
                        "endMs": end_ms if end_ms is not None else start_ms + 120,
                    })
        if words:
            return words
    if last_err is not None:
        raise last_err
    return []


def synthesize_with_gemini(
    api_key: str,
    item_id: str,
    text: str,
    segments: list[dict[str, Any]],
    gemini_voice: str,
    bitrate: str,
    preferred_model: str = "",
) -> tuple[bytes, dict[str, Any], str]:
    models_to_try = (
        (preferred_model,) + tuple(m for m in GEMINI_TTS_MODELS if m != preferred_model)
        if preferred_model
        else GEMINI_TTS_MODELS
    )
    last_error: Exception | None = None
    last_quota_error: GeminiQuotaOrAuthError | None = None
    used_model = models_to_try[0]
    raw_audio: bytes | None = None
    mime_type = "audio/wav"

    for model in models_to_try:
        payload = {
            "model": model,
            "input": [
                {
                    "type": "text",
                    "text": text,
                    "annotations": [
                        {
                            "type": "speech_metadata",
                            "style": GEMINI_STYLE_PROMPT,
                        }
                    ],
                }
            ],
            "response_format": {"type": "audio"},
            "generation_config": {
                "speech_config": [
                    {
                        "language": "ru-RU",
                        "voice": gemini_voice,
                    }
                ]
            },
            "store": False,
        }
        try:
            resp = gemini_post_json(api_key, payload, timeout_s=240)
            raw_audio, mime_type = extract_gemini_audio(resp)
            used_model = model
            break
        except GeminiQuotaOrAuthError as err:
            last_quota_error = err
            last_error = err
            print(f"  [Gemini] Модель {model} упёрлась в лимит - пробую следующую...", flush=True)
            continue
        except GeminiModelNotFoundError as err:
            last_error = err
            continue

    if raw_audio is None:
        if last_quota_error is not None:
            raise last_quota_error
        raise RuntimeError(f"Ни одна модель Gemini TTS недоступна: {last_error}")

    mp3_bytes, duration_ms = compress_to_mp3(raw_audio, mime_type, bitrate)
    voice_label = f"{used_model} ({gemini_voice}, ru-RU)"

    timings: dict[str, Any]
    try:
        word_events = gemini_transcribe_words(api_key, mp3_bytes)
        if word_events:
            timings = build_aligned_timings_from_ms(
                item_id, voice_label, segments, word_events, fallback_duration_ms=duration_ms
            )
            if duration_ms > 0:
                timings["durationMs"] = duration_ms
        else:
            timings = build_proportional_timings(item_id, voice_label, segments, duration_ms)
    except Exception as err:
        print(
            f"  [Warn] Таймкоды transcribe для {item_id} пропущены ({err}); "
            "использую пропорциональную разметку.",
            flush=True,
        )
        timings = build_proportional_timings(item_id, voice_label, segments, duration_ms)

    return mp3_bytes, timings, voice_label


async def synthesize_with_edge_tts(
    edge_tts: Any,
    voice: str,
    rate: str,
    text: str,
) -> tuple[bytes, list[dict[str, Any]]]:
    try:
        communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate, boundary="WordBoundary")
    except TypeError:
        communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)

    audio_chunks = bytearray()
    word_events: list[dict[str, Any]] = []

    async for chunk in communicate.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_chunks.extend(chunk.get("data", b""))
        elif ctype == "WordBoundary":
            offset_ms = int(round(int(chunk.get("offset", 0)) / 10000))
            duration_ms = int(round(int(chunk.get("duration", 0)) / 10000))
            word_events.append({
                "startMs": offset_ms,
                "endMs": offset_ms + max(40, duration_ms),
                "text": str(chunk.get("text", "")),
            })

    return bytes(audio_chunks), word_events


def parse_kinds(raw: str) -> list[str]:
    cleaned = (raw or "all").strip().lower()
    if cleaned == "all":
        return list(VALID_KINDS)
    result: list[str] = []
    for part in cleaned.split(","):
        k = part.strip()
        if not k:
            continue
        if k not in VALID_KINDS:
            raise ValueError(f"Неизвестный тип контента '{k}'. Доступно: all, themes, lectures, tickets.")
        if k not in result:
            result.append(k)
    return result or list(VALID_KINDS)


def save_manifest(manifest_path: Path, manifest: dict[str, Any]) -> None:
    manifest["updatedAt"] = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    atomic_write_bytes(
        manifest_path,
        (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
    )


async def run_generation(args: argparse.Namespace) -> int:
    discipline_id: str = args.discipline_id.strip()
    if not DISCIPLINE_ID_RE.fullmatch(discipline_id):
        print(f"Ошибка: некорректный ID дисциплины '{discipline_id}'.", file=sys.stderr)
        return 2

    try:
        kinds = parse_kinds(args.kind)
    except ValueError as err:
        print(f"Ошибка: {err}", file=sys.stderr)
        return 2

    engine_mode: str = args.engine
    if engine_mode not in VALID_ENGINES:
        print(f"Ошибка: неизвестный движок '{engine_mode}'.", file=sys.stderr)
        return 2

    only_ids: set[str] | None = None
    if args.only:
        only_ids = set()
        for raw_id in args.only.split(","):
            qid = raw_id.strip()
            if not qid:
                continue
            if not ITEM_ID_RE.fullmatch(qid):
                print(f"Ошибка: некорректный ID элемента '{qid}'.", file=sys.stderr)
                return 2
            only_ids.add(qid)

    items = load_discipline_items(discipline_id, kinds)
    if not items:
        print(f"В дисциплине '{discipline_id}' нет элементов для типов: {', '.join(kinds)}.")
        return 0

    out_dir = ensure_inside(AUDIO_ROOT_DIR, AUDIO_ROOT_DIR / discipline_id)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = ensure_inside(out_dir, out_dir / "manifest.json")

    manifest: dict[str, Any] = {
        "disciplineId": discipline_id,
        "voice": args.voice,
        "engine": engine_mode,
        "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "items": {},
    }
    if manifest_path.is_file():
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(existing, dict) and isinstance(existing.get("items"), dict):
                manifest["items"] = existing["items"]
                if isinstance(existing.get("voice"), str) and existing["voice"].strip():
                    manifest["voice"] = existing["voice"]
        except Exception:
            pass

    api_key = load_env_key("GEMINI_API_KEY") if engine_mode in ("hybrid", "gemini") else ""
    has_ffmpeg = shutil.which("ffmpeg") is not None
    gemini_exhausted = False
    fallback_announced = False

    if engine_mode in ("hybrid", "gemini"):
        if not api_key:
            gemini_exhausted = True
            if engine_mode == "gemini":
                print("Ошибка: GEMINI_API_KEY не задан.", file=sys.stderr)
                return 3
        elif not has_ffmpeg:
            gemini_exhausted = True
            if engine_mode == "gemini":
                print("Ошибка: не найден ffmpeg (нужен для сжатия в MP3).", file=sys.stderr)
                return 3

    edge_tts_mod: Any = None
    edge_tts_checked = False

    def ensure_edge_tts() -> Any | None:
        nonlocal edge_tts_mod, edge_tts_checked
        if edge_tts_checked:
            return edge_tts_mod
        edge_tts_checked = True
        try:
            import edge_tts  # type: ignore
            edge_tts_mod = edge_tts
        except ImportError:
            edge_tts_mod = None
        return edge_tts_mod

    generated_gemini = 0
    generated_edge = 0
    skipped_count = 0
    remaining_for_edge = 0

    for item_kind, item in items:
        item_id = str(item.get("id") or "").strip()
        if not ITEM_ID_RE.fullmatch(item_id):
            continue
        if only_ids is not None and item_id not in only_ids:
            continue

        segments = extract_item_segments(item, item_kind)
        if not segments:
            continue

        spoken_script = " . ".join(
            seg["spokenText"].rstrip(".")
            for seg in segments
            if seg["spokenText"].strip()
        ).strip()
        if not spoken_script:
            continue

        text_hash = compute_text_hash(segments)
        prev_item = manifest["items"].get(item_id)
        mp3_path = ensure_inside(out_dir, out_dir / f"{item_id}.mp3")
        timings_path = ensure_inside(out_dir, out_dir / f"{item_id}.timings.json")

        if (
            not args.force
            and isinstance(prev_item, dict)
            and prev_item.get("textHash") == text_hash
            and mp3_path.is_file()
            and timings_path.is_file()
        ):
            # Upgrade edge-tts -> gemini only when explicitly requested via --engine gemini
            prev_engine = str(prev_item.get("engine") or "").lower()
            if not (engine_mode == "gemini" and prev_engine == "edge-tts"):
                skipped_count += 1
                continue

        # 1. Try Gemini TTS first if allowed and still available
        if engine_mode in ("hybrid", "gemini") and not gemini_exhausted:
            print(f"[{item_kind}] Озвучиваю {item_id} через Gemini ({args.gemini_voice})...", flush=True)
            try:
                mp3_bytes, timings, voice_label = synthesize_with_gemini(
                    api_key=api_key,
                    item_id=item_id,
                    text=spoken_script,
                    segments=segments,
                    gemini_voice=args.gemini_voice,
                    bitrate=args.bitrate,
                    preferred_model=args.gemini_model,
                )
                atomic_write_bytes(mp3_path, mp3_bytes)
                atomic_write_bytes(
                    timings_path,
                    (json.dumps(timings, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"),
                )
                manifest["items"][item_id] = {
                    "src": f"/audio/{discipline_id}/{item_id}.mp3",
                    "timingsSrc": f"/audio/{discipline_id}/{item_id}.timings.json",
                    "durationMs": timings["durationMs"],
                    "sizeBytes": len(mp3_bytes),
                    "textHash": text_hash,
                    "engine": "gemini",
                    "voice": voice_label,
                }
                manifest["voice"] = voice_label
                manifest["engine"] = "hybrid" if engine_mode == "hybrid" else "gemini"
                save_manifest(manifest_path, manifest)
                generated_gemini += 1
                print(
                    f"  OK Gemini: {item_id}.mp3 ({len(mp3_bytes) // 1024} KB, {timings['durationMs'] / 1000:.1f}s)",
                    flush=True,
                )
                continue
            except GeminiQuotaOrAuthError as err:
                gemini_exhausted = True
                print(f"  [Gemini] Квота/доступ остановлены: {err}", flush=True)
                if engine_mode == "gemini":
                    print(
                        f"Остановлено: озвучено Gemini {generated_gemini}, пропущено {skipped_count}.",
                        flush=True,
                    )
                    return 0 if generated_gemini > 0 else 4
            except Exception as err:
                if engine_mode == "gemini":
                    print(f"  [Gemini] Ошибка на {item_id}: {err}", file=sys.stderr, flush=True)
                    return 1
                print(f"  [Gemini] Ошибка на {item_id}: {err} - переключаю элемент на edge-tts.", flush=True)

        # 2. Free edge-tts fallback (or explicit --engine edge-tts)
        if engine_mode == "hybrid" and gemini_exhausted and not fallback_announced:
            fallback_announced = True
            print(
                f"[Hybrid TTS] Лимит Gemini API достигнут (или ключ не задан) - "
                f"переключаюсь на бесплатный edge-tts ({args.voice}) для всех оставшихся материалов",
                flush=True,
            )

        mod = ensure_edge_tts()
        if mod is None:
            remaining_for_edge += 1
            if remaining_for_edge == 1:
                print(
                    "Пакет edge-tts не установлен. Установите: pip install edge-tts",
                    file=sys.stderr,
                )
            continue

        print(f"[{item_kind}] Озвучиваю {item_id} через edge-tts ({args.voice})...", flush=True)
        audio_bytes, word_events = await synthesize_with_edge_tts(
            edge_tts=mod,
            voice=args.voice,
            rate=args.rate,
            text=spoken_script,
        )
        timings = build_aligned_timings_from_ms(item_id, args.voice, segments, word_events)

        atomic_write_bytes(mp3_path, audio_bytes)
        atomic_write_bytes(
            timings_path,
            (json.dumps(timings, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"),
        )
        manifest["items"][item_id] = {
            "src": f"/audio/{discipline_id}/{item_id}.mp3",
            "timingsSrc": f"/audio/{discipline_id}/{item_id}.timings.json",
            "durationMs": timings["durationMs"],
            "sizeBytes": len(audio_bytes),
            "textHash": text_hash,
            "engine": "edge-tts",
            "voice": args.voice,
        }
        manifest["voice"] = args.voice
        manifest["engine"] = "hybrid" if generated_gemini > 0 else "edge-tts"
        save_manifest(manifest_path, manifest)
        generated_edge += 1
        print(
            f"  OK edge-tts: {item_id}.mp3 ({len(audio_bytes) // 1024} KB, {timings['durationMs'] / 1000:.1f}s)",
            flush=True,
        )

    print(
        f"Готово: Gemini {generated_gemini}, edge-tts {generated_edge}, "
        f"пропущено (без изменений) {skipped_count}, ожидают edge-tts {remaining_for_edge}.",
        flush=True,
    )
    if remaining_for_edge > 0 and generated_gemini == 0 and generated_edge == 0 and skipped_count == 0:
        return 3
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Гибридный генератор озвучки Studium: Gemini TTS -> автоматический откат на бесплатный edge-tts"
    )
    parser.add_argument("discipline_id", help="ID дисциплины, например mdk-06-01 или op-09-ohrana-truda")
    parser.add_argument(
        "--kind",
        default="all",
        help="Типы материалов: all, themes, lectures, tickets или через запятую (например themes,lectures)",
    )
    parser.add_argument(
        "--engine",
        default="hybrid",
        choices=VALID_ENGINES,
        help="Режим генерации: hybrid (по умолчанию), gemini или edge-tts",
    )
    parser.add_argument(
        "--voice",
        default="ru-RU-SvetlanaNeural",
        help="Голос edge-tts (по умолчанию ru-RU-SvetlanaNeural)",
    )
    parser.add_argument(
        "--gemini-voice",
        default="Kore",
        help="Голос Gemini TTS (по умолчанию Kore)",
    )
    parser.add_argument(
        "--gemini-model",
        default="",
        help="Предпочитаемая модель Gemini TTS (например gemini-3.8-flash-lite-tts)",
    )
    parser.add_argument(
        "--bitrate",
        default="64k",
        help="Битрейт MP3 для Gemini TTS (по умолчанию 64k)",
    )
    parser.add_argument(
        "--rate",
        default="-2%",
        help="Скорость речи для edge-tts, например +0%% или -4%%",
    )
    parser.add_argument(
        "--only",
        default="",
        help="Список ID через запятую, например t01,t02 или q01,q02",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Переозвучить даже без изменений textHash",
    )
    return parser.parse_args()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run_generation(parse_args())))
