#!/usr/bin/env python3
"""
FootGW - atualiza as notícias.

Descarrega os feeds públicos das redações fixas e de outros meios terceiros,
mantém só notícias de futebol, marca as da Guiné-Bissau e grava dados/noticias.js.

Corre sozinho de 15 em 15 minutos neste computador, ou de 6 em 6 horas no GitHub.
Também pode correr à mão:  python atualizar.py
Usa apenas a biblioteca padrão do Python (não precisa de pip).
"""

from __future__ import annotations

import calendar
import hashlib
import html
import json
import os
import re
import ssl
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse

RAIZ = Path(__file__).resolve().parent
PASTA_DADOS = RAIZ / "dados"
LOCK = PASTA_DADOS / "atualizar.lock"
LOCK_MAXIMO = 20 * 60  # um processo preso não bloqueia a seguinte atualização para sempre

CONFIG = {
    "timeout": 15,            # segundos por fonte (por página de feed)
    "max_por_fonte": 150,     # notícias guardadas por fonte
    "max_total": 600,         # notícias guardadas no total
    "user_agent": "FootGWAgregador/1.0 (agregador de noticias de futebol)",
    # Caminho para um cacert.pem, só se o Python não conseguir validar os certificados HTTPS.
    "cafile": None,
}

# Termos de Guiné-Bissau (texto sem acentos e em minúsculas).
# "guineense" só conta se não vier de "equato-guineense" (Guiné Equatorial).
RE_GUINE_BISSAU = re.compile(
    r"guine\s*-?\s*bissau|guinea[\s-]*bissau|\bbissau\b|\bdjurtus?\b|(?<![\w-])guineens[ea]s?\b"
)

# Termos de futebol, para separar notícias de futebol em fontes de temas mistos.
RE_FUTEBOL = re.compile(
    r"\b(?:futebol\w*|futbol\w*|soccer|football|selecc?ao\w*|selecionad\w*|seleccionad\w*"
    r"|golo\w*|goleador\w*|goal\w*|jogador\w*|treinador\w*|campeonat\w*|champions|libertadores"
    r"|premier league|la liga|bundesliga|serie a"
    r"|liga (?:europa|dos campeoes|das nacoes|nacional|portuguesa|africana|inglesa|espanhola|italiana)"
    r"|taca das nacoes|cafonline|caf|fifa|uefa|benfica|sporting|fc porto|penalt\w*|derbi|estadio\w*"
    r"|guarda-redes|djurtus?|bola)\b"
)
# Desporto que não é futebol. Se aparecer, a notícia só fica quando há um termo forte de futebol.
RE_OUTRO_DESPORTO = re.compile(
    r"\b(?:hoquei\w*|hockey|nhl|\bnba\b|basquet\w*|basketball|tenis|tennis|formula\s*1|\bf1\b"
    r"|moto\s*gp|motogp|volei\w*|andebol|handball|rugby|ciclism\w*|atletismo|natacao"
    r"|\bmma\b|\bufc\b|boxe|nfl|baseball|beisebol|golfe|golf)\b"
)
RE_FUTEBOL_FORTE = re.compile(
    r"\b(?:futebol\w*|futbol\w*|soccer|football|premier league|la liga|bundesliga"
    r"|champions|libertadores|fifa|uefa|benfica|sporting|fc porto|djurtus?|caf)\b"
)

