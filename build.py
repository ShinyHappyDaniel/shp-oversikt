#!/usr/bin/env python3
"""Bygger den publika SHP-översikten till index.html.

Läser dokument.json och modellreleaser.json i AGENTER/ASSISTENT/FILES/Shiny Admin/ och
skriver data.js plus en HTML-sida per kapitel (CSS och JS ligger i shp.css och shp.js). Nedräkningar räknas ut i webbläsaren, inte här, så sidan
visar rätt antal dagar även långt efter bygget.

INTEGRITET: sidan publiceras publikt. Modellernas personnummer, e-post, telefon
och adress filtreras bort här och når aldrig HTML:en. Se PUBLIKA_MODELLFALT.

Kör:  python3 build.py
"""
import hashlib
import json
import re
from datetime import date
from html import escape
from pathlib import Path

ROT = Path(__file__).resolve().parent
# Registren bor i ASSISTENT-agentens FILES, repot ligger i PROJEKT/SHP/.
ADMIN = ROT.parents[2] / "AGENTER" / "ASSISTENT" / "FILES" / "Shiny Admin"
DOKUMENT = ADMIN / "dokument.json"
RELEASER = ADMIN / "modellreleaser.json"
UT = ROT / "index.html"

# Enda modellfälten som får lämna maskinen. Allt annat om en modell är
# tredje parts personuppgift och stannar i det lokala registret.
PUBLIKA_MODELLFALT = {"namn"}

BOLAGSNAMN = {
    "concept": "Concept Agency",
    "ad": "Ad Agency",
    "båda": "Båda bolagen",
    "privat": "Privat",
    "": "Ospecificerat",
}

VARNING_GUL = 90   # dagar
VARNING_ROD = 30   # dagar

# Org.nr ser ut som personnummer men ska synas.
ORGNUMMER = {"559099-6285", "556787-8722"}
PNR = re.compile(r"\b(?:19|20)?\d{6}[-+]\d{4}\b")


def maskera_pnr(text: str) -> str:
    """Maskerar personnummer i fritext innan den publiceras.

    Noteringarna i dokument.json innehåller personnummer på styrelseledamöter,
    borgensmän och revisorer. Det är tredje parts personuppgifter och hör inte
    hemma på en publik sida, oavsett vad sidan i övrigt visar.
    """
    return PNR.sub(
        lambda m: m.group(0) if m.group(0) in ORGNUMMER else "[personnr dolt]", text
    )


# ---------------------------------------------------------------- villkor

def bedom_villkor(notering: str) -> dict:
    """Läser ut avslutsvillkoret ur noteringens fritext.

    Returnerar nivå 'ok' | 'atgard' | 'overifierat' plus en kort etikett.
    Motsvarar 180-dagarsanalysen i CLAUDE.md: larma aldrig utan att villkoret
    faktiskt är verifierat i avtalets särskilda villkor.
    """
    if "OVERIFIERADE" in notering or "overifierat" in notering.lower():
        return {"niva": "overifierat", "etikett": "Villkor ej verifierade"}
    if "anvisa köpare" in notering or "§16 gäller" in notering:
        return {"niva": "atgard", "etikett": "180-dagarsfrist gäller"}
    if "Avtalet avslutas per slutdatum" in notering:
        return {"niva": "ok", "etikett": "Avslutas per slutdatum"}
    if "VAL KRÄVS" in notering:
        # Ikano A3: ingen frist alls, men passivitet ger automatisk förlängning
        # på uthyrarens villkor. Åtgärd krävs, bara utan ett datum att räkna mot.
        return {"niva": "atgard", "etikett": "Val krävs vid hyrestidens slut"}
    if "Löst ut" in notering or "Inlöst" in notering:
        # Redan inlöst. Datid, inget kvar att göra.
        return {"niva": "ok", "etikett": "Inlöst och avslutat"}
    if "lösa ut" in notering or "inlösen" in notering.lower():
        return {"niva": "atgard", "etikett": "Inlösen pågår"}
    return {"niva": "overifierat", "etikett": "Villkor ej granskade"}


def har_konflikt(notering: str) -> tuple[str, str]:
    """Delar upp noteringen i (konflikttext, resten).

    En DATUMKONFLIKT-notis lyfts ut och visas som egen varning, så den ska inte
    stå kvar i brödtexten och sägas två gånger.
    """
    trav = re.search(r"\s*DATUMKONFLIKT[^:]*:\s*(.+)$", notering, re.S)
    if not trav:
        return "", notering
    return trav.group(1).strip(), notering[: trav.start()].rstrip()


