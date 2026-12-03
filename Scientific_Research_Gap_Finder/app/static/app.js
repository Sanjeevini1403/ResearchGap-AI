const $ = (id) => document.getElementById(id);
async function api(url, options = {}) {
  const r = await fetch(url, options);
  const d = await r.json().catch(() => ({ detail: 'Unexpected response' }));
  if (!r.ok) throw Error(d.detail || 'Request failed');
  return d;
}
function msg(id, text, error = false) {
  $(id).textContent = text;
  $(id).className = 'msg' + (error ? ' error' : '');
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
async function refresh() {
  const ps = await api('/api/papers');
  $('paperList').innerHTML = ps.length
    ? ps.map((p) => `<div class="paper"><span>📄</span><div><b>${esc(p.title)}</b><small>${esc(p.filename)} · ${p.pages} pages · ${p.chunks} chunks</small></div><button data-id="${p.paper_id}">Remove</button></div>`).join('')
    : '<p style="color:#64748b;font-size:12px">No papers indexed yet. Upload PDFs or click "Load 4 Demo Papers".</p>';
  document.querySelectorAll('[data-id]').forEach((b) => {
    b.onclick = async () => {
      if (confirm('Remove this paper?')) {
        await api('/api/papers/' + b.dataset.id, { method: 'DELETE' });
        refresh();
      }
    };
  });
}
$('demoBtn').onclick = async () => {
  $('demoBtn').disabled = true;
  msg('uploadMessage', 'Loading curated demo research papers…');
  try {
    const res = await api('/api/corpus/demo-seed', { method: 'POST' });
    msg('uploadMessage', `Loaded ${res.seeded_count} demo papers.`);
    if (!$('topic').value.trim()) $('topic').value = 'Explainable federated vision transformers under domain shift';
    refresh();
  } catch (e) {
    msg('uploadMessage', e.message, true);
  } finally {
    $('demoBtn').disabled = false;
  }
};
$('pdfInput').onchange = async (e) => {
  for (const f of [...e.target.files]) {
    msg('uploadMessage', 'Indexing ' + f.name + '…');
    const fd = new FormData();
    fd.append('file', f);
    try {
      const d = await api('/api/papers/upload', { method: 'POST', body: fd });
      msg('uploadMessage', 'Indexed ' + d.title + ' — ' + d.chunks + ' chunks');
    } catch (x) {
      msg('uploadMessage', x.message, true);
    }
  }
  e.target.value = '';
  refresh();
};
$('analyzeBtn').onclick = async () => {
  const topic = $('topic').value.trim();
  if (topic.length < 5) return msg('analysisMessage', 'Enter a topic with at least 5 characters.', true);
  $('analyzeBtn').disabled = true;
  msg('analysisMessage', 'Retrieving evidence and analyzing literature…');
  try {
    const r = await api('/api/research/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, top_k: +$('topK').value }),
    });
    render(r);
    msg('analysisMessage', 'Analysis complete.');
  } catch (e) {
    msg('analysisMessage', e.message, true);
  } finally {
    $('analyzeBtn').disabled = false;
  }
};
function render(r) {
  const out = $('results');
  out.classList.remove('hidden');
  const themes = (r.themes || []).map((x) => `<span class="chip">${esc(x)}</span>`).join('') || 'No themes';
  const gaps = (r.candidate_gaps || []).map((g, i) => `
    <div class="gap">
      <span class="tag">${esc(g.confidence || 'Medium')} · N:${g.novelty_score || '-'} F:${g.feasibility_score || '-'} I:${g.impact_score || '-'}</span>
      <h4>${i + 1}. ${esc(g.title || 'Candidate gap')}</h4>
      <p>${esc(g.description || '')}</p>
      <p><b>Why it matters:</b> ${esc(g.why_it_matters || '')}</p>
      <p><b>Research question:</b> ${esc(g.possible_research_question || '')}</p>
      <p><b>Suggested method:</b> ${esc(g.suggested_method || '')}</p>
      <p><b>Evidence IDs:</b> ${esc(JSON.stringify(g.evidence_ids || []))}</p>
      <p><b>Counter-evidence:</b> ${esc(g.counter_evidence || '')}</p>
    </div>`).join('');
  const ev = (r.evidence || []).map((e) => `<div class="evidence"><b>[${e.evidence_id}] ${esc(e.paper_title)} · Page ${e.page} · Score ${e.score}</b><p>${esc(e.text)}</p></div>`).join('');
  out.innerHTML = `
    <div class="exports">
      <a class="download" href="/api/research/report/${r.report_id}/pdf">↓ Export PDF</a>
      <a class="download" href="/api/research/report/${r.report_id}/docx">↓ Export DOCX</a>
      <a class="download" href="/api/research/report/${r.report_id}/markdown">↓ Export Markdown</a>
      <a class="download" href="/api/research/report/${r.report_id}/latex">↓ Export LaTeX</a>
    </div>
    <h2>Research intelligence report</h2>
    <div class="warning">${esc(r.validation_warning)}</div>
    <div class="card"><h3>Literature synthesis</h3><p>${esc(r.synthesis || '')}</p></div>
    <div class="card"><h3>Recurring themes</h3><div class="chips">${themes}</div></div>
    <div class="card"><h3>Methodologies</h3><ul>${(r.methodologies || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Limitations</h3><ul>${(r.limitations || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Candidate research gaps</h3>${gaps}</div>
    <div class="card"><h3>Retrieved evidence (${r.evidence.length})</h3>${ev}</div>`;
  out.scrollIntoView({ behavior: 'smooth' });
}
(async () => {
  try {
    const h = await api('/api/health');
    $('status').textContent = h.llm_enabled ? '● AI reasoning enabled' : '● Hybrid retrieval mode';
    await refresh();
  } catch {
    $('status').textContent = '● Server offline';
  }
})();