# Fontes. so_futebol=True: o feed só trata de futebol. False: é preciso um termo de futebol.
FONTES = [
    {
        "id": "nopintcha",
        "nome": "Nô Pintcha",
        # (url, páginas): cada página traz 10 artigos (?paged=2, 3, ...).
        # O feed geral tem as notícias mais recentes; o de desporto tem o arquivo.
        "feeds": [
            ("https://jornalnopintcha.gw/feed/", 10),
            ("https://jornalnopintcha.gw/category/desporto/feed/", 6),
        ],
        "site": "https://jornalnopintcha.gw/",
        "idioma": "pt",
        "so_futebol": False,
        "descricao": "Jornal guineense fundado em 1975. Principal fonte local da Guiné-Bissau, secção de desporto.",
    },
    {
        "id": "rtp",
        "nome": "RTP Notícias",
        "feed": "https://www.rtp.pt/noticias/rss/futebol-internacional",
        "site": "https://www.rtp.pt/noticias/futebol-internacional",
        "idioma": "pt",
        "so_futebol": True,
        "descricao": "Rádio e televisão de serviço público de Portugal, secção de futebol internacional.",
    },
    {
        "id": "minuto",
        "nome": "Notícias ao Minuto",
        "feed": "https://www.noticiasaominuto.com/rss/desporto",
        "site": "https://www.noticiasaominuto.com/desporto",
        "idioma": "pt",
        "so_futebol": False,
        "descricao": "Portal de notícias português, secção de desporto.",
    },
    {
        "id": "rfi",
        "nome": "RFI África",
        "feed": "https://www.rfi.fr/pt/africa/rss",
        "site": "https://www.rfi.fr/pt/africa/",
        "idioma": "pt",
        "so_futebol": False,
        "descricao": "Rádio Francesa Internacional, edição em português sobre África (inclui a Guiné-Bissau).",
    },
    {
        "id": "bbc",
        "nome": "BBC Sport",
        "feed": "https://feeds.bbci.co.uk/sport/football/rss.xml",
        "site": "https://www.bbc.com/sport/football",
        "idioma": "en",
        "so_futebol": True,
        "descricao": "BBC Sport, secção de futebol.",
    },
    {
        "id": "espn",
        "nome": "ESPN Soccer",
        "feed": "https://www.espn.com/espn/rss/soccer/news",
        "site": "https://www.espn.com/soccer/",
        "idioma": "en",
        "so_futebol": True,
        "descricao": "ESPN, notícias de futebol internacional.",
    },
    # Outros meios, fora da lista original. Cada um publica um feed público.
    {
        "id": "record",
        "nome": "Record",
        "feed": "https://www.record.pt/rss",
        "site": "https://www.record.pt/",
        "idioma": "pt",
        "so_futebol": False,
        "max": 40,
        "descricao": "Jornal desportivo português. Entram só as peças de futebol.",
    },
    {
        "id": "guardian",
        "nome": "The Guardian",
        "feed": "https://www.theguardian.com/football/rss",
        "site": "https://www.theguardian.com/football",
        "idioma": "en",
        "so_futebol": True,
        "max": 30,
        "descricao": "Jornal britânico, secção de futebol.",
    },
    {
        "id": "skysports",
        "nome": "Sky Sports",
        "feed": "https://www.skysports.com/rss/12040",
        "site": "https://www.skysports.com/football",
        "idioma": "en",
        "so_futebol": True,
        "max": 30,
        "descricao": "Sky Sports, feed de futebol.",
    },
    {
        "id": "bbc-africa",
        "nome": "BBC Sport África",
        "feed": "https://feeds.bbci.co.uk/sport/africa/rss.xml",
        "site": "https://www.bbc.com/sport/africa",
        "idioma": "en",
        "so_futebol": False,
        "max": 30,
        "descricao": "BBC Sport África. Útil para o futebol africano e para a Guiné-Bissau.",
    },
    {
        "id": "marca",
        "nome": "Marca",
        "feed": "https://www.marca.com/rss/futbol.xml",
        "site": "https://www.marca.com/futbol.html",
        "idioma": "es",
        "so_futebol": True,
        "max": 25,
        "descricao": "Jornal desportivo espanhol, secção de futebol. O texto é traduzido do espanhol.",
    },
    {
        "id": "africanews",
        "nome": "Africanews",
        "feed": "https://www.africanews.com/feed/rss",
        "site": "https://www.africanews.com/",
        "idioma": "en",
        "so_futebol": False,
        "max": 20,
        "descricao": "Agência pan-africana. Só ficam as peças de futebol.",
    },
    {
        "id": "fourfourtwo",
        "nome": "FourFourTwo",
        "feed": "https://www.fourfourtwo.com/feeds/all",
        "site": "https://www.fourfourtwo.com/",
        "idioma": "en",
        "so_futebol": True,
        "max": 20,
        "descricao": "Revista britânica de futebol.",
    },
]