# ---------------------------------------------------------------- kundnamn

# Motpartsfältet är fritext ("Lars Edholm / Ikano Bank AB (publ)"). Filterknapparna
# behöver ett kort, stabilt namn. Första träffen (delsträng, gemener) vinner.
KUND_REGLER = [
    ("release finans", "Release Finans"),
    ("ikano", "Ikano"),
    ("riddermark", "Riddermark"),
    ("telia", "Telia"),
    ("yavuz", "Yavuz Demir"),
    ("infracom", "Infracom"),
    ("trygg-hansa", "Trygg-Hansa"),
    ("länsförsäkringar", "Länsförsäkringar"),
    ("if skadeförsäkring", "If"),
    ("gefvert", "Söderberg & Partners"),
    ("svedea", "Svedea"),
    ("euro accident", "Euro Accident"),
    ("fujifilm", "Fujifilm"),
    ("handelskammare", "Stockholms Handelskammare"),
    ("heister", "Heister"),
    ("jupiter", "Jupiter"),
    ("safeteam", "Safeteam"),
    ("b-mærket", "B-Mærket"),
    ("bolagsverket", "Bolagshandlingar"),
    ("shiny happy people", "Bolagshandlingar"),
    ("olsén", "Bolagshandlingar"),
]


def kort_namn(text: str) -> str:
    """'Preem AB (via Bold Scandinavia)' -> 'Preem'."""
    t = re.sub(r"\s*\(.*?\)", "", text).strip()
    return re.sub(r"\s+AB$", "", t)


def kund_for(part: str) -> str:
    low = part.lower()
    for nyckel, etikett in KUND_REGLER:
        if nyckel in low:
            return etikett
    return kort_namn(part) or "Övrigt"


def kund_for_lucka(produktion: str) -> str:
    return re.sub(r"-inspelning$", "", produktion.split(",")[0].strip())


# ---------------------------------------------------------------- laddning

def las_dokument() -> list[dict]:
    return json.loads(DOKUMENT.read_text(encoding="utf-8"))


def las_releaser() -> dict:
    return json.loads(RELEASER.read_text(encoding="utf-8"))


def rensa_modell(release: dict) -> dict:
    """Kopierar en release utan känsliga personuppgifter."""
    ren = {k: v for k, v in release.items() if k != "modell"}
    ren["modell"] = {
        k: v for k, v in release["modell"].items() if k in PUBLIKA_MODELLFALT
    }
    return ren


def bygg_data() -> dict:
    dokument = las_dokument()
    reg = las_releaser()

    leasing, ovriga, forsakringar = [], [], []
    for d in dokument:
        d["notering"] = maskera_pnr(d["notering"])
        d["kund"] = kund_for(d["part"])
        kat = d["kategori"]
        if kat == "Försäkring":
            forsakringar.append(d)
        elif kat == "Leasingavtal":
            post = dict(d)
            post["villkor"] = bedom_villkor(d["notering"])
            post["konflikt"], post["notering"] = har_konflikt(d["notering"])
            # Ett avtal är en leasing om det har en månadsavgift, eller om namnet
            # säger det. Zeekr-bilen saknar registrerad avgift men är en leasing.
            ar_leasing = d.get("manadsavgift_sek") or d["namn"].startswith("Leasing ")
            (leasing if ar_leasing else ovriga).append(post)

    # Utgångna avtal sist, aktiva sorterade på närmast förfall.
    leasing.sort(key=lambda d: (d["status"] == "utgången", d["slutdatum"] or "9999"))
    forsakringar.sort(key=lambda d: d["slutdatum"] or "9999")
    ovriga.sort(key=lambda d: d["namn"])

    releaser = [rensa_modell(r) for r in reg["releaser"]]
    for r in releaser:
        r["notering"] = maskera_pnr(r["notering"])
        r["kund"] = kort_namn(r["slutkund"])
    luckor = [dict(l, kund=kund_for_lucka(l["produktion"])) for l in reg["luckor"]]
    releaser.sort(key=lambda r: (r["nyttjande"]["slut"] or "9999"))

    return {
        "byggd": date.today().isoformat(),
        "varning": {"gul": VARNING_GUL, "rod": VARNING_ROD},
        "bolagsnamn": BOLAGSNAMN,
        "leasing": leasing,
        "ovriga": ovriga,
        "forsakringar": forsakringar,
        "releaser": releaser,
        "luckor": luckor,
    }


