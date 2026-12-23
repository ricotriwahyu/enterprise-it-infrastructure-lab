const $ = (selector) => document.querySelector(selector);
const icons = {
  wifi: 'M2 8Q12 0 22 8M5 12Q12 6 19 12M8 16Q12 12 16 16M12 19v1',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q4 12 12 22Q20 12 12 2',
  pc: 'M3 4h18v13H3zM12 17v4M8 21h8',
  folder: 'M2 6V4h8l2 3h10v13H2zM2 10h20',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  server: 'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1M16 6.5h2M16 17.5h2',
  backup: 'M3 4v6h6M4 9a9 9 0 1 1 0 7M12 7v5l4 2',
  network: 'M9 2h6v6H9zM12 8v4M5 16v-4h14v4M2 16h6v6H2zM16 16h6v6h-6z',
  router: 'M2 11h20v9H2zM5 11V3M19 11V3M6 16h1M10 16h1M15 16h3',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  check: 'M4 12l5 5L20 6',
  next: 'M9 6l6 6-6 6',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6',
};
function icon(key) {
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
}
const nodes = {
  a: ['ISP A', '192.0.2.1', 'globe', 'Gateway utama · distance 1'],
  b: ['ISP B', '198.51.100.1', 'globe', 'Gateway cadangan · distance 2'],
  edge: [
    'EDGE01',
    'MikroTik CHR',
    'router',
    'RouterOS · gateway tiap VLAN di .1 · NAT dan failover',
  ],
  lan: ['SW01', 'Core switch', 'network', 'Trunk 802.1Q · VLAN 10, 20, 30, 40, 50, 60, 70'],
  dc: ['DC01', 'AD / DNS', 'server', '10.42.70.10 · Windows Server · AD DS, DNS dan SMB'],
  web: ['WEB01', 'Nginx', 'server', '10.42.70.20 · Ubuntu · portal HTTP port 8080'],
  mon: ['MON01', 'LinkPulse', 'pulse', '10.42.70.30 · kolektor TCP untuk WEB01 dan DC01'],
};
let selected, active, stage, log, done, feedback, proof;
function record(message) {
  log.unshift({ time: new Date().toLocaleTimeString('id-ID', { hour12: false }), message });
}
function reset() {
  selected = 'edge';
  active = null;
  stage = 0;
  log = [];
  done = new Set();
  feedback = '';
  proof = null;
  $('#file').value = '';
  $('#result').textContent = 'Belum ada hasil yang diimpor.';
  record('Simulasi dimulai. Rute utama melalui ISP A.');
  render();
}
function renderMap() {
  const issue = cases[active];
  const wan = issue?.node === 'a';
  const affected = issue && [0, 1, 2, 5].includes(active);
  const metrics = [
    ['globe', 'Jalur WAN', wan ? 'ISP B' : 'ISP A', wan ? 'Failover' : 'Utama'],
    ['network', 'Segmen VLAN', '7', '5 divisi'],
    ['user', 'Akun domain', '50', 'Lab AD'],
    [
      'check',
      'Latihan selesai',
      `${done.size} / ${cases.length}`,
      `${Math.round((done.size / cases.length) * 100)}%`,
    ],
  ];
  $('#metrics').innerHTML = metrics
    .map(
      ([key, label, value, hint]) =>
        `<article><div class="symbol">${icon(key)}</div><div>${label}<strong>${value}</strong></div><small>${hint}</small></article>`,
    )
    .join('');
  function node(id) {
    const [name, detail, key] = nodes[id];
    const status =
      affected && issue.node === id ? 'Gangguan' : id === 'b' && !wan ? 'Siaga' : 'Aktif';
    return `<button class="node ${status}" data-id="${id}" aria-pressed="${selected === id}" aria-label="${name} · ${status}">${icon(key)}<span>${name}<small>${detail}</small></span><i></i></button>`;
  }
  $('#diagram').innerHTML = `<div class="pair">${node('a')}${node('b')}</div>
    <div class="uplinks ${wan ? 'fail' : ''}"></div>${node('edge')}<div class="trunk"><span>802.1Q</span></div>${node('lan')}
    <div class="branches"></div><div class="trio">${node('dc')}${node('web')}${node('mon')}</div>`;
  $('#nodeInfo').innerHTML = `<b>${nodes[selected][0]}</b> ${nodes[selected][3]}`;
}
function render() {
  renderMap();
  $('#count').textContent = `${log.length} entri`;
  $('#events').scrollTop = 0;
  $('#events').innerHTML = log
    .map((item) => `<li><time>${item.time}</time>${item.message}</li>`)
    .join('');
  const panel = $('#scenarios');
  if (active === null) {
    panel.innerHTML =
      `<div class="row"><h2>Simulasi insiden</h2><span class="badge">${done.size}/${cases.length}</span></div>
      <p>${done.size === cases.length ? 'Semua latihan selesai. Unduh laporan untuk melihat riwayat.' : 'Pilih kasus untuk memulai diagnosis.'}</p>` +
      cases
        .map(
          (c, i) =>
            `<button class="case ${done.has(i) ? 'done' : ''}" data-start="${i}"><span class="symbol">${icon(done.has(i) ? 'check' : c.icon)}</span><span>${c.title}<small>${done.has(i) ? 'Selesai · ' : ''}${c.area}</small></span>${icon('next')}</button>`,
        )
        .join('');
    return;
  }
  const c = cases[active];
  panel.innerHTML = `<div class="row"><span class="badge">${c.area}</span><button class="link" data-action="back">Batalkan</button></div>
    <h2 tabindex="-1">${c.title}</h2><p>${c.symptom}</p>
    ${stage > 0 ? `<div class="finding"><b>Hasil diagnosis</b>${c.check}</div>` : ''}
    ${stage === 0 ? '<button class="primary full" data-action="check">Jalankan diagnosis</button>' : ''}
    ${stage === 1 ? `<h3>Pilih tindakan</h3>${c.options.map((text, i) => `<button class="option" data-choice="${i}">${text}</button>`).join('')}` : ''}
    <p role="status" class="${stage === 1 ? 'error' : ''}">${feedback}</p>
    ${stage === 2 ? '<button class="primary full" data-action="verify">Verifikasi dan tutup</button>' : ''}`;
}
$('#diagram').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  selected = button.dataset.id;
  renderMap();
  $(`[data-id="${selected}"]`).focus({ preventScroll: true });
};
$('#scenarios').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { start, action, choice } = button.dataset;
  const c = cases[active];
  if (start !== undefined) {
    active = Number(start);
    stage = 0;
    feedback = '';
    selected = cases[active].node;
    record(`Kasus dibuka: ${cases[active].title}.`);
  } else if (action === 'back') {
    record(`Latihan dibatalkan: ${c.title}. Kondisi awal dipulihkan.`);
    active = null;
  } else if (action === 'check') {
    stage = 1;
    record(c.check);
  } else if (choice !== undefined) {
    const valid = Number(choice) === c.correct;
    record(`${valid ? 'Dipilih' : 'Ditolak'}: ${c.options[choice]}.`);
    if (valid) stage = 2;
    feedback = valid
      ? 'Tindakan sesuai. Jalankan uji ulang untuk memastikan hasil.'
      : 'Belum tepat. Cocokkan tindakan dengan hasil diagnosis.';
  } else if (action === 'verify') {
    record(`Selesai: ${c.verify}`);
    done.add(active);
    active = null;
  }
  render();
  if (active === null) {
    const panel = $('#scenarios');
    const notice = document.createElement('div');
    notice.className = 'finding';
    notice.tabIndex = -1;
    notice.textContent = log[0].message;
    panel.prepend(notice);
    notice.focus();
  } else {
    const heading = $('#scenarios h2');
    heading.focus({ preventScroll: true });
    if (heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ block: 'start' });
  }
};