NS_CONTENT = "{http://purl.org/rss/1.0/modules/content/}"
NS_MEDIA = "{http://search.yahoo.com/mrss/}"
NS_DC = "{http://purl.org/dc/elements/1.1/}"

CONTEXTO_SSL = (
    ssl.create_default_context(cafile=CONFIG["cafile"])
    if CONFIG["cafile"]
    else ssl.create_default_context()
)


# ---------- texto ----------

def normalizar(texto: str) -> str:
    """Minúsculas e sem acentos, para comparar palavras."""
    decomposto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in decomposto if not unicodedata.combining(c))


def limpar(texto_html: str) -> str:
    """Remove HTML, decodifica entidades e normaliza espaços."""
    texto = (texto_html or "").replace("<![CDATA[", " ").replace("]]>", " ")
    sem_tags = re.sub(r"<[^>]+>", " ", texto)
    return re.sub(r"\s+", " ", html.unescape(sem_tags)).strip()


def limpar_resumo(texto_html: str) -> str:
    """Resumo sem os rodapés automáticos dos feeds (ex.: 'The post ... first appeared on ...')."""
    texto = limpar(texto_html)
    i = texto.lower().find("first appeared on")
    if i != -1:
        j = texto.rfind("The post", 0, i)
        if j != -1:
            texto = texto[:j]
    texto = re.sub(r"\s*\[(?:…|\.\.\.)\]\s*$", "", texto)
    return texto.strip()


def resumo_curto(texto: str, maximo: int) -> str:
    """Corta no fim de uma palavra, sem partir palavras ao meio."""
    if len(texto) <= maximo:
        return texto
    corte = texto[:maximo]
    espaco = corte.rfind(" ")
    if espaco > maximo * 0.6:
        corte = corte[:espaco]
    return corte.rstrip(" ,;:-–") + "…"


def url_segura(url: str) -> bool:
    """Só aceita links http/https (evita javascript: e similares)."""
    partes = urlparse(url or "")
    return partes.scheme in ("http", "https") and bool(partes.netloc)


def ampliar_imagem(url: str | None) -> str | None:
    """Pede a versão maior quando o endereço traz uma miniatura (o hero estica as pequenas)."""
    if not url:
        return None
    return re.sub(
        r"(ichef\.bbci\.co\.uk/ace/standard/)(\d+)",
        lambda m: m.group(1) + "976" if int(m.group(2)) < 976 else m.group(0),
        url,
        count=1,
    )


def primeira_imagem(html_bruto: str) -> str | None:
    m = re.search(r"<img[^>]+src=[\"']([^\"']+)[\"']", html_bruto, re.I)
    if not m:
        return None
    url = html.unescape(m.group(1))
    return url if url_segura(url) else None


def id_noticia(link: str) -> str:
    """Identificador estável (ignora parâmetros de tracking como utm_*)."""
    partes = urlparse(link)
    base = (partes.netloc + partes.path).lower().rstrip("/")
    return hashlib.md5((base or link).encode("utf-8")).hexdigest()


# ---------- feeds RSS ----------

def texto_filho(elemento: ET.Element, tag: str) -> str:
    filho = elemento.find(tag)
    return (filho.text or "") if filho is not None else ""


def limite_dois_meses(agora: int | None = None) -> int:
    """Instante a partir do qual uma notícia ainda pode ficar no site."""
    momento = datetime.fromtimestamp(agora if agora is not None else time.time(), timezone.utc)
    mes = momento.month - 2
    ano = momento.year
    if mes < 1:
        mes += 12
        ano -= 1
    dia = min(momento.day, calendar.monthrange(ano, mes)[1])
    return int(datetime(ano, mes, dia, momento.hour, momento.minute, momento.second, tzinfo=timezone.utc).timestamp())


def recente(item: dict, limite: int) -> bool:
    try:
        return int(item.get("data") or 0) >= limite
    except (TypeError, ValueError):
        return False


