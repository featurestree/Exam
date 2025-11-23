const $ = selector => document.querySelector(selector);
let currentExam = null;
let domainsData = [];

// message helpers
const messagesDiv = document.getElementById('messages');
function showMessage(msg, type='info'){
  if (!messagesDiv) return alert(msg);
  messagesDiv.innerHTML = `<div class="message ${type}">${msg}</div>`;
  setTimeout(()=>{ if (messagesDiv) messagesDiv.innerHTML = ''; }, 4000);
}
function showInlineFieldError(container, msg){ if (!container) return; let el = container.querySelector('.inline-error'); if (!el){ el = document.createElement('div'); el.className='inline-error'; container.appendChild(el); } el.textContent = msg; }
function clearInlineFieldError(container){ if (!container) return; const el = container.querySelector('.inline-error'); if (el) el.remove(); }

// Ensure modal elements are referenced early so listeners can be attached reliably
const deleteModalOverlay = document.getElementById('delete-modal-overlay');
const deleteModalConfirm = document.getElementById('delete-modal-confirm');
const deleteModalCancel = document.getElementById('delete-modal-cancel');

// Modal state and helpers
let pendingDeleteId = null;
let pendingDeleteContext = null;
let pendingDeletePayload = null;
let pendingDeleteCallback = null;
function showDeleteModal(idOrNull, message, context=null, payload=null, callback=null){
  pendingDeleteId = idOrNull || null;
  pendingDeleteContext = context || null;
  pendingDeletePayload = payload || null;
  pendingDeleteCallback = callback || null;
  if (message) document.getElementById('delete-modal-message').textContent = message;
  if (deleteModalOverlay) deleteModalOverlay.classList.remove('hidden');
}
function hideDeleteModal(){ pendingDeleteId = null; pendingDeleteContext = null; pendingDeletePayload = null; pendingDeleteCallback = null; if (deleteModalOverlay) deleteModalOverlay.classList.add('hidden'); }

// Escape HTML helper (prevent XSS when injecting names into the DOM)
function escapeHtml(unsafe){ if (unsafe === null || unsafe === undefined) return ''; return String(unsafe).replace(/[&<>"']/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); }

// Structure editor state
let editorExam = null;
let editorData = null; // a copy of exam structure for editing

// Replace create exam handler to use inline messages and load list
const createExamBtn = document.getElementById('create-exam');
if (createExamBtn){
  createExamBtn.addEventListener('click', async () => {
    const nameInput = document.getElementById('exam-name');
    const name = nameInput.value.trim();
    if (!name){ showMessage('Provide exam name','error'); return; }
    const resp = await fetch('api/create_exam.php', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name})});
    const data = await resp.json();
    if (data.error){ showMessage(data.error,'error'); return; }
    currentExam = data;
    document.getElementById('exam-title').textContent = data.name;
    document.getElementById('step-1').classList.add('hidden');
    document.getElementById('step-2').classList.remove('hidden');
    document.getElementById('view-all').classList.remove('hidden');
    showMessage('Exam created','success');
    await loadFullStructure();
  });
}

// Load and render full structure / exams list
async function loadFullStructure(){
  const allDiv = document.getElementById('all-structure');
  allDiv.innerHTML = 'Loading...';
  try{
    const resp = await fetch('api/get_full_structure.php');
    const data = await resp.json();
    if (!data || data.length===0){ allDiv.innerHTML = 'No exams yet.'; document.getElementById('view-all').classList.remove('hidden'); return; }
    allDiv.innerHTML = '';
    data.forEach(ex=>{
      const exDiv = document.createElement('div'); exDiv.className='card exam-item';
      exDiv.innerHTML = `<div class="exam-header"><h4><a href="#" class="exam-link" data-id="${ex.id}">${escapeHtml(ex.name)}</a> (id:${ex.id})</h4>
                         <div class="exam-actions"><button class="open-editor small" data-id="${ex.id}">Manage Structure</button> <button class="delete-exam small danger" data-id="${ex.id}">Delete</button></div></div>`;
      // summary of domains
      if (ex.domains && ex.domains.length>0){
        ex.domains.forEach(d=>{
          const ddiv = document.createElement('div'); ddiv.className='card'; ddiv.innerHTML = `<strong>Domain: ${escapeHtml(d.name)} (${d.percentage}%)</strong>`;
          if (d.subdomains && d.subdomains.length>0){
            d.subdomains.forEach(sd=>{ const sdiv = document.createElement('div'); sdiv.textContent = `Subdomain: ${sd.name} (${sd.percentage}%)`; ddiv.appendChild(sdiv); });
          }
          if (d.questions && d.questions.length>0){ const ql = document.createElement('ul'); d.questions.forEach(q=>{ const li=document.createElement('li'); li.textContent = q.text; ql.appendChild(li);}); ddiv.appendChild(ql); }
          exDiv.appendChild(ddiv);
        });
      }
      allDiv.appendChild(exDiv);
    });
    document.getElementById('view-all').classList.remove('hidden');
    // attach handlers
    document.querySelectorAll('.open-editor').forEach(btn=>btn.addEventListener('click', (e)=>{ openStructureEditor(e.target.dataset.id); }));
    document.querySelectorAll('.exam-link').forEach(a=>a.addEventListener('click', (e)=>{ e.preventDefault(); openStructureEditor(e.target.dataset.id); }));
    document.querySelectorAll('.delete-exam').forEach(btn=>btn.addEventListener('click', (e)=>{ showDeleteModal(btn.dataset.id, 'Are you sure you want to delete this exam and all its data?', 'exam'); }));
  }catch(err){ allDiv.innerHTML = 'Error loading exams'; console.error(err); }
}

