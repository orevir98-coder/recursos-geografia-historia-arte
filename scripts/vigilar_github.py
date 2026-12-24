#!/usr/bin/env python3
"""Vigilancia semanal ligera de repositorios y búsquedas en GitHub.

Usa exclusivamente la biblioteca estándar de Python.
No modifica data/recursos.json ni ejecuta comandos de Git.
"""

from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

RAIZ = Path(__file__).resolve().parent.parent
FUENTES_PATH = RAIZ / "data" / "radar_fuentes.json"
VISTOS_PATH = RAIZ / "data" / "radar_vistos.json"
DOSSIERES_DIR = RAIZ / "dossieres"

USER_AGENT = "RecursosCPRMurcia-Radar/1.0 (https://orevir98-coder.github.io/recursos-geografia-historia-arte/)"
PAUSA_ATOM_S = 0.6
PAUSA_API_S = 1.2
MAX_NOVEDADES_POR_REPO = 3
ATOM_NS = {"atom": "http://www.w3.org/2005/Atom"}
LICENCIAS_ABIERTAS = {
    "MIT", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "BSD-2-Clause",
    "BSD-3-Clause", "Apache-2.0", "GPL-2.0", "GPL-3.0", "LGPL-2.1",
    "LGPL-3.0", "MPL-2.0", "EUPL-1.2", "ISC", "Unlicense", "AGPL-3.0",
}


def limpiar_texto(raw: str | None, max_len: int = 120) -> str:
    if not raw:
        return ""
    txt = re.sub(r"<[^>]+>", " ", str(raw))
    txt = html.unescape(txt)
    txt = re.sub(r"\s+", " ", txt).replace("|", "/").strip()
    if len(txt) > max_len:
        txt = txt[: max_len - 1].rsplit(" ", 1)[0].rstrip(" ,;:-") + "…"
    return txt


def sentence_case_corto(texto: str) -> str:
    t = limpiar_texto(texto, 110)
    if not t:
        return "Sin título"
    return t


def pedir_url(url: str, accept: str = "*/*", es_api_github: bool = False) -> tuple[int, str, str]:
    headers = {"User-Agent": USER_AGENT, "Accept": accept}
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token and es_api_github:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, resp.read().decode("utf-8", errors="replace"), ""
    except urllib.error.HTTPError as e:
        return e.code, "", f"HTTP {e.code}"
    except Exception as e:
        return 0, "", type(e).__name__


def parsear_atom(xml_text: str) -> list[dict[str, str]]:
    if not xml_text.strip():
        return []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    salida: list[dict[str, str]] = []
    for entry in root.findall("atom:entry", ATOM_NS):
        eid = (entry.findtext("atom:id", "", ATOM_NS) or "").strip()
        titulo = (entry.findtext("atom:title", "", ATOM_NS) or "").strip()
        updated = (entry.findtext("atom:updated", "", ATOM_NS) or "").strip()
        link_el = entry.find("atom:link[@rel='alternate']", ATOM_NS)
        if link_el is None:
            link_el = entry.find("atom:link", ATOM_NS)
        href = (link_el.attrib.get("href", "") if link_el is not None else "").strip()
        if eid and (titulo or href):
            salida.append({
                "id": eid,
                "titulo": sentence_case_corto(titulo),
                "enlace": href,
                "fecha": updated[:10] if updated else "",
            })
    return salida


def sugerencia_para_repo_vigilado(repo: dict[str, Any], tipo_novedad: str) -> str:
    if repo.get("en_portal"):
        return "solo seguimiento"
    if tipo_novedad == "release":
        return "añadir al portal"
    return "solo seguimiento"


def sugerencia_para_descubrimiento(item: dict[str, Any]) -> str:
    lic = (item.get("license") or {}).get("spdx_id") or ""
    stars = int(item.get("stargazers_count") or 0)
    desc = (item.get("description") or "").lower()
    if item.get("archived"):
        return "descartar"
    if lic in LICENCIAS_ABIERTAS and stars >= 25:
        return "añadir al portal"
    if lic in LICENCIAS_ABIERTAS or stars >= 5 or any(k in desc for k in ("españa", "historia", "geograf", "arte", "gis", "mapa", "patrimonio")):
        return "solo seguimiento"
    return "descartar"