def data_em_ts(data_pub: str, data_dc: str) -> int:
    for valor in (data_pub, data_dc):
        if not valor:
            continue
        try:
            return int(parsedate_to_datetime(valor).timestamp())
        except (TypeError, ValueError):
            pass
        try:
            return int(datetime.fromisoformat(valor.replace("Z", "+00:00")).timestamp())
        except ValueError:
            pass
    return int(time.time())


def extrair_item(item: ET.Element) -> dict | None:
    titulo = limpar(texto_filho(item, "title"))

    link = texto_filho(item, "link").strip()
    if not url_segura(link):
        link = texto_filho(item, "guid").strip()
    if not titulo or not url_segura(link):
        return None

    descricao = texto_filho(item, "description")
    conteudo = texto_filho(item, NS_CONTENT + "encoded")

    # Resumo: a descrição do feed; se faltar, só o primeiro parágrafo do conteúdo.
    resumo = limpar_resumo(descricao)
    if not resumo:
        m = re.search(r"<p[^>]*>(.*?)</p>", conteudo, re.S | re.I)
        if m:
            resumo = limpar_resumo(m.group(1))
    resumo = resumo_curto(resumo, 700)

    # Imagem: media:thumbnail, media:content, enclosure de imagem, ou <img> no HTML.
    imagem = None
    for tag in (NS_MEDIA + "thumbnail", NS_MEDIA + "content"):
        el = item.find(tag)
        if el is not None and url_segura(el.get("url", "")):
            imagem = el.get("url")
            break
    anexo = item.find("enclosure")
    if imagem is None and anexo is not None:
        if (anexo.get("type") or "").startswith("image/") and url_segura(anexo.get("url", "")):
            imagem = anexo.get("url")
    if imagem is None:
        imagem = primeira_imagem(descricao + " " + conteudo)

    return {
        "titulo": titulo,
        "link": link,
        "resumo": resumo,
        "imagem": ampliar_imagem(imagem),
        "data": data_em_ts(texto_filho(item, "pubDate"), texto_filho(item, NS_DC + "date")),
        "autor": texto_filho(item, NS_DC + "creator").strip(),
        "categoria": texto_filho(item, "category").strip(),
    }


def interpretar_rss(bruto: bytes) -> list[dict]:
    raiz = ET.fromstring(bruto)
    canal = raiz.find("channel")
    if canal is None:
        raise ValueError("formato não reconhecido (não é RSS 2.0)")
    itens = []
    for el in canal.findall("item"):
        item = extrair_item(el)
        if item is not None:
            itens.append(item)
    return itens


# ---------- busca ----------

def url_da_pagina(url: str, pagina: int) -> str:
    """Feeds WordPress paginam com ?paged=N."""
    if pagina == 1:
        return url
    separador = "&" if "?" in url else "?"
    return f"{url}{separador}paged={pagina}"


def descarregar_pagina(url: str) -> bytes:
    pedido = urllib.request.Request(
        url,
        headers={
            "User-Agent": CONFIG["user_agent"],
            "Accept": "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
        },
    )
    with urllib.request.urlopen(pedido, timeout=CONFIG["timeout"], context=CONTEXTO_SSL) as resposta:
        return resposta.read()


def obter_fonte(fonte: dict) -> tuple[list[dict] | None, str | None]:
    """
    Devolve (notícias, erro).
    - (None, erro): nada foi lido.
    - (notícias, None): tudo correu bem.
    - (notícias, erro): leitura parcial (alguma página ou feed falhou).
    Cada feed é lido página a página até vir uma página vazia ou um erro.
    """
    itens: list[dict] = []
    erro: str | None = None
    feeds = fonte["feeds"] if "feeds" in fonte else [(fonte["feed"], 1)]

    for url, paginas in feeds:
        for pagina in range(1, paginas + 1):
            try:
                bruto = descarregar_pagina(url_da_pagina(url, pagina))
            except urllib.error.HTTPError as exc:
                erro = erro or f"Resposta HTTP {exc.code}"
                break
            except Exception as exc:  # ligação, timeout, certificado, etc.
                erro = erro or f"Falha de ligação: {exc}"
                break

            try:
                novos = interpretar_rss(bruto)
            except Exception as exc:  # XML inválido ou formato desconhecido
                erro = erro or f"Formato de feed não reconhecido: {exc}"
                break

            if not novos:
                break
            itens.extend(novos)

    if not itens and erro:
        return None, erro
    return itens, erro