# ---------------------------------------------------------------- sidor

# (fil, id, rubrik, beskrivning). Ordningen är navigeringens ordning.
SIDOR = [
    ("action.html", "action", "Action required", "Det som behöver göras nu"),
    ("leasing.html", "leasing", "Leasing", "Leasingavtal, avgifter och slutdatum"),
    ("insurance.html", "insurance", "Insurance", "Försäkringar och förnyelser"),
    ("releases.html", "releases", "Model releases", "Signerade modellavtal och nyttjanderätter"),
    ("missing.html", "missing", "Missing releases", "Produktioner utan hittad release"),
    ("other.html", "other", "Other agreements", "Bolagshandlingar och övriga avtal"),
]

SIDMALL = """<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>__TITEL__ | SHP Översikt</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@400;500&family=Red+Hat+Mono:wght@300;400;500;600&family=Red+Hat+Text:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="shp.css?v=__CSSV__">
</head>
<body data-sida="__ID__">
<div class="app">

<div class="header">
  <div class="header-top">
    <a class="header-logo" href="index.html" data-lank><img src="logo-vit.png" alt="Shiny Happy People"></a>
    <div class="header-user">Byggd __BYGGD__</div>
  </div>
  <h1 class="header-main">__RUBRIK__</h1>
  <div class="header-sub">__BESKRIVNING__</div>
</div>

<nav class="tabs" id="nav" aria-label="Kapitel"></nav>

<div id="verktyg"></div>
<main id="innehall"></main>

<footer>
  Byggd __BYGGD__ från <code>dokument.json</code> och <code>modellreleaser.json</code>.
  Nedräkningar uppdateras i webbläsaren och är alltid aktuella.
  Poster utan bolagstillhörighet (gemensamma, privata, ospecificerade) visas under båda bolagen.
  Modellernas personnummer, e-post och telefon publiceras aldrig här.
</footer>

</div>
<script src="data.js?v=__DATAV__"></script>
<script src="shp.js?v=__JSV__"></script>
</body>
</html>
"""


def hash_av(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]


def main() -> None:
    data = bygg_data()
    data["sidor"] = [
        {"fil": f, "id": i, "rubrik": r, "beskrivning": b} for f, i, r, b in SIDOR
    ]
    data_js = "const DATA = " + json.dumps(data, ensure_ascii=False) + ";\n"
    (ROT / "data.js").write_text(data_js, encoding="utf-8")

    css = (ROT / "shp.css").read_text(encoding="utf-8")
    js = (ROT / "shp.js").read_text(encoding="utf-8")
    versioner = {"__CSSV__": hash_av(css), "__JSV__": hash_av(js), "__DATAV__": hash_av(data_js)}

    skrivna = [ROT / "data.js"]
    alla = [("index.html", "overview", "Översikt", "Leasing, försäkringar och modellreleaser")]
    alla += [(f, i, r, b) for f, i, r, b in SIDOR]
    for fil, sid, rubrik, beskr in alla:
        html = (
            SIDMALL
            .replace("__TITEL__", escape(rubrik))
            .replace("__RUBRIK__", escape(rubrik))
            .replace("__BESKRIVNING__", escape(beskr))
            .replace("__ID__", sid)
            .replace("__BYGGD__", escape(data["byggd"]))
        )
        for k, v in versioner.items():
            html = html.replace(k, v)
        (ROT / fil).write_text(html, encoding="utf-8")
        skrivna.append(ROT / fil)

    # Skyddsnät: personnummer får aldrig hamna i en publicerad fil.
    lackor = set()
    for f in skrivna + [ROT / "shp.js", ROT / "shp.css"]:
        for t in PNR.findall(f.read_text(encoding="utf-8")):
            if t not in ORGNUMMER:
                lackor.add(t)
    if lackor:
        raise SystemExit(f"AVBRYTER: personnummer i utdata: {sorted(lackor)}")

    print(f"Skrev {len(skrivna)} filer ({data_js.__len__():,} tecken data)")
    print(f"  {len(data['leasing'])} leasingavtal, {len(data['forsakringar'])} försäkringar, "
          f"{len(data['releaser'])} releaser, {len(data['luckor'])} luckor, "
          f"{len(data['ovriga'])} övriga")


if __name__ == "__main__":
    main()