def cargar_json(ruta: Path, defecto: dict[str, Any]) -> dict[str, Any]:
    if not ruta.exists():
        return json.loads(json.dumps(defecto))
    return json.loads(ruta.read_text(encoding="utf-8"))


def guardar_json(ruta: Path, datos: dict[str, Any]) -> None:
    ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Radar semanal ligero de repositorios en GitHub.")
    parser.add_argument("--dry-run", action="store_true", help="No actualiza radar_vistos.json ni escribe el dossier.")
    args = parser.parse_args()

    fuentes = cargar_json(FUENTES_PATH, {"repositorios": [], "busquedas_github": []})
    vistos = cargar_json(VISTOS_PATH, {"actualizado": "", "entradas_vistas": {}, "repos_descubiertos": {}})
    entradas_vistas: dict[str, list[str]] = vistos.setdefault("entradas_vistas", {})
    repos_descubiertos: dict[str, str] = vistos.setdefault("repos_descubiertos", {})

    hoy = dt.date.today().isoformat()
    slugs_conocidos = {r["slug"].lower() for r in fuentes.get("repositorios", [])}

    novedades_repos: list[dict[str, str]] = []
    incidencias: list[str] = []

    for repo in fuentes.get("repositorios", []):
        slug = repo["slug"]
        ya_vistos = set(entradas_vistas.get(slug, []))
        tipo_novedad = "release"
        url_atom = f"https://github.com/{slug}/releases.atom"
        status, body, err = pedir_url(url_atom, accept="application/atom+xml,application/xml;q=0.9,*/*;q=0.8")
        entradas = parsear_atom(body) if status == 200 else []
        if not entradas:
            time.sleep(PAUSA_ATOM_S)
            tipo_novedad = "commit"
            url_commits = f"https://github.com/{slug}/commits.atom"
            st2, body2, err2 = pedir_url(url_commits, accept="application/atom+xml,application/xml;q=0.9,*/*;q=0.8")
            if st2 == 200:
                entradas = parsear_atom(body2)
            else:
                incidencias.append(f"{slug} (releases: {err or status}; commits: {err2 or st2})")
                time.sleep(PAUSA_ATOM_S)
                continue

        nuevas = [e for e in entradas if e["id"] not in ya_vistos][:MAX_NOVEDADES_POR_REPO]
        for e in nuevas:
            novedades_repos.append({
                "repo": slug,
                "ambito": repo.get("ambito", ""),
                "titulo": e["titulo"],
                "enlace": e["enlace"] or f"https://github.com/{slug}",
                "fecha": e["fecha"] or hoy,
                "tipo": tipo_novedad,
                "sugerencia": sugerencia_para_repo_vigilado(repo, tipo_novedad),
            })
            ya_vistos.add(e["id"])
        entradas_vistas[slug] = sorted(ya_vistos)[-60:]
        time.sleep(PAUSA_ATOM_S)

    hallazgos_busqueda: list[dict[str, str]] = []
    for bq in fuentes.get("busquedas_github", []):
        consulta = bq.get("consulta", "").strip()
        if not consulta:
            continue
        dias = int(bq.get("dias_actividad", 30))
        limite = int(bq.get("limite", 5))
        orden = bq.get("orden", "updated")
        desde = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
        q_full = f"{consulta} archived:false pushed:>={desde}"
        params = urllib.parse.urlencode({"q": q_full, "sort": orden, "order": "desc", "per_page": str(limite)})
        url_api = f"https://api.github.com/search/repositories?{params}"
        status, body, err = pedir_url(url_api, accept="application/vnd.github+json", es_api_github=True)
        if status != 200:
            incidencias.append(f"búsqueda {consulta}: {err or status}")
            time.sleep(PAUSA_API_S)
            continue
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            incidencias.append(f"búsqueda {consulta}: respuesta JSON no válida")
            time.sleep(PAUSA_API_S)
            continue
        for item in payload.get("items", []):
            full_name = (item.get("full_name") or "").strip()
            if not full_name:
                continue
            clave = full_name.lower()
            if clave in slugs_conocidos or clave in repos_descubiertos:
                continue
            lic = (item.get("license") or {}).get("spdx_id") or "sin licencia declarada"
            desc = limpiar_texto(item.get("description") or "sin descripción", 100)
            hallazgos_busqueda.append({
                "etiqueta": bq.get("etiqueta", consulta),
                "titulo": f"{full_name} ({desc})",
                "enlace": item.get("html_url") or f"https://github.com/{full_name}",
                "fecha": str(item.get("pushed_at") or "")[:10],
                "tipo": f"hallazgo ({lic}, {item.get('stargazers_count', 0)} estrellas)",
                "sugerencia": sugerencia_para_descubrimiento(item),
            })
            repos_descubiertos[clave] = hoy
        time.sleep(PAUSA_API_S)

    lineas: list[str] = [
        f"# Novedades semanales de GitHub ({hoy})",
        "",
        "Informe generado automáticamente mediante `scripts/vigilar_github.py` sin modificar `data/recursos.json` ni ejecutar comandos de Git.",
        "",
        "## 1. Resumen ejecutivo",
        "",
        f"1. Fecha del barrido: {hoy}.",
        f"2. Repositorios vigilados consultados: {len(fuentes.get('repositorios', []))}.",
        f"3. Novedades nuevas en repositorios vigilados: {len(novedades_repos)}.",
        f"4. Repositorios nuevos detectados en búsquedas abiertas: {len(hallazgos_busqueda)}.",
        f"5. Incidencias de acceso registradas: {len(incidencias)}.",
        "",
        "## 2. Novedades en repositorios vigilados",
        "",
    ]

    if novedades_repos:
        lineas.extend([
            "| Repositorio | Ámbito | Título | Enlace | Fecha | Tipo de novedad | Sugerencia provisional |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ])
        for n in novedades_repos:
            lineas.append(
                f"| `{n['repo']}` | {n['ambito']} | {n['titulo']} | [Ver]({n['enlace']}) | {n['fecha']} | {n['tipo']} | {n['sugerencia']} |"
            )
    else:
        lineas.append("No se han registrado releases ni commits nuevos respecto al estado guardado en `data/radar_vistos.json`.")

    lineas.extend([
        "",
        "## 3. Descubrimientos recientes en búsquedas de GitHub",
        "",
    ])

    if hallazgos_busqueda:
        lineas.extend([
            "| Búsqueda | Repositorio y descripción | Enlace | Fecha | Tipo de novedad | Sugerencia provisional |",
            "| --- | --- | --- | --- | --- | --- |",
        ])
        for h in hallazgos_busqueda:
            lineas.append(
                f"| {h['etiqueta']} | {h['titulo']} | [Ver]({h['enlace']}) | {h['fecha']} | {h['tipo']} | {h['sugerencia']} |"
            )
    else:
        lineas.append("No se han detectado repositorios nuevos en las búsquedas configuradas.")

    num_sig = 4
    if incidencias:
        lineas.extend(["", "## 4. Incidencias de consulta", ""])
        for idx, inc in enumerate(incidencias, start=1):
            lineas.append(f"{idx}. {inc}.")
        num_sig = 5

    lineas.extend([
        "",
        f"## {num_sig}. Siguiente paso recomendado",
        "",
        "Indica qué entradas de este informe deseas incorporar a la categoría `Repositorios y datos abiertos (GitHub)` utilizando la habilidad `incorporar-github` en `.agents/skills/incorporar-github/SKILL.md`. Ningún cambio se aplica automáticamente al catálogo público.",
        "",
    ])

    contenido = "\n".join(lineas)
    if args.dry_run:
        print(contenido)
        return 0

    DOSSIERES_DIR.mkdir(parents=True, exist_ok=True)
    salida_md = DOSSIERES_DIR / f"novedades_github_{hoy}.md"
    salida_md.write_text(contenido, encoding="utf-8")

    vistos["actualizado"] = hoy
    guardar_json(VISTOS_PATH, vistos)

    print(f"Informe escrito en: {salida_md}")
    print(f"Novedades en repositorios vigilados: {len(novedades_repos)}")
    print(f"Descubrimientos en búsquedas: {len(hallazgos_busqueda)}")
    print(f"Incidencias: {len(incidencias)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
