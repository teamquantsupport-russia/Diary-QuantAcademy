const SUPABASE_URL = 'https://' + 'snawexvsgtzdkugjxuwd' + '.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNuYXdleHZzZ3R6ZGt1Z2p4dXdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDA1MzMsImV4cCI6MjExMjIxNjUzM30.G9rMq6HI9LghVHoNfMO3IRGADQ0ZAGtGGONZBxcIaGw';

let supabaseClient;
let currentProfile = null;
let allClasses = new Array();
let allSubjects = new Array();
let allHomeworks = new Array();

const sdkScript = document.createElement('script');
sdkScript.src = 'https://' + 'cdn.jsdelivr.net' + '/npm/' + '@supabase/supabase-js@2';
sdkScript.onload = () => {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    initHomeworkPage();
};
document.head.appendChild(sdkScript);

function initHomeworkPage() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('hw-due-date').valueAsDate = tomorrow;

    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (!session) {
            window.location.href = 'index.html';
            return;
        }
        document.getElementById('loading-box').classList.add('hidden');
        document.getElementById('hw-app').classList.remove('hidden');
        await loadHwContext(session.user);
    });
}

async function signOutHw() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}

function isStaff() {
    return currentProfile && (currentProfile.role === 'teacher' || currentProfile.role === 'director');
}

async function loadHwContext(user) {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (!profile) {
        window.location.href = 'index.html';
        return;
    }
    currentProfile = profile;

    const { data: classesData } = await supabaseClient.from('classes').select('*').order('name');
    const { data: subjectsData } = await supabaseClient.from('subjects').select('*').order('id');
    allClasses = classesData || new Array();
    allSubjects = subjectsData || new Array();

    document.getElementById('hw-user-title').textContent = profile.full_name;
    const badge = document.getElementById('hw-role-badge');
    badge.className = 'badge ' + profile.role;
    badge.textContent = profile.role === 'director' ? 'Директор' : (profile.role === 'teacher' ? 'Учитель' : 'Студент');

    const classBadge = document.getElementById('hw-class-badge');
    const userCls = allClasses.find(c => c.id === profile.class_id);

    if (isStaff()) {
        document.getElementById('hw-staff-bar').classList.remove('hidden');
        document.getElementById('hw-add-card').classList.remove('hidden');
        classBadge.classList.add('hidden');

        const classSel = document.getElementById('hw-class-select');
        classSel.innerHTML = '';
        allClasses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            classSel.appendChild(opt);
        });
    } else {
        document.getElementById('hw-staff-bar').classList.add('hidden');
        document.getElementById('hw-add-card').classList.add('hidden');
        if (userCls) {
            classBadge.textContent = userCls.name;
            classBadge.classList.remove('hidden');
        }
    }

    updateSubjectsDropdowns();
    await refreshHomeworkData();
}

function getActiveClassId() {
    if (isStaff()) {
        return parseInt(document.getElementById('hw-class-select').value, 10);
    }
    return currentProfile.class_id;
}

function onHwClassChange() {
    updateSubjectsDropdowns();
    renderHomeworkList();
}

function updateSubjectsDropdowns() {
    const classId = getActiveClassId();
    const classSubjects = allSubjects.filter(s => s.class_id === classId);

    const addSel = document.getElementById('hw-subject-select');
    const filterSel = document.getElementById('hw-filter-subject');

    if (addSel) {
        addSel.innerHTML = '';
        if (!classSubjects.length) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'Нет предметов у этой группы';
            addSel.appendChild(opt);
        } else {
            classSubjects.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.name;
                opt.textContent = s.name;
                addSel.appendChild(opt);
            });
        }
    }

    if (filterSel) {
        filterSel.innerHTML = '<option value="ALL">Все предметы</option>';
        classSubjects.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.name;
            opt.textContent = s.name;
            filterSel.appendChild(opt);
        });
    }
}

async function refreshHomeworkData() {
    const { data } = await supabaseClient
        .from('homework')
        .select('*')
        .order('due_date', { ascending: true })
        .order('created_at', { ascending: false });

    allHomeworks = data || new Array();
    renderHomeworkList();
}

async function addHomework() {
    const classId = getActiveClassId();
    const subject = document.getElementById('hw-subject-select').value;
    const dueDate = document.getElementById('hw-due-date').value;
    const taskText = document.getElementById('hw-task-text').value.trim();
    const materialUrl = document.getElementById('hw-material-url').value.trim();

    if (!classId || !subject) return alert('Выберите группу и предмет!');
    if (!dueDate || !taskText) return alert('Укажите дату сдачи и текст задания!');

    const { error } = await supabaseClient.from('homework').insert(new Array({
        class_id: classId,
        subject: subject,
        due_date: dueDate,
        task_text: taskText,
        material_url: materialUrl || null,
        created_by: currentProfile.id
    }));

    if (error) return alert('Ошибка сохранения: ' + error.message);

    document.getElementById('hw-task-text').value = '';
    document.getElementById('hw-material-url').value = '';
    await refreshHomeworkData();
}