// Updated createAddQuestionForm to accept optional passageId
function createAddQuestionForm(domainId, onSaved, passageId=null){
  const wrapper = document.createElement('div'); wrapper.className='add-question-inline';
  wrapper.innerHTML = `
    <div>
      <textarea class="new-q-text" rows="3" placeholder="Type question..."></textarea>
    </div>
    <div style="margin-top:6px">
      <label>Type: <select class="new-q-type"><option value="text">Text / Essay</option><option value="single">Single-Choice MCQ</option><option value="multiple">Multi-Choice MCQ</option></select></label>
    </div>
    <div class="mcq-options hidden" style="margin-top:8px">
      <div class="options-list"></div>
      <div style="margin-top:6px"><button class="add-option small">+ Add Option</button></div>
    </div>
    <div style="margin-top:8px"><button class="save-new-q small">Save</button> <button class="cancel-new-q small">Cancel</button></div>
  `;

  const typeSel = wrapper.querySelector('.new-q-type');
  const optionsContainer = wrapper.querySelector('.mcq-options');
  const optionsList = wrapper.querySelector('.options-list');
  const addOptBtn = wrapper.querySelector('.add-option');
  const saveBtn = wrapper.querySelector('.save-new-q');
  const cancelBtn = wrapper.querySelector('.cancel-new-q');

  function renderOptionRow(optText = '', isCorrect = false, inputType = 'checkbox'){
    const row = document.createElement('div'); row.className = 'option-row';
    const unique = 'opt-'+Math.random().toString(36).substr(2,6);
    const checkHtml = inputType === 'radio' ? `<input type="radio" name="correct-${unique}" class="opt-correct">` : `<input type="checkbox" class="opt-correct">`;
    row.innerHTML = `${checkHtml} <input class="opt-text" placeholder="Option text" value="${escapeHtml(optText)}"> <button class="remove-opt small danger">Remove</button>`;
    // for single-choice radios we need them to share the same name so only one can be selected — adjust after insertion
    optionsList.appendChild(row);
    const removeBtn = row.querySelector('.remove-opt'); removeBtn.addEventListener('click', ()=>{ row.remove(); });
    return row;
  }

  function rebuildOptionInputs(){
    const rows = optionsList.querySelectorAll('.option-row');
    const type = typeSel.value;
    rows.forEach((r, idx)=>{
      const txtEl = r.querySelector('.opt-text');
      const wasChecked = r.querySelector('.opt-correct') ? r.querySelector('.opt-correct').checked : false;
      const inputType = (type === 'single') ? 'radio' : 'checkbox';
      const val = txtEl ? txtEl.value : '';
      r.remove();
      const newRow = renderOptionRow(val, wasChecked, inputType);
    });
    if (typeSel.value === 'single'){
      const radios = optionsList.querySelectorAll('input[type="radio"].opt-correct');
      const sharedName = 'correct-single-'+Math.random().toString(36).substr(2,6);
      radios.forEach(r=>{ r.name = sharedName; });
    }
  }

  typeSel.addEventListener('change', ()=>{
    if (typeSel.value === 'text'){
      optionsContainer.classList.add('hidden');
    } else {
      optionsContainer.classList.remove('hidden');
      if (optionsList.children.length === 0){ renderOptionRow('', false, typeSel.value === 'single' ? 'radio' : 'checkbox'); renderOptionRow('', false, typeSel.value === 'single' ? 'radio' : 'checkbox'); }
      rebuildOptionInputs();
    }
  });

  addOptBtn.addEventListener('click', (ev)=>{ ev.preventDefault(); const inputType = (typeSel.value === 'single') ? 'radio' : 'checkbox'; renderOptionRow('', false, inputType); if (typeSel.value === 'single'){ const radios = optionsList.querySelectorAll('input[type="radio"].opt-correct'); const sharedName = 'correct-single-'+Math.random().toString(36).substr(2,6); radios.forEach(r=>{ r.name = sharedName; }); } });

  saveBtn.addEventListener('click', async ()=>{
    const text = wrapper.querySelector('.new-q-text').value.trim();
    if (!text){ showMessage('Question cannot be empty','error'); return; }
    const type = typeSel.value || 'text';
    const payload = { text: text, type: type };
    if (passageId){ payload.passage_id = passageId; } else { payload.domain_id = domainId; }

    if (type === 'single' || type === 'multiple'){
      const opts = [];
      const rows = optionsList.querySelectorAll('.option-row');
      rows.forEach(r=>{
        const t = r.querySelector('.opt-text').value.trim();
        const c = r.querySelector('.opt-correct').checked ? 1 : 0;
        if (t !== '') opts.push({text: t, is_correct: c});
      });
      if (opts.length === 0){ showMessage('MCQ must have at least one option','error'); return; }
      const anyCorrect = opts.some(o=>o.is_correct);
      if (!anyCorrect){ showMessage('Mark at least one correct option','error'); return; }
      payload.options = opts;
    }

    try{
      const resp = await fetch('api/add_question.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      const data = await resp.json();
      if (data.error){ showMessage(data.error,'error'); return; }
      showMessage('Question added','success');
      if (typeof onSaved === 'function') onSaved({id: data.id, text: text});
      wrapper.remove();
    }catch(err){ console.error(err); showMessage('Failed to add question','error'); }
  });

  cancelBtn.addEventListener('click', ()=>{ wrapper.remove(); });
  return wrapper;
}

// Open structure editor for a specific exam
async function openStructureEditor(examId){
  try{
    const resp = await fetch('api/get_full_structure.php');
    const data = await resp.json();
    const exam = data.find(e=>e.id == examId);
    if (!exam){ showMessage('Exam not found','error'); return; }
    editorExam = exam;
    editorData = JSON.parse(JSON.stringify(exam));
    // ensure id is present on editorData
    editorData.id = exam.id;
    document.getElementById('structure-editor-header').innerHTML = `<h3>Editing: ${escapeHtml(editorData.name)}</h3>`;
    renderStructureEditorHeader();
    renderStructureTree();
    // show editor and hide main view
    document.getElementById('structure-editor').classList.remove('hidden');
    document.querySelector('.dashboard').style.display = 'none';
  }catch(err){ showMessage('Failed to load exam','error'); console.error(err); }
}

// Minimal renderStructureEditorHeader implementation (ensures add-domain works)
function renderStructureEditorHeader(){
  const header = document.getElementById('structure-editor-header'); if (!header) return;
  header.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between"><div><strong>Editing: ${escapeHtml(editorData ? editorData.name : '')}</strong></div><div><button id="add-domain" class="small">+ Add Domain</button></div></div>`;
  const addBtn = header.querySelector('#add-domain'); if (addBtn){ addBtn.addEventListener('click', ()=>{
    editorData.domains = editorData.domains || [];
    editorData.domains.push({id:null,name:'New Domain',percentage:0,subdomains:[],questions:[],sort_order: editorData.domains.length});
    renderStructureTree();
  }); }
}

// Ensure edit/delete handlers exist early to avoid ReferenceError when attaching event listeners
function onEditQuestion(e_or_id, arg2, arg3){
  // delegate to full implementation if it exists later
  if (typeof window !== 'undefined' && typeof onEditQuestionFull === 'function'){
    return onEditQuestionFull(e_or_id, arg2, arg3);
  }
  // minimal fallback: if called before full impl is ready, show loading
  if (e_or_id && e_or_id.target){
    const id = e_or_id.target.dataset && e_or_id.target.dataset.id;
    showMessage('Edit handler initializing, please retry','info');
    return;
  }
}
function onDeleteQuestion(e_or_id){
  if (typeof window !== 'undefined' && typeof onDeleteQuestionFull === 'function'){
    return onDeleteQuestionFull(e_or_id);
  }
  // fallback behavior
  let id = null;
  if (!e_or_id) return;
  if (typeof e_or_id === 'object' && e_or_id.target){ id = e_or_id.target.dataset.id; } else { id = e_or_id; }
  if (!id) return showMessage('Question id missing','error');
  showDeleteModal(id, 'Are you sure you want to delete this question?', 'question');
}

// Update renderStructureTree callbacks to use returned text when adding questions
function renderStructureTree(){
  const tree = document.getElementById('structure-tree'); tree.innerHTML = '';
  if (!editorData) return;
  const examDiv = document.createElement('div'); examDiv.className='card';
  examDiv.innerHTML = `<strong>Exam: ${escapeHtml(editorData.name)}</strong>`;
  editorData.domains.forEach((d, di)=>{
    const dcard = document.createElement('div'); dcard.className='card domain-node'; dcard.draggable = true; dcard.dataset.di = di;
    dcard.innerHTML = `
      <div class="node-header"><button class="toggle small">Toggle</button>
        <input class="edit-domain-name" data-di="${di}" value="${escapeHtml(d.name)}">
        <input class="edit-domain-pct" data-di="${di}" type="number" value="${d.percentage}" min="0" max="100">%
        <button class="remove-domain small danger" data-di="${di}">Remove</button>
        <button class="add-sub small" data-di="${di}">+ Add Subdomain</button>
        </div>
      <div class="node-body hidden">
        <div class="passages"></div>
        <div class="subdomains"></div>
        <div class="questions"></div>
      </div>`;
    examDiv.appendChild(dcard);
    const toggle = dcard.querySelector('.toggle'); const body = dcard.querySelector('.node-body');
    toggle.addEventListener('click', ()=>{ body.classList.toggle('hidden'); dcard.classList.toggle('open'); });
    // drag events
    dcard.addEventListener('dragstart', (ev)=>{ ev.dataTransfer.setData('text/plain', di); dcard.classList.add('dragging'); });
    dcard.addEventListener('dragend', ()=>{ dcard.classList.remove('dragging'); });
    dcard.addEventListener('dragover', (ev)=>{ ev.preventDefault(); });
    dcard.addEventListener('drop', (ev)=>{ ev.preventDefault(); const from = parseInt(ev.dataTransfer.getData('text/plain')); const to = parseInt(dcard.dataset.di); if (from!==to){ moveDomain(from,to); renderStructureTree(); } });
    // render passages first
    const passagesDiv = dcard.querySelector('.passages');
    if (d.passages && d.passages.length>0){ renderPassageBlock(d, passagesDiv); }
    // Add Passage button
    if (passagesDiv){ let addPBtn = dcard.querySelector('.add-passage'); if (!addPBtn){ addPBtn = document.createElement('button'); addPBtn.className='small add-passage'; addPBtn.textContent = '+ Add Passage'; addPBtn.addEventListener('click', ()=>{ openAddPassageForm(d, dcard); }); passagesDiv.appendChild(addPBtn); } }
    // render subdomains
    const subDiv = dcard.querySelector('.subdomains');
    if (d.subdomains && d.subdomains.length>0){
      d.subdomains.forEach((sd, sdi)=>{
        const sdDiv = document.createElement('div'); sdDiv.className='card subdomain-node'; sdDiv.draggable=true; sdDiv.dataset.di = di; sdDiv.dataset.sdi = sdi;
        sdDiv.innerHTML = `<div class="node-header"><button class="toggle small">Toggle</button> <input class="edit-sub-name" data-di="${di}" data-sdi="${sdi}" value="${escapeHtml(sd.name)}"> <input class="edit-sub-pct" data-di="${di}" data-sdi="${sdi}" type="number" value="${sd.percentage}" min="0" max="100">% <button class="remove-sub small danger" data-di="${di}" data-sdi="${sdi}">Remove</button></div><div class="node-body hidden"><div class="passages"></div><div class="questions"></div></div>`;
        subDiv.appendChild(sdDiv);
        const sdToggle = sdDiv.querySelector('.toggle'); const sdBody = sdDiv.querySelector('.node-body');
        sdToggle.addEventListener('click', ()=>{ sdBody.classList.toggle('hidden'); sdDiv.classList.toggle('open'); });
        // drag events for subdomain
        sdDiv.addEventListener('dragstart', (ev)=>{ ev.dataTransfer.setData('text/plain', di+':'+sdi); sdDiv.classList.add('dragging'); });
        sdDiv.addEventListener('dragend', ()=>{ sdDiv.classList.remove('dragging'); });
        sdDiv.addEventListener('dragover', (ev)=>{ ev.preventDefault(); });
        sdDiv.addEventListener('drop', (ev)=>{ ev.preventDefault(); const payload = ev.dataTransfer.getData('text/plain'); if (payload.includes(':')){ const [fromDi, fromSdi] = payload.split(':').map(x=>parseInt(x)); const toSdi = parseInt(sdDiv.dataset.sdi); if (fromDi===di){ moveSubdomain(di, fromSdi, toSdi); renderStructureTree(); } } });
        // remove-sub handler using modal
        sdDiv.querySelector('.remove-sub').addEventListener('click', (ev)=>{
          const idx = parseInt(ev.target.dataset.di); const sidx = parseInt(ev.target.dataset.sdi);
          const dom = editorData.domains[idx];
          const msg = (dom && dom.questions && dom.questions.length>0) ? 'This subdomain has questions. Remove anyway?' : 'Remove this subdomain?';
          showDeleteModal(null, msg, 'editor-remove', {entity:'subdomain', di: idx, sdi: sidx});
        });
        // passthrough: render passages for subdomain
        const sdPassagesDiv = sdDiv.querySelector('.passages');
        if (sd.passages && sd.passages.length>0){ renderPassageBlock(sd, sdPassagesDiv); }
        if (sdPassagesDiv){ let sdAddP = sdDiv.querySelector('.add-passage'); if (!sdAddP){ sdAddP = document.createElement('button'); sdAddP.className='small add-passage'; sdAddP.textContent = '+ Add Passage'; sdAddP.addEventListener('click', ()=>{ openAddPassageForm(sd, sdDiv); }); sdPassagesDiv.appendChild(sdAddP); } }
        // Add Question button for subdomain (non-passage linked)
        const sdQDiv = sdDiv.querySelector('.questions');
        // Only show domain/subdomain-level add if there are NO passages in this subdomain
        if (!sd.passages || sd.passages.length === 0){
          // avoid creating duplicate add buttons
          if (!sdQDiv.querySelector('.add-question')){
            const sdAddBtn = document.createElement('button'); sdAddBtn.className='small add-question'; sdAddBtn.textContent = '+ Add Question';
            if (!sd.id){ sdAddBtn.disabled = true; sdAddBtn.title = 'Save structure to enable adding questions'; }
            sdAddBtn.addEventListener('click', ()=>{
              if (!sd.id){ showMessage('Save structure to add questions','error'); return; }
              const form = createAddQuestionForm(sd.id, (data)=>{
                const newQ = {id: data.id, text: data.text};
                if (!sd.questions) sd.questions = [];
                sd.questions.unshift(newQ);
                renderStructureTree();
              });
              sdQDiv.prepend(form);
            });
            sdQDiv.appendChild(sdAddBtn);
          }
        }
        // render non-passage questions for subdomain
        if (sd.questions && sd.questions.length>0){ sd.questions.forEach(q=>{ const qitem = document.createElement('div'); qitem.className='card q-item'; qitem.innerHTML = `<div>${escapeHtml(q.text)}</div><div class="q-actions"><button class="edit-q small" data-id="${q.id}">Edit</button> <button class="delete-q small danger" data-id="${q.id}">Delete</button></div>`; sdQDiv.appendChild(qitem); }); }
      });
    }
    // add-sub handler
    dcard.querySelector('.add-sub').addEventListener('click', (ev)=>{ const idx = ev.target.dataset.di; editorData.domains[idx].subdomains.push({id:null,name:'New Subdomain',percentage:0,questions:[],passages:[],sort_order:editorData.domains[idx].subdomains.length}); renderStructureTree(); });
    // remove-domain handler using modal
    dcard.querySelector('.remove-domain').addEventListener('click', (ev)=>{
      const idx = parseInt(ev.target.dataset.di);
      const dom = editorData.domains[idx];
      const msg = ((dom.subdomains && dom.subdomains.length>0) || (dom.questions && dom.questions.length>0)) ? 'This domain has subdomains or questions. Remove anyway?' : 'Remove this domain?';
      showDeleteModal(null, msg, 'editor-remove', {entity:'domain', di: idx});
    });
    // attach question rendering for non-passage questions
    const qDiv = dcard.querySelector('.questions');
    // Add Question button for domain (non-passage)
    // Only show domain-level add if there are NO passages in this domain
    if (!d.passages || d.passages.length === 0){
      // avoid duplicate add buttons
      if (!qDiv.querySelector('.add-question')){
        const addQBtn = document.createElement('button'); addQBtn.className='small add-question'; addQBtn.textContent = '+ Add Question';
        if (!d.id){ addQBtn.disabled = true; addQBtn.title = 'Save structure to enable adding questions'; }
        addQBtn.addEventListener('click', ()=>{
          if (!d.id){ showMessage('Save structure to add questions','error'); return; }
          const form = createAddQuestionForm(d.id, async (data)=>{
            const newQ = {id: data.id, text: data.text};
            if (!d.questions) d.questions = [];
            d.questions.unshift(newQ);
            renderStructureTree();
          });
          qDiv.prepend(form);
        });
        qDiv.appendChild(addQBtn);
      }
    }
    if (d.questions && d.questions.length>0){
      d.questions.forEach(q=>{
        const qitem = document.createElement('div'); qitem.className='card q-item'; qitem.innerHTML = `<div>${escapeHtml(q.text)}</div><div class="q-actions"><button class="edit-q small" data-id="${q.id}">Edit</button> <button class="delete-q small danger" data-id="${q.id}">Delete</button></div>`;
        qDiv.appendChild(qitem);
      });
    }
  });
  tree.appendChild(examDiv);
  // attach inputs listeners
  tree.querySelectorAll('.edit-domain-name').forEach(inp=>inp.addEventListener('input', e=>{ const i = parseInt(e.target.dataset.di); editorData.domains[i].name = e.target.value; }));
  tree.querySelectorAll('.edit-domain-pct').forEach(inp=>inp.addEventListener('input', e=>{ const i = parseInt(e.target.dataset.di); editorData.domains[i].percentage = parseInt(e.target.value,10)||0; }));
  tree.querySelectorAll('.edit-sub-name').forEach(inp=>inp.addEventListener('input', e=>{ const i=parseInt(e.target.dataset.di); const s=parseInt(e.target.dataset.sdi); editorData.domains[i].subdomains[s].name = e.target.value; }));
  tree.querySelectorAll('.edit-sub-pct').forEach(inp=>inp.addEventListener('input', e=>{ const i=parseInt(e.target.dataset.di); const s=parseInt(e.target.dataset.sdi); editorData.domains[i].subdomains[s].percentage = parseInt(e.target.value,10)||0; }));
  // attach question handlers
  tree.querySelectorAll('.edit-q').forEach(btn=>btn.addEventListener('click', onEditQuestion));
  tree.querySelectorAll('.delete-q').forEach(btn=>btn.addEventListener('click', onDeleteQuestion));
}

// onEditQuestion: show inline editor for question. Accepts event or (questionId, domainId, passageId)
function onEditQuestion(arg1, arg2, arg3){
  // normalize arguments
  let qId, domainId, passageId, targetBtn;
  if (typeof arg1 === 'object' && arg1 && arg1.target){
    targetBtn = arg1.target;
    qId = targetBtn.dataset.id;
  } else {
    qId = arg1; domainId = arg2; passageId = arg3;
  }
  if (!qId) return showMessage('Question id missing','error');
  // find the q-item element
  const qBtn = targetBtn || document.querySelector(`button.edit-q[data-id="${qId}"]`);
  const qItem = qBtn ? qBtn.closest('.q-item') : null;
  if (!qItem){ showMessage('Question element not found','error'); return; }
  // fetch current question details including options
  (async ()=>{
    try{
      const resp = await fetch('api/get_question.php?id='+encodeURIComponent(qId));
      const data = await resp.json();
      if (data.error){ showMessage(data.error,'error'); return; }
      // render inline editor inside qItem
      qItem.innerHTML = `<div class="edit-q-block"><textarea class="edit-q-text" rows="3">${escapeHtml(data.text)}</textarea><div class="edit-options"></div><div style="margin-top:8px"><button class="save-q small">Save</button> <button class="cancel-q small">Cancel</button></div></div>`;
      const optionsDiv = qItem.querySelector('.edit-options');
      const saveBtn = qItem.querySelector('.save-q'); const cancelBtn = qItem.querySelector('.cancel-q');
      // if MCQ, render options
      if (data.type === 'single' || data.type === 'multiple'){
        const opts = data.options || [];
        opts.forEach((o, idx)=>{
          const row = document.createElement('div'); row.className='option-row';
          const inputHtml = data.type === 'single' ? `<input type="radio" name="edit-correct-${qId}" class="opt-correct" ${o.is_correct? 'checked':''}>` : `<input type="checkbox" class="opt-correct" ${o.is_correct? 'checked':''}>`;
          row.innerHTML = `${inputHtml} <input class="opt-text" value="${escapeHtml(o.text)}"> <button class="remove-opt small danger">Remove</button>`;
          optionsDiv.appendChild(row);
          row.querySelector('.remove-opt').addEventListener('click', ()=>{ row.remove(); });
        });
        // add option button
        const addOpt = document.createElement('button'); addOpt.className='small'; addOpt.textContent = '+ Add Option';
        addOpt.addEventListener('click', ()=>{ const inputType = data.type === 'single' ? 'radio' : 'checkbox'; const r = document.createElement('div'); r.className='option-row'; r.innerHTML = `${inputType==='radio'?'<input type="radio" name="edit-correct-'+qId+'" class="opt-correct">':'<input type="checkbox" class="opt-correct">'} <input class="opt-text" placeholder="Option text"> <button class="remove-opt small danger">Remove</button>`; optionsDiv.appendChild(r); r.querySelector('.remove-opt').addEventListener('click', ()=>r.remove()); });
        optionsDiv.appendChild(addOpt);
      }

      saveBtn.addEventListener('click', async ()=>{
        const newText = qItem.querySelector('.edit-q-text').value.trim();
        if (!newText){ showMessage('Question cannot be empty','error'); return; }
        const payload = { action: 'edit', id: qId, text: newText };
        if (data.type === 'single' || data.type === 'multiple'){
          const rows = Array.from(optionsDiv.querySelectorAll('.option-row'));
          const opts = rows.map(r=>{ const t = r.querySelector('.opt-text').value.trim(); const c = r.querySelector('.opt-correct').checked ? 1 : 0; return {text: t, is_correct: c}; }).filter(o=>o.text!=='');
          if (opts.length === 0){ showMessage('MCQ must have at least one option','error'); return; }
          const anyCorrect = opts.some(o=>o.is_correct);
          if (!anyCorrect){ showMessage('Mark at least one correct option','error'); return; }
          payload.options = opts;
        }
        try{
          const resp2 = await fetch('api/manage_question.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
          const r2 = await resp2.json(); if (r2.error){ showMessage(r2.error,'error'); return; }
          showMessage('Question updated','success');
          // refresh editor view
          if (document.getElementById('structure-editor') && !document.getElementById('structure-editor').classList.contains('hidden') && editorExam){ await openStructureEditor(editorExam.id); } else { loadFullStructure(); }
        }catch(err){ console.error(err); showMessage('Failed to update question','error'); }
      });
      cancelBtn.addEventListener('click', async ()=>{ if (document.getElementById('structure-editor') && !document.getElementById('structure-editor').classList.contains('hidden') && editorExam){ await openStructureEditor(editorExam.id); } else { loadFullStructure(); } });
    }catch(err){ console.error(err); showMessage('Failed to fetch question','error'); }
  })();
}

// onDeleteQuestion: show modal to confirm question deletion. Accepts event or question id
function onDeleteQuestion(e_or_id){
  let id = null;
  if (!e_or_id) return;
  if (typeof e_or_id === 'object' && e_or_id.target){
    id = e_or_id.target.dataset.id;
  } else {
    id = e_or_id;
  }
  if (!id) { showMessage('Question id missing','error'); return; }
  showDeleteModal(id, 'Are you sure you want to delete this question?', 'question');
}

// in renderStructureTree, update per-domain rendering to include passages and '+ Add Passage' button
// We'll patch the relevant section by inserting a helper to render passages and adding the button handling.

function renderPassageBlock(domainObj, container){
  if (!domainObj) return;
  const passages = domainObj.passages || [];
  passages.forEach((p, pi)=>{
    const pcard = document.createElement('div'); pcard.className='card passage-node';
    pcard.innerHTML = `
      <div class="node-header"><button class="toggle small">Toggle</button> <strong class="passage-title">${escapeHtml(p.title)}</strong> <div class="passage-actions"><button class="edit-p small" data-pid="${p.id}">Edit</button> <button class="remove-passage small danger" data-pid="${p.id}">Delete</button></div></div>
      <div class="node-body hidden"><div class="passage-content">${escapeHtml(p.content)}</div><div class="passage-questions"></div></div>`;
    const headerToggle = pcard.querySelector('.toggle');
    const body = pcard.querySelector('.node-body');
    headerToggle.addEventListener('click', ()=>{ body.classList.toggle('hidden'); });

    // Edit passage
    const editBtn = pcard.querySelector('.edit-p');
    if (editBtn){
      editBtn.addEventListener('click', ()=>{ openEditPassageForm(p, pcard); });
    }

    // Delete passage -> confirm via modal (will call backend)
    const remBtn = pcard.querySelector('.remove-passage'); if (remBtn){ remBtn.addEventListener('click', ()=>{ showDeleteModal(p.id, 'Delete this passage and its questions?', 'passage'); }); }

    const qDiv = pcard.querySelector('.passage-questions');
    // Add Question button inside passage
    const addQBtn = document.createElement('button'); addQBtn.className='small'; addQBtn.textContent = '+ Add Question';
    addQBtn.addEventListener('click', ()=>{
      const form = createAddQuestionForm(domainObj.id, (data)=>{
        const newQ = {id: data.id, text: data.text};
        p.questions = p.questions || [];
        p.questions.unshift(newQ);
        renderStructureTree();
      }, p.id);
      qDiv.prepend(form);
    });
    qDiv.appendChild(addQBtn);

    // render questions linked to this passage
    if (p.questions && p.questions.length>0){
      p.questions.forEach(q=>{
        const qitem = document.createElement('div'); qitem.className='card q-item'; qitem.innerHTML = `<div>${escapeHtml(q.text)}</div><div class="q-actions"><button class="edit-q small" data-id="${q.id}">Edit</button> <button class="delete-q small danger" data-id="${q.id}">Delete</button></div>`;
        qDiv.appendChild(qitem);
      });
    }

    container.appendChild(pcard);
  });
}

// openEditPassageForm: inline editor for passage
function openEditPassageForm(passageObj, containerCard){
  // remove any existing edit form
  const existing = containerCard.querySelector('.edit-passage-inline'); if (existing) existing.remove();
  const wrapper = document.createElement('div'); wrapper.className = 'edit-passage-inline card';
  wrapper.innerHTML = `<input class="edit-p-title" value="${escapeHtml(passageObj.title)}" placeholder="Passage title"><textarea class="edit-p-content" rows="6">${escapeHtml(passageObj.content)}</textarea><div style="margin-top:8px"><button class="save-p-edit small">Save</button> <button class="cancel-p-edit small">Cancel</button></div>`;
  const saveBtn = wrapper.querySelector('.save-p-edit'); const cancelBtn = wrapper.querySelector('.cancel-p-edit');
  saveBtn.addEventListener('click', async ()=>{
    const title = wrapper.querySelector('.edit-p-title').value.trim();
    const content = wrapper.querySelector('.edit-p-content').value.trim();
    if (!title || !content){ showMessage('Title and content required','error'); return; }
    try{
      const resp = await fetch('api/manage_passage.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'edit', id: passageObj.id, title: title, content: content})});
      const data = await resp.json();
      if (data.error){ showMessage(data.error,'error'); return; }
      // update locally and re-render
      passageObj.title = title; passageObj.content = content;
      showMessage('Passage updated','success');
      wrapper.remove();
      renderStructureTree();
    }catch(err){ console.error(err); showMessage('Failed to update passage','error'); }
  });
  cancelBtn.addEventListener('click', ()=>{ wrapper.remove(); });
  containerCard.appendChild(wrapper);
}

// Confirm button behavior: branch by context
// (modify question branch to refresh editor when visible)
deleteModalConfirm.addEventListener('click', async ()=>{
  if (pendingDeleteContext === 'callback' && typeof pendingDeleteCallback === 'function'){
    try{ await pendingDeleteCallback(); } catch(err){ showMessage('Action failed','error'); }
    hideDeleteModal(); return;
  }
  if (!pendingDeleteContext){
    // fallback: try exam then question as before
    let resp = await fetch('api/manage_exam.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'delete', id: pendingDeleteId})});
    let data = await resp.json();
    if (data && data.success){ showMessage('Exam deleted','success'); hideDeleteModal(); loadFullStructure(); return; }
    resp = await fetch('api/manage_question.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'delete', id: pendingDeleteId})});
    data = await resp.json();
    if (data && data.success){ showMessage('Deleted','success'); hideDeleteModal(); const sel = document.getElementById('domain-select'); if (document.getElementById('structure-editor') && !document.getElementById('structure-editor').classList.contains('hidden') && editorExam){ await openStructureEditor(editorExam.id); } else if (sel && sel.value) loadQuestionsForDomain(sel.value); return; }
    showMessage('Delete failed','error'); hideDeleteModal(); return;
  }

  if (pendingDeleteContext === 'exam'){
    const resp = await fetch('api/manage_exam.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'delete', id: pendingDeleteId})});
    const data = await resp.json();
    if (data.error){ showMessage(data.error,'error'); hideDeleteModal(); return; }
    showMessage('Exam deleted','success'); hideDeleteModal(); loadFullStructure(); return;
  }

  if (pendingDeleteContext === 'question'){
    const resp = await fetch('api/manage_question.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'delete', id: pendingDeleteId})});
    const data = await resp.json();
    if (data.error){ showMessage(data.error,'error'); hideDeleteModal(); return; }
    showMessage('Deleted','success'); hideDeleteModal();
    if (document.getElementById('structure-editor') && !document.getElementById('structure-editor').classList.contains('hidden') && editorExam){ await openStructureEditor(editorExam.id); } else { const sel = document.getElementById('domain-select'); if (sel && sel.value) loadQuestionsForDomain(sel.value); }
    return;
  }

  if (pendingDeleteContext === 'passage'){
    const resp = await fetch('api/manage_passage.php',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({action:'delete', id: pendingDeleteId})});
    const data = await resp.json();
    if (data.error){ showMessage(data.error,'error'); hideDeleteModal(); return; }
    showMessage('Passage deleted','success'); hideDeleteModal();
    if (document.getElementById('structure-editor') && !document.getElementById('structure-editor').classList.contains('hidden') && editorExam){ await openStructureEditor(editorExam.id); } else { loadFullStructure(); }
    return;
  }

  if (pendingDeleteContext === 'editor-remove'){
    const p = pendingDeletePayload; if (!p){ hideDeleteModal(); return; }
    // payload expected to contain { entity: 'domain'|'subdomain', di: index, sdi?: index }
    try{
      if (p.entity === 'domain'){
        if (editorData && Array.isArray(editorData.domains)){
          editorData.domains.splice(p.di, 1);
        }
      } else if (p.entity === 'subdomain'){
        if (editorData && Array.isArray(editorData.domains) && editorData.domains[p.di] && Array.isArray(editorData.domains[p.di].subdomains)){
          editorData.domains[p.di].subdomains.splice(p.sdi, 1);
        }
      }
      showMessage('Removed','success');
      hideDeleteModal();
      renderStructureTree();
    }catch(err){ console.error(err); showMessage('Remove failed','error'); hideDeleteModal(); }
    return;
  }

  // end of deleteModalConfirm handler
});

// Cancel button hides modal
if (deleteModalCancel){ deleteModalCancel.addEventListener('click', ()=>{ hideDeleteModal(); }); }
// clicking overlay outside modal also hides it
if (deleteModalOverlay){ deleteModalOverlay.addEventListener('click', (ev)=>{ if (ev.target === deleteModalOverlay) hideDeleteModal(); }); }

// wire refresh and initial load
const refreshBtn = document.getElementById('refresh-structure'); if (refreshBtn) refreshBtn.addEventListener('click', ()=>loadFullStructure());
window.addEventListener('DOMContentLoaded', ()=>{ loadFullStructure(); });