def buscar_todas(fontes: list[dict]) -> dict[str, tuple[list[dict] | None, str | None]]:
    with ThreadPoolExecutor(max_workers=len(fontes)) as pool:
        futuros = {f["id"]: pool.submit(obter_fonte, f) for f in fontes}
        return {chave: futuro.result() for chave, futuro in futuros.items()}


# ---------- imagens ----------

IMAGENS_FICHEIRO = PASTA_DADOS / "imagens.json"
MAX_NOVAS_IMAGENS = 200  # páginas de notícia lidas por execução, para não demorar
RE_OG_IMAGEM = [
    re.compile(r'<meta[^>]+property=["\']og:image(?::secure_url)?["\'][^>]*content=["\']([^"\']+)["\']', re.I),
    re.compile(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]*property=["\']og:image(?::secure_url)?["\']', re.I),
]


def imagem_generica(url: str) -> bool:
    """Logótipo, cabeçalho do jornal ou avatar, não a foto da notícia."""
    texto = (url or "").lower()
    return any(marca in texto for marca in ("cabecalho", "logo", "gravatar", "avatar", "favicon", "site-icon"))


def imagem_destaque(corpo: str, pagina: str) -> str | None:
    """Foto de destaque do artigo, quando o og:image é só o cabeçalho do site."""
    for tag in re.findall(r"<img\b[^>]*>", corpo, re.I):
        if not re.search(r"wp-post-image|single-featured-image", tag, re.I):
            continue
        origem = re.search(r"""src=["']([^"']+)["']""", tag, re.I)
        if not origem:
            continue
        url = html.unescape(urljoin(pagina, origem.group(1).strip()))
        if url_segura(url) and not imagem_generica(url):
            return ampliar_imagem(url)
    return None


def og_imagem(url_noticia: str) -> tuple[str | None, bool]:
    """
    Lê a foto da notícia. Prefere a imagem de destaque do artigo.
    Devolve (imagem, definitivo). Se a página não puder ser lida, definitivo é False
    e a leitura tenta-se de novo na execução seguinte.
    """
    pedido = urllib.request.Request(url_noticia, headers={"User-Agent": CONFIG["user_agent"]})
    try:
        with urllib.request.urlopen(pedido, timeout=CONFIG["timeout"], context=CONTEXTO_SSL) as resposta:
            corpo = resposta.read(400_000).decode("utf-8", "replace")
    except Exception:
        return None, False
    destaque = imagem_destaque(corpo, url_noticia)
    if destaque:
        return destaque, True
    for rx in RE_OG_IMAGEM:
        m = rx.search(corpo)
        if not m:
            continue
        imagem = html.unescape(urljoin(url_noticia, m.group(1).strip()))
        if url_segura(imagem) and not imagem_generica(imagem):
            return ampliar_imagem(imagem), True
    return None, True