function renderPolicy() {
  $('#policy').innerHTML =
    `<article class="sheet"><h2>Kebijakan jaringan</h2><p>Target konfigurasi untuk koneksi baru. Akses ke folder tetap memerlukan izin Windows.</p>
    <div class="scroll"><table><thead><tr>${['VLAN', 'Segmen', 'Subnet', 'Akun', 'DC01 · AD/SMB', 'WEB01 · HTTP', 'WEB01 · SSH', 'WAN'].map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>` +
    segments
      .map(
        ([id, name, users]) =>
          `<tr><td>${id}</td><td>${name}</td><td>10.42.${id}.0/24</td><td>${users}</td>` +
          [id !== 50, id !== 50, id === 30, true]
            .map(
              (allow, i) =>
                `<td>${id === 70 && i < 3 ? 'Lokal L2' : allow ? '<b>Izinkan</b>' : 'Tolak'}</td>`,
            )
            .join('') +
          '</tr>',
      )
      .join('') +
    `</tbody></table></div><p>Antarsegmen klien: tolak. Gateway: .1. DHCP: .100–.199 kecuali server. Guest: 5 Mbps gabungan per arah. Trafik satu subnet mengikuti kebijakan host.</p></article>`;
}
function switchTab(tab) {
  for (const b of document.querySelectorAll('[data-tab]')) {
    const current = tab === b.dataset.tab;
    b.setAttribute('aria-pressed', current);
    $('#' + b.dataset.tab).hidden = !current;
  }
  $('h1').textContent = {
    overview: 'Operasi jaringan',
    policy: 'Matriks akses',
    proof: 'Bukti uji',
  }[tab];
}
$('nav').onclick = (e) => {
  if (e.target.dataset.tab) switchTab(e.target.dataset.tab);
};
$('#file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  proof = null;
  $('#result').textContent = 'Memeriksa berkas…';
  try {
    if (file.size > 8192) throw new Error();
    const data = parseProof(await file.text());
    if (e.target.files[0] !== file) return;
    proof = data;
    $('#result').innerHTML =
      `<h3>4/4 lulus · ${proof.utc}</h3>` +
      proof.checks.map((c) => `<p>${c.label}: <b>${c.value}</b></p>`).join('');
  } catch {
    if (e.target.files[0] !== file) return;
    proof = null;
    $('#result').textContent =
      'Berkas ditolak. Pilih evidence.json dari latihan yang berhasil (maks. 8 KB).';
  }
};
$('#export').insertAdjacentHTML('afterbegin', icon('download'));
$('#export').onclick = () => {
  const data = [
    '# NusaIT — Laporan sesi',
    new Date().toISOString(),
    '',
    `## Simulasi browser (${done.size}/${cases.length} selesai)`,
    ...cases.map((c, i) => `- [${done.has(i) ? 'x' : ' '}] ${c.title}`),
    '',
    '### Log simulasi',
    ...log
      .slice()
      .reverse()
      .map((l) => `- ${l.time} · ${l.message}`),
    '',
    '## Uji lokal (impor, tidak diautentikasi)',
    ...(proof
      ? [proof.utc, ...proof.checks.map((c) => `- ${c.label}: ${c.value}`)]
      : ['Belum diimpor.']),
    '',
    '## Lab VM',
    'Tidak diukur oleh dashboard.',
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data.join('\n')], { type: 'text/markdown' }));
  a.download = 'nusait-report.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#reset').onclick = () => {
  $('dialog').returnValue = 'no';
  $('dialog').showModal();
};
$('dialog').onclose = () => {
  if ($('dialog').returnValue === 'yes') {
    reset();
    switchTab('overview');
  }
};
renderPolicy();
reset();
switchTab('overview');