async function deleteHomework(id) {
    if (!confirm('Удалить это домашнее задание?')) return;
    await supabaseClient.from('homework').delete().eq('id', id);
    await refreshHomeworkData();
}

function getDoneSet() {
    try {
        const raw = localStorage.getItem('qa_hw_done_' + currentProfile.id);
        return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch (e) {
        return new Set();
    }
}

function toggleHomeworkDone(id) {
    const doneSet = getDoneSet();
    if (doneSet.has(id)) {
        doneSet.delete(id);
    } else {
        doneSet.add(id);
    }
    localStorage.setItem('qa_hw_done_' + currentProfile.id, JSON.stringify(Array.from(doneSet)));
    renderHomeworkList();
}

function formatRuDate(dateStr) {
    const parts = dateStr.split('-');
    return parts.at(2) + '.' + parts.at(1) + '.' + parts.at(0);
}

function renderHomeworkList() {
    const container = document.getElementById('hw-list-container');
    container.innerHTML = '';

    const classId = getActiveClassId();
    const filterSubj = document.getElementById('hw-filter-subject').value;
    const hideDone = document.getElementById('hw-hide-done').checked;
    const doneSet = getDoneSet();

    let items = allHomeworks.filter(h => h.class_id === classId);
    if (filterSubj !== 'ALL') {
        items = items.filter(h => h.subject === filterSubj);
    }
    if (hideDone) {
        items = items.filter(h => !doneSet.has(h.id));
    }

    if (!items.length) {
        const emptyCard = document.createElement('div');
        emptyCard.className = 'card';
        emptyCard.style.color = '#6b7280';
        emptyCard.textContent = 'Актуальных домашних заданий по выбранным фильтрам нет.';
        container.appendChild(emptyCard);
        return;
    }

    items.forEach(hw => {
        const isDone = doneSet.has(hw.id);
        const card = document.createElement('div');
        card.className = 'card';
        card.style.cssText = 'display:flex; justify-content:space-between; align-items:flex-start; gap:16px; border-left: 5px solid ' + (isDone ? '#10b981' : '#2563eb') + '; opacity:' + (isDone ? '0.7' : '1') + ';';

        const left = document.createElement('div');
        left.style.flex = '1';

        const topRow = document.createElement('div');
        topRow.style.cssText = 'display:flex; align-items:center; gap:10px; margin-bottom:6px; flex-wrap:wrap;';

        const subjBadge = document.createElement('span');
        subjBadge.className = 'badge';
        subjBadge.style.cssText = 'background:#fef08a; color:#111827; font-size:13px;';
        subjBadge.textContent = hw.subject;
        topRow.appendChild(subjBadge);

        const dateSpan = document.createElement('span');
        dateSpan.style.cssText = 'font-size:13px; color:#6b7280; font-weight:600;';
        dateSpan.textContent = 'Сдать к: ' + formatRuDate(hw.due_date);
        topRow.appendChild(dateSpan);

        left.appendChild(topRow);

        const taskP = document.createElement('p');
        taskP.style.cssText = 'font-size:16px; line-height:1.4; margin:6px 0; text-decoration:' + (isDone ? 'line-through' : 'none') + ';';
        taskP.textContent = hw.task_text;
        left.appendChild(taskP);

        if (hw.material_url) {
            const link = document.createElement('a');
            link.href = hw.material_url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.style.cssText = 'display:inline-block; margin-top:4px; color:#2563eb; font-weight:600; font-size:14px; text-decoration:underline;';
            link.textContent = 'Открыть прикрепленный материал ↗';
            left.appendChild(link);
        }

        card.appendChild(left);

        const right = document.createElement('div');
              const right = document.createElement('div');
        right.style.cssText = 'display:flex; flex-direction:column; align-items:flex-end; gap:8px;';

        const doneLabel = document.createElement('label');
        doneLabel.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:pointer; font-size:14px; font-weight:600; color:' + (isDone ? '#059669' : '#374151') + '; margin:0;';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDone;
        cb.style.cssText = 'width:18px; height:18px; margin:0; cursor:pointer;';
        cb.onchange = () => toggleHomeworkDone(hw.id);
        doneLabel.appendChild(cb);

        const cbText = document.createElement('span');
        cbText.textContent = isDone ? 'Выполнено' : 'Отметить';
        doneLabel.appendChild(cbText);
        right.appendChild(doneLabel);

        if (isStaff()) {
            const delBtn = document.createElement('button');
            delBtn.textContent = 'Удалить';
            delBtn.style.cssText = 'background:#ef4444; padding:5px 10px; font-size:12px;';
            delBtn.onclick = () => deleteHomework(hw.id);
            right.appendChild(delBtn);
        }

        card.appendChild(right);
        container.appendChild(card);
    });
}