def completar_imagens(itens: list[dict]) -> None:
    """
    Dá imagem às notícias que o feed não trouxe, usando a og:image da página.
    Uma imagem igual em duas ou mais notícias é um banner do site (ex.: o cabeçalho
    do jornal), não uma foto da notícia, e por isso é descartada.
    O resultado fica em dados/imagens.json para não ler a mesma página duas vezes.
    """
    mapa = ler_json(IMAGENS_FICHEIRO) or {}
    por_noticia: dict[str, str] = mapa.get("por_noticia", {})  # id -> url, "" = sem foto
    genericas: set[str] = set(mapa.get("genericas", []))

    def precisa_imagem(item: dict) -> bool:
        atual = item.get("imagem") or ""
        if atual and not imagem_generica(atual) and atual not in genericas:
            return False
        cache = por_noticia.get(item["id"])
        if cache is None:
            return True
        if not cache:
            return False
        return imagem_generica(cache) or cache in genericas

    pendentes = [i for i in itens if precisa_imagem(i)]
    pendentes.sort(key=lambda i: (not i.get("gb"),))
    pendentes = pendentes[:MAX_NOVAS_IMAGENS]

    with ThreadPoolExecutor(max_workers=8) as pool:
        lidas = list(pool.map(lambda i: (i, *og_imagem(i["link"])), pendentes))
    for item, imagem, definitivo in lidas:
        if definitivo:
            por_noticia[item["id"]] = imagem or ""

    contagem = Counter(url for url in por_noticia.values() if url)
    genericas.update(url for url, n in contagem.items() if n >= 2)

    ids_atuais = {i["id"] for i in itens}
    por_noticia = {k: v for k, v in por_noticia.items() if k in ids_atuais}

    for item in itens:
        if item.get("imagem"):
            item["imagem"] = ampliar_imagem(item["imagem"])
            continue
        url = por_noticia.get(item["id"], "")
        if url and (imagem_generica(url) or url in genericas):
            url = ""
        item["imagem"] = ampliar_imagem(url) if url else None

    conteudo = json.dumps(
        {"por_noticia": por_noticia, "genericas": sorted(genericas)},
        ensure_ascii=False,
        indent=1,
    )
    escrever_atomico(IMAGENS_FICHEIRO, conteudo)


# ---------- tradução (fontes que não estão em português) ----------

TRADUCOES_FICHEIRO = PASTA_DADOS / "traducoes.json"
TRADUCAO_LIMITE_DIARIO = 4500   # o MyMemory, sem chave, aceita cerca de 5000 caracteres por dia
TRADUCAO_MAX_POR_EXECUCAO = 60  # pedidos por execução, para não demorar
MYMEMORY_URL = "https://api.mymemory.translated.net/get"


class QuotaEsgotada(Exception):
    """O serviço de tradução atingiu o limite diário."""


def chave_texto(texto: str) -> str:
    return hashlib.md5(texto.encode("utf-8")).hexdigest()


def cortar_para_traducao(texto: str, max_bytes: int = 450) -> str:
    """O serviço aceita pedidos até 500 bytes. Corta no fim de uma frase, se possível."""
    if len(texto.encode("utf-8")) <= max_bytes:
        return texto
    corte = texto.encode("utf-8")[:max_bytes].decode("utf-8", "ignore")
    ponto = max(corte.rfind(". "), corte.rfind("; "))
    if ponto > len(corte) * 0.5:
        return corte[: ponto + 1]
    return corte.rsplit(" ", 1)[0]


def par_traducao(idioma: str) -> str | None:
    """Par de línguas do MyMemory. Português já não se traduz."""
    return {"en": "en|pt", "es": "es|pt", "fr": "fr|pt"}.get(idioma)


def traduzir_mymemory(texto: str, par: str) -> str | None:
    """Traduz para português. Devolve None se falhar; levanta QuotaEsgotada se o limite acabou."""
    url = MYMEMORY_URL + "?" + urlencode({"q": texto, "langpair": par})
    pedido = urllib.request.Request(url, headers={"User-Agent": CONFIG["user_agent"]})
    try:
        with urllib.request.urlopen(pedido, timeout=CONFIG["timeout"], context=CONTEXTO_SSL) as resposta:
            dados = json.loads(resposta.read().decode("utf-8"))
    except Exception:
        return None
    if dados.get("quotaFinished"):
        raise QuotaEsgotada()
    if str(dados.get("responseStatus")) != "200":
        return None
    traduzido = html.unescape(dados.get("responseData", {}).get("translatedText", "")).strip()
    return traduzido or None


