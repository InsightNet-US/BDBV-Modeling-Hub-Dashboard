/* Preview gate, shared by index.html and evaluation.html: a phrase whose SHA-256 the assembler wrote into the
   page (<meta name="bdbv-preview">), remembered per browser. It only keeps people from stumbling onto
   unfinished features; nothing on a static site is secret. Needs the gate markup (#gate, #gateInput, #gateBtn,
   #gateErr); messages come from i18n.js's t() when the page loads it. */
const GATE_KEY = 'bdbv-preview-unlocked';
try { localStorage.removeItem('bdbv-mock-unlocked'); } catch (e) { /* fine */ }   // key of the former synthetic copy
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function gate(hash) {
  let have = null; try { have = localStorage.getItem(GATE_KEY); } catch (e) { /* storage blocked: ask every time */ }
  if (have === hash) return Promise.resolve();
  const g = document.getElementById('gate'), inp = document.getElementById('gateInput'), err = document.getElementById('gateErr');
  g.classList.remove('hidden'); inp.focus();
  return new Promise(resolve => {
    const go = async () => {
      if (!(crypto && crypto.subtle)) { err.textContent = gateMsg('gate.https', 'Open this page over https (or localhost) to unlock it.'); return; }
      if (await sha256(inp.value.trim()) === hash) {
        try { localStorage.setItem(GATE_KEY, hash); } catch (e) { /* fine */ }
        g.classList.add('hidden'); resolve();
      } else { err.textContent = gateMsg('gate.wrong', 'That is not the test phrase.'); inp.select(); }
    };
    document.getElementById('gateBtn').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
function gateMsg(key, fallback) { return typeof t === 'function' ? t(key) : fallback; }
/** the gate hash written into this copy by the assembler, or null on the live site */
function previewHash() {
  const pm = document.querySelector('meta[name="bdbv-preview"]'), c = pm ? pm.content.trim() : '';
  return /^[0-9a-f]{64}$/.test(c) ? c : null;
}
