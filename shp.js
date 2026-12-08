
const idag = new Date(); idag.setHours(0, 0, 0, 0);

const dagarKvar = iso => {
  if (!iso || iso.length !== 10) return null;
  return Math.round((new Date(iso + 'T00:00:00') - idag) / 86400000);
};

const niva = d => {
  if (d === null) return 'ingen';
  if (d < 0) return 'utgangen';
  if (d <= DATA.varning.rod) return 'rod';
  if (d <= DATA.varning.gul) return 'gul';
  return 'gron';
};

const NIVA_KLASS = { utgangen: 'rod', rod: 'rod', gul: 'gul', gron: 'gron', ingen: 'grå' };

const dagText = d => {
  if (d === null) return 'Inget slutdatum';
  if (d < 0) return `Utgången för ${Math.abs(d)} dgr sedan`;
  if (d === 0) return 'Går ut idag';
  if (d < 90) return `${d} dgr kvar`;
  const man = Math.round(d / 30.44);
  return man < 24 ? `${man} mån kvar` : `${(d / 365.25).toFixed(1)} år kvar`;
};

const esc = s => String(s ?? '').replace(/[&<>"]/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const kr = n => n == null ? '' : n.toLocaleString('sv-SE') + ' SEK';
const bolagsnamn = b => DATA.bolagsnamn[b] ?? b;

const gmail = t => t
  ? `<a href="https://mail.google.com/mail/u/0/#all/${t}" target="_blank" rel="noopener">Öppna i Gmail</a>` : '';
const drive = u => u
  ? `<a href="${esc(u)}" target="_blank" rel="noopener">Öppna i Drive</a>` : '';

/* ---------------------------------------------------------- renderare */

function kortLeasing(d) {
  const kvar = dagarKvar(d.slutdatum);
  const n = d.status === 'utgången' ? 'ingen' : niva(kvar);
  const villkorKlass = { ok: 'b-gron', atgard: 'b-gul', overifierat: 'b-bla' }[d.villkor.niva];
  return `
  <div class="kort niva-${NIVA_KLASS[n]}">
    <div class="kort-topp">
      <h3>${esc(d.namn)}</h3>
      <span class="badge b-${NIVA_KLASS[n]}">${d.status === 'utgången' ? 'Utgången' : esc(dagText(kvar))}</span>
    </div>
    <div class="meta">
      ${esc(bolagsnamn(d.bolag))} &nbsp;·&nbsp; ${esc(d.part)}
      ${d.avtalsnr ? ' &nbsp;·&nbsp; Avtal <b>' + esc(d.avtalsnr) + '</b>' : ''}
      ${d.manadsavgift_sek ? ' &nbsp;·&nbsp; <b>' + kr(d.manadsavgift_sek) + '</b>/mån exkl moms' : ''}
      <br>${esc(d.startdatum || '?')} &rarr; ${esc(d.slutdatum || '?')}
      &nbsp;·&nbsp; <span class="badge ${villkorKlass}">${esc(d.villkor.etikett)}</span>
    </div>
    ${d.konflikt ? `<p class="notering"><b>⚠ ${esc(d.konflikt)}</b></p>` : ''}
    <p class="notering">${esc(d.notering)}</p>
    <div class="lankar">${drive(d.drive_url)}${gmail(d.gmail_thread)}</div>
  </div>`;
}

function kortForsakring(d) {
  const kvar = dagarKvar(d.slutdatum);
  const n = niva(kvar);
  return `
  <div class="kort niva-${NIVA_KLASS[n]}">
    <div class="kort-topp">
      <h3>${esc(d.namn)}</h3>
      <span class="badge b-${NIVA_KLASS[n]}">${kvar === null ? 'Löpande' : esc(dagText(kvar))}</span>
    </div>
    <div class="meta">
      ${esc(bolagsnamn(d.bolag))} &nbsp;·&nbsp; ${esc(d.part)}
      ${d.avtalsnr ? ' &nbsp;·&nbsp; Nr <b>' + esc(d.avtalsnr) + '</b>' : ''}
      ${d.startdatum || d.slutdatum
        ? '<br>' + esc(d.startdatum || '?') + ' &rarr; ' + esc(d.slutdatum || 'tills vidare') : ''}
      ${d.kontakt ? '<br>' + esc(d.kontakt) : ''}
    </div>
    <p class="notering">${esc(d.notering)}</p>
    <div class="lankar">${drive(d.drive_url)}${gmail(d.gmail_thread)}</div>
  </div>`;
}

function kortRelease(r) {
  const slut = r.nyttjande.slut;
  const kvar = dagarKvar(slut);
  const saknas = r.status === 'saknas';
  const n = saknas ? 'rod' : (slut === null ? 'ingen' : niva(kvar));
  const badge = saknas
    ? '<span class="badge b-rod">Release saknas</span>'
    : `<span class="badge b-${NIVA_KLASS[n]}">${slut === null ? 'Eviga rättigheter' : esc(dagText(kvar))}</span>`;
  return `
  <div class="kort niva-${NIVA_KLASS[n]}">
    <div class="kort-topp">
      <h3>${esc(r.modell.namn)}</h3>
      ${badge}
    </div>
    <div class="meta">
      ${esc(bolagsnamn(r.bolag))} &nbsp;·&nbsp; Slutkund <b>${esc(r.slutkund)}</b>
      &nbsp;·&nbsp; ${esc(r.produktion)}
      <br>Fotograferat ${esc(r.fotodatum)}${r.plats ? ', ' + esc(r.plats) : ''}
      ${r.ersattning_sek ? ' &nbsp;·&nbsp; Ersättning <b>' + kr(r.ersattning_sek) + '</b>' : ''}
      &nbsp;·&nbsp; ${r.signerat
        ? '<span class="badge b-gron">Signerat ' + esc(r.signeringsdatum) + '</span>'
        : '<span class="badge b-rod">Ej signerat</span>'}
    </div>
    <div class="ratt">
      <div><div class="r-etikett">Marknad</div><div class="r-varde">${esc(r.marknad.join(', '))}</div></div>
      <div><div class="r-etikett">Tid</div><div class="r-varde">${esc(r.nyttjande.beskrivning)}</div></div>
      <div><div class="r-etikett">Medier</div><div class="r-varde">${esc(r.medier.join(', '))}</div></div>
      <div><div class="r-etikett">Går ut</div><div class="r-varde">${slut ? esc(slut) : 'Aldrig'}</div></div>
    </div>
    ${r.exklusivitet ? '<p class="notering"><b>Exklusivitet gäller.</b></p>' : ''}
    <p class="notering">${esc(r.notering)}</p>
    <div class="lankar">${drive(r.drive_url)}${gmail(r.gmail_thread)}</div>
  </div>`;
}

function kortOvrig(d) {
  return `
  <div class="kort niva-bla">
    <div class="kort-topp">
      <h3>${esc(d.namn)}</h3>
      <span class="badge b-grå">${esc(bolagsnamn(d.bolag))}</span>
    </div>
    <div class="meta">${esc(d.part)}${d.avtalsnr ? ' &nbsp;·&nbsp; ' + esc(d.avtalsnr) : ''}</div>
    <p class="notering">${esc(d.notering)}</p>
    <div class="lankar">${drive(d.drive_url)}${gmail(d.gmail_thread)}</div>
  </div>`;
}

function kortLucka(l) {
  return `
  <div class="kort niva-gul">
    <div class="kort-topp">
      <h3>${esc(l.produktion)}</h3>
      <span class="badge b-gul">${esc(l.datum)}</span>
    </div>
    <p class="notering">${esc(l.beskrivning)}</p>
    <div class="lankar">${gmail(l.gmail_thread)}</div>
  </div>`;
}

/* ---------------------------------------------------------- åtgärder */

function byggAtgarder(leasing, forsakringar, releaser) {
  const ut = [];

  for (const d of leasing) {
    const kvar = dagarKvar(d.slutdatum);
    if (d.status !== 'utgången' && kvar !== null && kvar <= DATA.varning.gul) {
      ut.push({ bolag: d.bolag, kund: d.kund, akut: kvar <= DATA.varning.rod, rubrik: d.namn,
        text: `Leasingen går ut ${d.slutdatum} (${dagText(kvar)}). ${d.villkor.etikett}.` });
    }
    if (d.villkor.niva === 'overifierat' && d.status === 'aktiv') {
      ut.push({ bolag: d.bolag, kund: d.kund, akut: false, rubrik: d.namn,
        text: 'Avslutsvillkoren är inte verifierade mot avtalets särskilda villkor. Läs framsidan innan du utgår från något slutdatum.' });
    }
    // En konflikt är alltid mer konkret än den generiska villkorsflaggan.
    if (d.konflikt) {
      ut.push({ bolag: d.bolag, kund: d.kund, akut: true, rubrik: d.namn, text: d.konflikt });
    } else if (d.villkor.niva === 'atgard' && d.status === 'aktiv') {
      ut.push({ bolag: d.bolag, kund: d.kund, akut: false, rubrik: d.namn, text: d.villkor.etikett + '. Kontrollera villkoret i god tid före slutdatum.' });
    }
  }

  for (const d of forsakringar) {
    const kvar = dagarKvar(d.slutdatum);
    if (kvar !== null && kvar <= DATA.varning.gul) {
      ut.push({ bolag: d.bolag, kund: d.kund, akut: kvar <= DATA.varning.rod, rubrik: d.namn,
        text: `Försäkringen går ut ${d.slutdatum} (${dagText(kvar)}). Bevaka förnyelsen hos ${d.part}.` });
    }
  }

  for (const r of releaser) {
    if (r.status === 'saknas') {
      ut.push({ bolag: r.bolag, kund: r.kund, akut: true, rubrik: `${r.slutkund} — modellrelease saknas`, text: r.notering });
      continue;
    }
    const kvar = dagarKvar(r.nyttjande.slut);
    if (kvar !== null && kvar <= DATA.varning.gul) {
      ut.push({ bolag: r.bolag, kund: r.kund, akut: kvar <= DATA.varning.rod, rubrik: `${r.modell.namn} (${r.slutkund})`,
        text: `Nyttjanderätten går ut ${r.nyttjande.slut} (${dagText(kvar)}). Materialet måste tas ur ${r.medier.join(', ').toLowerCase()} i ${r.marknad.join(', ')}, eller så måste avtalet förlängas.` });
    }
  }

  ut.sort((a, b) => Number(b.akut) - Number(a.akut));
  return ut;
}

/* ---------------------------------------------------------- kapitel */

// Varje kapitel är en lista av { bolag, kund, html }. Samma lista används av
// kapitelsidan, av filtren och av räknarna på översikten.
const KAPITEL = {
  action: {
    tom: 'Inget kräver åtgärd just nu.',
    poster: () => byggAtgarder(DATA.leasing, DATA.forsakringar, DATA.releaser).map(a => ({
      bolag: a.bolag, kund: a.kund,
      html: `<div class="atgard ${a.akut ? '' : 'mild'}"><h3>${esc(a.rubrik)}</h3><p>${esc(a.text)}</p></div>`,
    })),
  },
  leasing:   { tom: 'Inga leasingavtal.', poster: () => DATA.leasing.map(d => ({ bolag: d.bolag, kund: d.kund, html: kortLeasing(d) })) },
  insurance: { tom: 'Inga försäkringar.', poster: () => DATA.forsakringar.map(d => ({ bolag: d.bolag, kund: d.kund, html: kortForsakring(d) })) },
  releases:  { tom: 'Inga modellreleaser.', poster: () => DATA.releaser.map(r => ({ bolag: r.bolag, kund: r.kund, html: kortRelease(r) })) },
  missing:   { tom: 'Inga kända luckor.', poster: () => DATA.luckor.map(l => ({ bolag: 'båda', kund: l.kund, html: kortLucka(l) })) },
  other:     { tom: 'Inga övriga avtal.', poster: () => DATA.ovriga.map(d => ({ bolag: d.bolag, kund: d.kund, html: kortOvrig(d) })) },
};

/* ---------------------------------------------------------- tillstånd */

const GEMENSAMMA = new Set(['båda', 'privat', '']);
const BOLAG_VAL = [['alla', 'Alla'], ['concept', 'Concept Agency'], ['ad', 'Ad Agency']];

// Bolagsvalet följer med mellan sidorna via ?bolag=
const params = new URLSearchParams(location.search);
const tillstand = {
  bolag: BOLAG_VAL.some(([k]) => k === params.get('bolag')) ? params.get('bolag') : 'alla',
  kund: null,
  sok: '',
};

// Poster utan eget bolag hör hemma under båda bolagen.
const passarBolag = b => tillstand.bolag === 'alla' || b === tillstand.bolag || GEMENSAMMA.has(b);

// Gemener utan accenter: "söderberg" hittar "Söderberg", "baltic" hittar "Bältic".
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const text = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };

const sida = document.body.dataset.sida;
const alla = {};            // kapitel-id -> poster, med sökbar text
for (const id of Object.keys(KAPITEL)) {
  alla[id] = KAPITEL[id].poster().map(p => ({ ...p, hay: norm(text(p.html) + ' ' + p.kund) }));
}

const lankMedBolag = fil => fil + (tillstand.bolag === 'alla' ? '' : '?bolag=' + tillstand.bolag);

/* ---------------------------------------------------------- navigering */

function ritaNav() {
  const flikar = [{ fil: 'index.html', id: 'overview', rubrik: 'Översikt', antal: null }]
    .concat(DATA.sidor.map(s => ({ ...s,
      antal: alla[s.id].filter(p => passarBolag(p.bolag)).length })));
  document.getElementById('nav').innerHTML = flikar.map(f =>
    `<a class="tab-btn${f.id === sida ? ' active' : ''}" href="${lankMedBolag(f.fil)}"${f.id === sida ? ' aria-current="page"' : ''}>`
    + `${esc(f.rubrik)}${f.antal === null ? '' : ` <span class="tab-badge">${f.antal}</span>`}</a>`).join('');
  for (const a of document.querySelectorAll('a[data-lank]')) a.href = lankMedBolag('index.html');
}

/* ---------------------------------------------------------- bolagsväljare */

function bolagRad() {
  return `<div class="filterrad" role="group" aria-label="Bolag"><span class="f-etikett">Bolag</span>`
    + BOLAG_VAL.map(([k, namn]) =>
      `<button type="button" class="chip" data-bolag="${k}" aria-pressed="${tillstand.bolag === k}">${esc(namn)}</button>`).join('')
    + `</div>`;
}

function sattBolag(k) {
  tillstand.bolag = k;
  tillstand.kund = null;
  const url = new URL(location.href);
  if (k === 'alla') url.searchParams.delete('bolag'); else url.searchParams.set('bolag', k);
  history.replaceState(null, '', url);
  uppdatera();
}

/* ---------------------------------------------------------- översikt */

function ritaOversikt() {
  const per = id => alla[id].filter(p => passarBolag(p.bolag));
  const leasing = DATA.leasing.filter(d => passarBolag(d.bolag));
  const aktiv = leasing.filter(d => d.status === 'aktiv');
  const manad = aktiv.reduce((s, d) => s + (d.manadsavgift_sek || 0), 0);
  const releaser = DATA.releaser.filter(r => passarBolag(r.bolag));
  const signerade = releaser.filter(r => r.signerat).length;
  const utgar = releaser.filter(r => { const k = dagarKvar(r.nyttjande.slut); return k !== null && k <= 365; }).length;
  const akuta = byggAtgarder(DATA.leasing, DATA.forsakringar, DATA.releaser)
    .filter(a => a.akut && passarBolag(a.bolag)).length;
  const antalAtg = per('action').length;

  const kort = {
    action: [antalAtg, akuta ? `${akuta} akuta` : 'Inget akut', akuta ? 'akut' : (antalAtg ? 'varning' : '')],
    leasing: [per('leasing').length, `${aktiv.length} aktiva · ${manad.toLocaleString('sv-SE')} SEK/mån exkl moms`, ''],
    insurance: [per('insurance').length, 'Försäkringar och förnyelser', ''],
    releases: [per('releases').length, `${signerade} signerade · ${utgar} går ut inom 1 år`, ''],
    missing: [per('missing').length, 'Produktioner utan hittad release', per('missing').length ? 'varning' : ''],
    other: [per('other').length, 'Bolagshandlingar och övriga avtal', ''],
  };

  document.getElementById('verktyg').className = 'verktyg';
  document.getElementById('verktyg').innerHTML = bolagRad();
  document.getElementById('innehall').innerHTML = '<div class="kapitel-grid">'
    + DATA.sidor.map(s => {
      const [tal, sub, klass] = kort[s.id];
      return `<a class="kapitel ${klass}" href="${lankMedBolag(s.fil)}">`
        + `<div class="k-namn">${esc(s.rubrik)}</div><div class="k-tal">${esc(tal)}</div>`
        + `<div class="k-sub">${esc(sub)}</div></a>`;
    }).join('') + '</div>';
}

/* ---------------------------------------------------------- kapitelsida */

function ritaKapitelVerktyg() {
  const v = document.getElementById('verktyg');
  v.className = 'verktyg';
  v.innerHTML =
    `<div class="sok"><input type="search" id="sok" autocomplete="off" aria-label="Sök på sidan"
       placeholder="Sök på sidan: namn, avtalsnummer, text …" value="${esc(tillstand.sok)}"></div>`
    + `<div id="bolagrad">${bolagRad()}</div>`
    + `<div id="kundrad"></div>`
    + `<div class="resultat" id="resultat" aria-live="polite"></div>`;
  document.getElementById('sok').addEventListener('input', e => {
    tillstand.sok = e.target.value; filtrera();
  });
}

function ritaKundrad() {
  const poster = alla[sida].filter(p => passarBolag(p.bolag));
  const antal = new Map();
  for (const p of poster) antal.set(p.kund, (antal.get(p.kund) || 0) + 1);
  const namn = [...antal.keys()].sort((a, b) => a.localeCompare(b, 'sv'));
  const rad = document.getElementById('kundrad');
  // Ett enda namn ger inget att filtrera på.
  if (namn.length < 2) { rad.innerHTML = ''; tillstand.kund = null; return; }
  if (tillstand.kund && !antal.has(tillstand.kund)) tillstand.kund = null;
  rad.innerHTML = `<div class="filterrad" role="group" aria-label="Kund">`
    + `<span class="f-etikett">Kund</span>`
    + `<button type="button" class="chip" data-kund="" aria-pressed="${tillstand.kund === null}">Alla<span class="n">${poster.length}</span></button>`
    + namn.map(n => `<button type="button" class="chip" data-kund="${esc(n)}" aria-pressed="${tillstand.kund === n}">${esc(n)}<span class="n">${antal.get(n)}</span></button>`).join('')
    + `</div>`;
}

function ritaLista() {
  const k = KAPITEL[sida];
  const poster = alla[sida];
  document.getElementById('innehall').innerHTML =
    `<div class="lista" id="lista">`
    + poster.map((p, i) => `<div class="post" data-i="${i}">${p.html}</div>`).join('')
    + `</div><p class="tom" id="tomt" hidden></p>`;
  document.getElementById('tomt').textContent = k.tom;
}

function filtrera() {
  const sok = norm(tillstand.sok).trim().split(/\s+/).filter(Boolean);
  let synliga = 0, urval = 0;
  alla[sida].forEach((p, i) => {
    const iBolag = passarBolag(p.bolag);
    const iKund = tillstand.kund === null || p.kund === tillstand.kund;
    const iSok = sok.every(t => p.hay.includes(t));
    const syns = iBolag && iKund && iSok;
    document.querySelector(`.post[data-i="${i}"]`).hidden = !syns;
    if (iBolag) urval++;
    if (syns) synliga++;
  });
  const filtrerat = tillstand.kund !== null || sok.length > 0;
  const tomt = document.getElementById('tomt');
  tomt.hidden = synliga > 0;
  tomt.textContent = urval === 0 ? KAPITEL[sida].tom : 'Inga träffar. Pröva ett annat sökord eller välj Alla.';
  document.getElementById('resultat').innerHTML =
    `Visar ${synliga} av ${urval}`
    + (filtrerat ? ' <button type="button" id="rensa">Rensa filter</button>' : '');
  const r = document.getElementById('rensa');
  if (r) r.addEventListener('click', () => {
    tillstand.kund = null; tillstand.sok = '';
    document.getElementById('sok').value = '';
    ritaKundrad(); filtrera();
  });
}

function uppdatera() {
  ritaNav();
  if (sida === 'overview') { ritaOversikt(); return; }
  document.getElementById('bolagrad').innerHTML = bolagRad();
  ritaKundrad();
  filtrera();
}

/* ---------------------------------------------------------- start */

document.getElementById('verktyg').addEventListener('click', e => {
  const b = e.target.closest('button.chip');
  if (!b) return;
  if (b.dataset.bolag !== undefined) { sattBolag(b.dataset.bolag); return; }
  if (b.dataset.kund !== undefined) {
    tillstand.kund = b.dataset.kund === '' ? null : b.dataset.kund;
    ritaKundrad(); filtrera();
  }
});

if (sida === 'overview') {
  ritaNav(); ritaOversikt();
} else {
  ritaKapitelVerktyg(); ritaLista(); uppdatera();
}