def aplicar_traducoes(itens: list[dict]) -> None:
    """
    Põe em português os títulos e resumos das fontes em inglês, espanhol ou francês.
    Cada texto é traduzido uma só vez (cache em dados/traducoes.json).
    Títulos primeiro, depois resumos. Um resumo ainda sem tradução fica vazio,
    para não aparecer na língua original. O título fica nessa língua até ser traduzido.
    """
    mapa = ler_json(TRADUCOES_FICHEIRO) or {}
    cache: dict[str, str] = mapa.get("cache", {})
    uso = mapa.get("uso", {})
    hoje = date.today().isoformat()
    if uso.get("data") != hoje:
        uso = {"data": hoje, "caracteres": 0}

    for item in itens:
        item.setdefault("titulo_original", item["titulo"])
        item.setdefault("resumo_original", item.get("resumo", ""))

    estrangeiros = [i for i in itens if par_traducao(i.get("idioma", ""))]
    fila = [(i, "titulo") for i in estrangeiros if chave_texto(i["titulo_original"]) not in cache]
    fila += [
        (i, "resumo") for i in estrangeiros
        if i["resumo_original"] and chave_texto(i["resumo_original"]) not in cache
    ]

    feitos = 0
    try:
        for item, campo in fila:
            if feitos >= TRADUCAO_MAX_POR_EXECUCAO:
                break
            origem = item["titulo_original"] if campo == "titulo" else item["resumo_original"]
            texto = cortar_para_traducao(origem)
            if uso["caracteres"] + len(texto) > TRADUCAO_LIMITE_DIARIO:
                break
            traduzido = traduzir_mymemory(texto, par_traducao(item["idioma"]))
            feitos += 1
            if traduzido:
                cache[chave_texto(origem)] = traduzido
                uso["caracteres"] += len(texto)
    except QuotaEsgotada:
        pass  # continua na próxima execução

    for item in itens:
        if item["idioma"] == "pt":
            item["titulo"] = item["titulo_original"]
            item["resumo"] = item["resumo_original"]
            item["traduzido"] = False
            continue
        titulo_pt = cache.get(chave_texto(item["titulo_original"]))
        resumo_pt = cache.get(chave_texto(item["resumo_original"])) if item["resumo_original"] else ""
        item["titulo"] = titulo_pt or item["titulo_original"]
        item["resumo"] = resumo_pt or ""
        item["traduzido"] = bool(titulo_pt)

    escrever_atomico(TRADUCOES_FICHEIRO, json.dumps({"cache": cache, "uso": uso}, ensure_ascii=False, indent=0))


# ---------- classificação e cache ----------

def e_futebol(texto: str, so_futebol: bool) -> bool:
    if RE_OUTRO_DESPORTO.search(texto) and not RE_FUTEBOL_FORTE.search(texto):
        return False
    if so_futebol:
        return True
    return bool(RE_FUTEBOL.search(texto))


def filtrar(parseados: list[dict], fonte: dict) -> list[dict]:
    """Mantém só notícias de futebol e marca as que são da Guiné-Bissau."""
    saida = []
    for item in parseados:
        texto = normalizar(f"{item['titulo']} {item['resumo']} {item['categoria']}")
        if not e_futebol(texto, fonte["so_futebol"]):
            continue
        novo = dict(item)
        novo.update(
            id=id_noticia(item["link"]),
            fonte_id=fonte["id"],
            fonte_nome=fonte["nome"],
            idioma=fonte["idioma"],
            gb=bool(RE_GUINE_BISSAU.search(texto)),
        )
        saida.append(novo)
    return saida


def deduplicar(itens: list[dict], maximo: int) -> list[dict]:
    """Remove repetidos (mesmo link ou mesmo título). Primeiro a Guiné-Bissau, depois as mais recentes."""
    itens = sorted(itens, key=lambda i: (i["gb"], i["data"]), reverse=True)
    vistos: set[str] = set()
    saida = []
    for item in itens:
        chave_titulo = re.sub(r"[^a-z0-9]", "", normalizar(item["titulo"]))[:60]
        chave_t = "t:" + chave_titulo if chave_titulo else ""
        if item["id"] in vistos or (chave_t and chave_t in vistos):
            continue
        vistos.add(item["id"])
        if chave_t:
            vistos.add(chave_t)
        saida.append(item)
        if len(saida) >= maximo:
            break
    return saida


def ler_json(caminho: Path) -> dict | None:
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def escrever_atomico(caminho: Path, conteudo: str) -> None:
    temporario = caminho.with_name(caminho.name + ".tmp")
    temporario.write_text(conteudo, encoding="utf-8")
    os.replace(temporario, caminho)


def atualizar() -> dict:
    PASTA_DADOS.mkdir(exist_ok=True)
    anterior = ler_json(PASTA_DADOS / "noticias.json") or {}

    agora = int(time.time())
    limite = limite_dois_meses(agora)

    # Notícias da última atualização boa, por fonte: usadas se a fonte falhar agora.
    # As que já têm mais de dois meses não voltam a entrar.
    antigas: dict[str, list[dict]] = {}
    for item in anterior.get("itens", []):
        if recente(item, limite):
            antigas.setdefault(item["fonte_id"], []).append(item)

    resultados = buscar_todas(FONTES)
    estado = {}
    todos: list[dict] = []

    for fonte in FONTES:
        parseados, erro = resultados[fonte["id"]]
        ant = anterior.get("fontes", {}).get(fonte["id"], {})
        info = {
            "nome": fonte["nome"],
            "site": fonte["site"],
            "descricao": fonte["descricao"],
            "idioma": fonte["idioma"],
            "ok": parseados is not None,
            "erro": erro,
            "total": 0,
            "ultima_tentativa": agora,
            "ultimo_sucesso": ant.get("ultimo_sucesso"),
        }
        # O feed só traz os artigos mais recentes, por isso as já guardadas
        # ficam no cache, desde que não tenham mais de dois meses.
        if parseados is not None:
            novos = filtrar(parseados, fonte)
            ids_novos = {i["id"] for i in novos}
            guardadas = [i for i in antigas.get(fonte["id"], []) if i["id"] not in ids_novos]
            itens = novos + guardadas
            info["ultimo_sucesso"] = agora
        else:
            itens = antigas.get(fonte["id"], [])

        itens.sort(key=lambda i: i["data"], reverse=True)
        itens = [i for i in itens if recente(i, limite)]
        itens = itens[: fonte.get("max", CONFIG["max_por_fonte"])]
        info["total"] = len(itens)
        estado[fonte["id"]] = info
        todos.extend(itens)

    completar_imagens(todos)
    aplicar_traducoes(todos)

    dados = {
        "atualizado_em": agora,
        "fontes": estado,
        "itens": deduplicar(todos, CONFIG["max_total"]),
    }
    conteudo = json.dumps(dados, ensure_ascii=False, indent=1)
    escrever_atomico(PASTA_DADOS / "noticias.json", conteudo)
    escrever_atomico(PASTA_DADOS / "noticias.js", "window.FOOTGW = " + conteudo + ";\n")
    return dados


def adquirir_lock() -> bool:
    """Impede duas atualizações ao mesmo tempo. Devolve False se já houver uma a correr."""
    PASTA_DADOS.mkdir(exist_ok=True)
    for _ in range(2):
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            try:
                idade = time.time() - LOCK.stat().st_mtime
            except OSError:
                return False
            if idade < LOCK_MAXIMO:
                return False
            try:
                LOCK.unlink()
            except OSError:
                return False
            continue
        try:
            os.write(fd, str(os.getpid()).encode())
        finally:
            os.close(fd)
        return True
    return False


def libertar_lock() -> None:
    try:
        LOCK.unlink()
    except OSError:
        pass


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if not adquirir_lock():
        print("Já há uma atualização a correr.")
        return 0
    try:
        dados = atualizar()
    finally:
        libertar_lock()
    for info in dados["fontes"].values():
        estado = "OK   " if info["ok"] else "ERRO "
        detalhe = "" if info["ok"] else f" - {info['erro']}"
        print(f"{info['nome']:<22} {estado} {info['total']:>4} notícias{detalhe}")
    gb = sum(1 for i in dados["itens"] if i["gb"])
    print(f"Total: {len(dados['itens'])} notícias ({gb} da Guiné-Bissau)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
